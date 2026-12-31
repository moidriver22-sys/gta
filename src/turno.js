import { NODOS } from './map.js';
import { vecinosNodo } from './trafico.js';
import { titilar } from './police.js';
import { GOLPES, ENTREGAS } from './robrun.js';
import { ZULIA, zonaDe } from './lugares.js';
import { crearAzar } from './utils.js';

const DURA = [240, 180]; // s de guardia: en solitario, y en una sala (ahí rota más rápido)
const DESCANSO = 90; // s antes de poder volver
const FALTAS = 3; // metidas de pata que aguanta la placa
const PAGA = { turno: 15, ladron: 45, jugador: 90 };
const CIERRA = 9, TARDA = 3; // m y s con la patrulla pegada para apagarle el motor al que huye en carro
export const reloj = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Camino por las esquinas de la red de calles, de un punto a otro. */
function ruta(a, b) {
  const cerca = (p) => Object.values(NODOS).reduce((m, n) => (Math.hypot(n.x - p.x, n.z - p.z) < Math.hypot(m.x - p.x, m.z - p.z) ? n : m));
  const ini = cerca(a), fin = cerca(b), viene = new Map([[ini, null]]), cola = [ini];
  while (cola.length) { const n = cola.shift(); if (n === fin) break; for (const v of vecinosNodo(n)) if (!viene.has(v)) { viene.set(v, n); cola.push(v); } }
  const L = [b];
  for (let n = fin; n; n = viene.get(n)) L.unshift(n);
  return L.map(({ x, z }) => ({ x, z }));
}

/** De guardia en PoliCarabobo: un rato con uniforme y patrulla, atendiendo alarmas. */
export class Turno {
  constructor(escena) {
    this.r = crearAzar(1810);
    this.activo = this.sirena = false;
    this.t = this.descanso = 0;
    this.caso = null; // { i, n: ladrón del barrio, fase, ruta, t }
    this.voz = { d: 0, retira: false, v: null }; // la patrulla propia, como la oye audio.js
    this.marca = { x: 0, z: 0, color: '#ff3b2a', r: 12, borde: true };
  }

  _cupo({ multi }) { return Math.max(1, Math.floor((multi.lista.length + 1) / 2)); }

  /** Por qué no se puede tomar la guardia, o ''. */
  impide(mundo) {
    const { multi, policia, encargos, carcel, jugador: J } = mundo;
    if (carcel.activa) return 'Estás preso en La Zulia';
    if (policia.conmigo) return 'Te están buscando: primero piérdelos';
    if (encargos.conBotin) return 'Llevas un botín encima';
    if (J.adentro) return 'Sal de la casa primero';
    if (this.descanso > 0) return `Descansas ${reloj(this.descanso)} más`;
    const hay = multi.lista.filter((r) => r.poli).length;
    return hay >= this._cupo(mundo) ? 'La guardia está completa: espera a que alguien termine' : '';
  }

  entrar(mundo) {
    const no = this.impide(mundo), { jugador: J, ui, multi, encargos, vehiculos } = mundo;
    if (no) { ui.aviso(no); return; }
    encargos.cancelar();
    mundo.modos.salir(mundo);
    mundo.mandados.cancelar();
    ui.fundido(() => {
      Object.assign(this, { activo: true, sirena: false, t: DURA[multi.lista.length ? 1 : 0], presos: 0, gano: 0, faltas: 0, caso: null, proximo: 7 });
      mundo.policia.limpiar();
      J.vestir(J.genero, true);
      J.reaparecer(ZULIA.guardia);
      mundo.camara.reiniciar(ZULIA.guardia.rumbo);
      // La guardia siempre encuentra sus unidades: las que faltan vuelven a su puesto
      for (const [modelo, x, z] of ZULIA.patrullas) if (vehiculos.libre(x, z, 2.5)) vehiculos.crear(modelo, x, z, Math.PI / 2, 0).delTurno = true;
      multi.tocar();
      ui.aviso('De guardia en PoliCarabobo. Toma una patrulla y espera la alarma', 'bien');
    });
  }

  salir(mundo, motivo) {
    if (!this.activo) return;
    const { jugador: J, ui, multi, vehiculos } = mundo;
    this.activo = this.sirena = false;
    this.descanso = DESCANSO;
    this._soltarCaso(mundo);
    J.vestir(J.genero, false);
    const cobra = this.faltas < FALTAS ? PAGA.turno : 0;
    if (cobra) mundo.progreso.ganar(cobra, 1);
    for (const v of [...vehiculos.lista]) if (v.delTurno && !v.conductor && Math.hypot(v.pos.x - J.pos.x, v.pos.z - J.pos.z) > 40) vehiculos.quitar(v);
    if (J.vehiculo?.partes.coctelera) titilar(J.vehiculo, 0, false);
    multi.tocar();
    ui.balance(motivo, [`${this.presos} ${this.presos === 1 ? 'arresto' : 'arrestos'} · $${this.gano + cobra}`, 'La guardia queda libre para otra persona'], cobra ? 'bien' : 'alerta');
  }

  /** Un delito con el uniforme puesto. */
  falta(motivo, mundo) {
    if (!this.activo || (this.gracia ?? 0) > performance.now()) return;
    this.gracia = performance.now() + 4000;
    if (++this.faltas >= FALTAS) this.salir(mundo, 'Te quitaron la placa'); else mundo.ui.aviso(`Falta ${this.faltas} de ${FALTAS}: ${motivo}`, 'alerta');
  }

  /** Alguien de la sala dio un golpe. */
  alarma(r, mundo) {
    if (!this.activo) return;
    const g = GOLPES[r.golpe[0]];
    this._soltarCaso(mundo);
    mundo.ui.aviso(r.golpe[1] === 1 ? `Alarma: ${g.nombre}, ${zonaDe(g.x, g.z)}` : `${r.nombre} huye con el botín`, 'alerta');
  }

  /** Los de la sala a los que se puede agarrar. */
  _buscados({ multi }) { return multi.lista.filter((r) => r.visto && !r.poli && !r.preso && (r.golpe || r.buscado)); }

  /** Me avisan que el arresto sirvió. */
  atrapado(r, mundo) {
    if (!this.activo || !(r.arresto > performance.now() - 6000)) return;
    r.arresto = 0;
    this._cobrar(PAGA.jugador, `${r.nombre} va para La Zulia`, mundo);
  }

  _cobrar(n, texto, mundo) {
    this.presos++;
    this.gano += n;
    mundo.progreso.ganar(n, 3);
    mundo.ui.aviso(`${texto}: +$${n}`, 'bien');
    mundo.audio.caja();
  }

  // ───────── Ladrones del barrio, para cuando nadie de la sala está robando ─────────
  _nuevoCaso(mundo) {
    const J = mundo.jugador.pos, r = this.r, op = GOLPES.map((g, i) => [g, i]).filter(([g]) => { const d = Math.hypot(g.x - J.x, g.z - J.z); return d > 45 && d < 210; }), [g, i] = r.de(op);
    const n = mundo.npcs.agregar(g.x, g.z, 'guion', r() * 6), lejos = ENTREGAS.filter((z) => Math.hypot(z.x - g.x, z.z - g.z) > 90), fin = r.de(lejos);
    const c = this.caso = { i, g, n, fase: 'roba', t: r.entre(12, 18), ruta: ruta(g, fin), fin };
    Object.assign(n, { firme: true, ladron: true, nombre: 'El ladrón', guion: (dt) => this._mover(c, dt, mundo), pose: (dt) => n.pj.gesto(dt, c.fase === 'preso' ? 'rendirse' : 'recoger', 0.5) });
    mundo.encargos.sonar(i);
    mundo.ui.aviso(`Alarma: ${g.nombre}, ${zonaDe(g.x, g.z)}`, 'alerta');
  }

  _mover(c, dt, mundo) {
    const { n } = c, J = mundo.jugador, d = Math.hypot(n.pos.x - J.pos.x, n.pos.z - J.pos.z);
    c.t -= dt;
    if (c.fase === 'preso') return;
    if (c.fase === 'roba') {
      if (c.t > 0 && d > 16) return;
      c.fase = 'huye';
      const pose = n.pose;
      n.pose = (q) => (c.fase === 'huye' ? n.pj.caminar(q, n.paso) : pose(q));
      if (d < 60) mundo.ui.aviso('¡Arrancó a correr!', 'alerta');
    }
    const p = c.ruta[0];
    if (mundo.npcs._ir(n, p.x, p.z, 5.1, dt, mundo.colisiones) < 1.6) c.ruta.shift();
    // Se atascó en una esquina: sigue por la próxima
    c.lento = Math.hypot(n.pos.x - (c.x ?? 0), n.pos.z - (c.z ?? 0)) < 2.2 * dt ? (c.lento ?? 0) + dt : 0;
    c.x = n.pos.x; c.z = n.pos.z;
    if (c.lento > 1.5) { c.lento = 0; if (c.ruta.length > 1) c.ruta.shift(); else c.ruta.length = 0; }
    if (!c.ruta.length) { mundo.ui.aviso('El ladrón se te escapó'); this._soltarCaso(mundo); }
  }

  _soltarCaso(mundo) {
    const c = this.caso;
    if (!c) return;
    this.caso = null;
    this.proximo = this.r.entre(14, 28);
    if (mundo.npcs.lista.includes(c.n)) mundo.npcs._quitar(c.n);
  }

  // ───────── Lo que ofrece y lo que muestra ─────────
  opcion(mundo) {
    if (!this.activo) return null;
    const J = mundo.jugador, dist = (p) => Math.hypot(p.x - J.pos.x, p.z - J.pos.z), c = this.caso;
    if (c && c.fase !== 'preso' && dist(c.n.pos) < 2.6) {
      return { d: 0, texto: 'Arrestar al ladrón', hacer: () => {
        Object.assign(c, { fase: 'preso', t: 3.2 });
        c.n.modo = 'guion';
        J.gesto('saludar', 0.6, true);
        mundo.audio.alto(J.pos);
        this._cobrar(PAGA.ladron, 'Preso: va para La Zulia', mundo);
      } };
    }
    for (const r of this._buscados(mundo)) {
      if (dist(r.pos) > 3.4 || Math.hypot(r.vx, r.vz) > 5.5 || r.arresto > performance.now() - 2500) continue;
      return { d: 0, texto: `Arrestar a ${r.nombre}`, hacer: () => { r.arresto = performance.now(); mundo.audio.alto(J.pos); mundo.multi.mandar('arresto', null, r.id); } };
    }
    return null;
  }

  get tarea() {
    const c = this.caso, r = this.sigue;
    if (r) return { titulo: r.golpe ? GOLPES[r.golpe[0]].nombre : r.nombre, paga: PAGA.jugador, pasos: ['Llega al sitio', `Arresta a ${r.nombre}`], i: r.golpe?.[1] === 1 ? 0 : 1, pista: this.pegado > 0 ? 'Mantente pegado: le cierras el paso' : 'De cerca, a pie, con el botón de acción', avance: this.pegado > 0 ? Math.min(1, this.pegado / TARDA) : 0 };
    if (c && c.fase !== 'preso') return { titulo: c.g.nombre, paga: PAGA.ladron, pasos: ['Llega antes de que se vaya', 'Atrapa al ladrón'], i: c.fase === 'roba' ? 0 : 1, pista: c.fase === 'huye' ? `Va hacia ${c.fin.nombre}` : 'Sigue el punto rojo del mapa', avance: 0 };
    return { titulo: `De guardia · ${reloj(this.t)}`, paga: this.gano, pasos: ['Patrulla mientras suena una alarma'], i: 0, pista: '', avance: 0 };
  }

  marcas(L) {
    if (!this.activo) return;
    const c = this.caso;
    if (c) { this.marca.x = c.n.pos.x; this.marca.z = c.n.pos.z; L.push(this.marca); }
  }

  actualizar(dt, entrada, mundo, t) {
    const { jugador: J, multi, audio, ui } = mundo, v = J.maneja ? J.vehiculo : null;
    if (!this.activo) { this.descanso = Math.max(0, this.descanso - dt); return; }
    if ((this.t -= dt) <= 0) { this.salir(mundo, 'Terminó tu guardia'); return; }
    if (this.t < 20 && this.t + dt >= 20) ui.aviso('Te quedan 20 segundos de guardia');

    const luces = v?.partes.coctelera;
    if (entrada.pulsada('KeyL')) { if (luces) { this.sirena = !this.sirena; multi.tocar(); } else ui.aviso('La sirena es la de la patrulla'); }
    if (!luces && this.sirena) { this.sirena = false; multi.tocar(); }
    if (this.con && this.con !== v) titilar(this.con, 0, false);
    this.con = luces ? v : null;
    if (luces) titilar(v, t, this.sirena);
    this.voz.v = v;

    const c = this.caso, buscados = this._buscados(mundo);
    if (c?.n.modo === 'huye' || c?.n.modo === 'regresa') c.n.modo = 'guion'; // lo tumbaron y se levantó: sigue en lo suyo
    if (c?.fase === 'preso' && c.t <= 0) this._soltarCaso(mundo);
    else if (c && (this.revisa = (this.revisa ?? 0) - dt) <= 0) { this.revisa = 1; if (c.fase === 'roba') mundo.encargos.sonar(c.i); }

    // El más cercano de los que se buscan en la sala. Con la patrulla pegada un rato, se le apaga el motor
    let r = null, dm = Infinity;
    for (const o of buscados) { const d = Math.hypot(o.pos.x - J.pos.x, o.pos.z - J.pos.z); if (d < dm) { dm = d; r = o; } }
    this.sigue = r;
    if (r && v && r.v && dm < CIERRA && !(r.cerrado > performance.now())) {
      this.pegado = (this.pegado ?? 0) + dt;
      if (this.pegado > TARDA) { this.pegado = 0; r.cerrado = performance.now() + 15000; multi.mandar('intercepta', null, r.id); audio.alto(J.pos); ui.aviso(`Le cerraste el paso a ${r.nombre}: bájate y arréstalo`, 'bien'); }
    } else this.pegado = Math.max(0, (this.pegado ?? 0) - dt * 2);

    if (r || c) return;
    if ((this.proximo -= dt) <= 0) this._nuevoCaso(mundo);
  }
}
