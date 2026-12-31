import * as THREE from 'three';
import { NODOS, alturaSuelo } from './map.js';
import { zonaDe } from './lugares.js';
import { numero } from './remotos.js';
import { nuevoId } from './police.js';
import { BANDAS, TIPO } from './rivales.js';
import { COLORES_CARTEL } from './cartel.js';
import { clamp } from './utils.js';

/** Los modos. El número (1, 2, 3) es lo que se manda por la red. */
export const MODOS = [null,
  { nombre: 'Guerra de Bandas', corto: 'Guerra', paga: 130, dura: 300, motivo: 'guerra de bandas', nota: 'Tres zonas en disputa. Párate en una para tomarla y aguántala contra la otra banda. Cada cártel de la sala pelea por su cuenta' },
  { nombre: 'Convoy', corto: 'Convoy', paga: 190, dura: 300, motivo: 'contrabando en un camión', nota: 'Lleven el camión al otro lado del barrio. Uno maneja y los demás cubren desde los puestos o en moto. Pagan según cómo llegue la carga' },
  { nombre: 'Cacería', corto: 'Cacería', paga: 140, dura: 240, motivo: 'un encargo callejero', nota: 'Alguien paga por tumbar al jefe de una banda. Anda con guardaespaldas: busca cobertura' },
];
export const GUERRA = 1, CONVOY = 2, CACERIA = 3;
const EN_CURSO = 0, GANADO = 1, PERDIDO = 2;
const N = 20; // números propios de cada modo
const RADIO = 9, TOMAR = 6, META = 60, CADA = 2; // m de cada zona · s para tomarla · puntos para ganar · s por punto
const LA_BANDA = 1, EL_BARRIO = 2; // bandos que no son un cártel
const CAMION = 'reparto', AGUANTE = 3.2, PASADAS = [0.2, 0.48, 0.74]; // cuántas veces más aguanta que un carro · cuándo le salen
const DESCANSO = 25; // s entre un modo y otro
const CONSUELO = 20; // $ por haberlo intentado
const CAMPOS = [
  [[-4, -72], [62, -72], [-70, -72]], [[-6, 20], [62, 46], [-70, 20]], [[-70, 155.5], [0, 155.5], [62, 155.5]],
];
/** El camión sale de un lado y termina en el otro: [x, z, rumbo, x de llegada, z de llegada]. */
const RUTAS = [[-34, -118, Math.PI / 2, 78, 145.5], [-122, 44, 0, 62, -100], [20, 155.5, -Math.PI / 2, -40, -118]];
const JEFES = ['El Tuerto', 'Mandíbula', 'La Culebra', 'Cara e’ Tabla', 'El Compadre'];
const nodos = Object.values(NODOS);
const dist = (a, x, z) => Math.hypot(a.x - x, a.z - z);

/**
 * Los modos de la partida, solo o en sala. Todo lo que pasa cabe en unos cuantos números (`actual`): los lleva el aparato con el mando
 * y viajan junto con la policía y los rivales, así el que entra tarde o el que toma el mando sigue en el mismo punto.
 * Cada quien decide si participa (`voy`) y cobra en su propio aparato, una sola vez.
 */
export class Modos {
  constructor(escena) {
    this.escena = escena;
    this.actual = null; // { tipo, id, fase, t, lider, d: [N números] }
    this.voy = false;
    this.visto = this.cobrado = 0; // id del último modo anunciado y del último pagado
    this.espera = this.solos = this.refuerzo = this.sinChofer = this.puja = this.punto = this.reloj = 0;
    this.camion = null; // el que está parado aquí o el que manejo
    this.aros = Array.from({ length: 3 }, () => {
      const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5 });
      const a = new THREE.Mesh(new THREE.RingGeometry(RADIO - 0.35, RADIO, 40).rotateX(-Math.PI / 2), m), c = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 13, 16, 1, true).translate(0, 6.5, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, fog: false }));
      g.add(a, c);
      g.visible = false;
      escena.add(g);
      return g;
    });
    this.puntos = Array.from({ length: 4 }, () => ({ x: 0, z: 0, color: '#ffc52e', r: 11, borde: true }));
  }

  get esMio() { return !this.multi?.dentro || this.multi.soyMando; }
  /** Por qué me metieron preso, si fue por esto. */
  get motivo() { return this.voy && this.actual ? MODOS[this.actual.tipo].motivo : ''; }

  /** Por qué no se puede ahora, o ''. */
  impide({ jugador: J, carcel, encargos }) {
    if (J.poli) return 'De guardia no: tú los atrapas';
    if (carcel.activa) return 'Desde La Zulia no se puede';
    if (J.adentro) return 'Sal de la casa primero';
    if (encargos.conBotin) return 'Primero entrega el botín';
    return '';
  }

  // ───────── Empezar, entrar y salir ─────────
  pedir(tipo, mundo) {
    const { multi, ui } = mundo, no = this.impide(mundo) || (this.actual && 'Ya hay un modo en marcha') || (this.esMio && this.espera > 0 && `Espera ${Math.ceil(this.espera)} s`);
    if (no) { ui.aviso(no); return false; }
    if (this.esMio) this._empezar(tipo, multi.num, mundo.jugador.pos, mundo); else { multi.mandar('pide', tipo, multi.jefe.id); ui.aviso('Armando la movida…'); }
    return true;
  }

  /** Otro de la sala quiere empezar uno, y el mando lo tengo yo. */
  recibirPide(r, tipo, mundo) {
    if (!this.esMio || this.actual || this.espera > 0 || r.poli || r.preso || !MODOS[tipo | 0]) return;
    this._empezar(tipo | 0, r.num, r.pos, mundo);
  }

  unirse(mundo) {
    const no = this.impide(mundo);
    if (no) { mundo.ui.aviso(no); return; }
    if (!this.actual || this.actual.fase !== EN_CURSO) return;
    this.voy = true;
    mundo.multi.tocar();
  }

  salir(mundo, texto = '') {
    if (!this.voy) return;
    this.voy = false;
    mundo.multi.tocar();
    if (texto) mundo.ui.aviso(texto);
  }

  _empezar(tipo, lider, p, mundo) {
    const { rivales } = mundo, d = Array(N).fill(0);
    if (tipo === GUERRA) {
      let c = 0;
      CAMPOS.forEach((z, i) => { if (dist(p, ...z[0]) < dist(p, ...CAMPOS[c][0])) c = i; });
      d[0] = c;
      d[19] = Math.floor(Math.random() * BANDAS.length);
      d[10] = LA_BANDA;
    } else if (tipo === CONVOY) {
      let c = 0;
      RUTAS.forEach((r, i) => { if (dist(p, r[0], r[1]) < dist(p, RUTAS[c][0], RUTAS[c][1])) c = i; });
      d[0] = c;
      [d[1], d[2], d[3]] = RUTAS[c];
      d[4] = 100;
    } else {
      const op = nodos.filter((n) => { const l = dist(p, n.x, n.z); return l > 70 && l < 190; }), n = op[Math.floor(Math.random() * op.length)] ?? nodos[0];
      d[1] = n.x; d[2] = n.z;
      d[3] = Math.floor(Math.random() * JEFES.length);
      d[19] = Math.floor(Math.random() * BANDAS.length);
    }
    for (const q of [...rivales.lista]) if (q.esquina && dist(q.pos, p.x, p.z) > 30) rivales.quitar(q); // les deja el cupo a los del modo
    this.actual = { tipo, id: nuevoId(), fase: EN_CURSO, t: MODOS[tipo].dura, lider, d };
    this.refuerzo = this.solos = this.punto = 0;
  }

  // ───────── Bandos ─────────
  _bando(cartel) { return cartel ? numero(cartel.id) : EL_BARRIO; }
  _nombreBando(b, { cartel }) {
    if (b === LA_BANDA) return BANDAS[this.actual.d[19]]?.n ?? 'La banda';
    if (b === EL_BARRIO) return 'El barrio';
    return cartel.mio && numero(cartel.mio.id) === b ? cartel.mio.n : cartel.todos().find((o) => numero(o.cartel.id) === b)?.cartel.n ?? 'Otro cártel';
  }
  _colorBando(b, { cartel }) {
    if (b === LA_BANDA) return '#ff5a3c';
    if (b === EL_BARRIO) return '#7cc4ff';
    const c = cartel.mio && numero(cartel.mio.id) === b ? cartel.mio : cartel.todos().find((o) => numero(o.cartel.id) === b)?.cartel;
    return c ? COLORES_CARTEL[c.k] : '#fff3da';
  }
  /** ¿Es del otro bando en la guerra en curso? */
  enemigo(r, { cartel }) { return this.voy && r.enModo && this.actual?.tipo === GUERRA && this._bando(cartel.mio) !== this._bando(r.cartel); }

  // ───────── Por cuadro ─────────
  actualizar(dt, mundo) {
    const { multi, ui } = mundo, E = this.actual;
    this.espera -= dt;
    if (E && E.id !== this.visto) {
      this.visto = E.id;
      this.voy = E.lider === multi.num && !this.impide(mundo);
      multi.tocar();
      if (this.voy) ui.aviso(`${MODOS[E.tipo].nombre}: ¡arrancó!`, 'bien');
      else ui.aviso(`${multi.por(E.lider)?.nombre ?? 'La sala'} armó ${MODOS[E.tipo].nombre}: ${ui.segun('únete con K', 'únete en Acciones → Modos')}`);
    }
    if (!E && this.voy) this.salir(mundo);
    if (E) {
      E.t -= dt;
      if (this.esMio) this._llevar(dt, mundo);
      if (this.actual?.fase && this.cobrado !== E.id) { this.cobrado = E.id; if (this.voy) this._cobrar(mundo); }
    }
    this._elCamion(dt, mundo);
    this._pintar(mundo);
  }

  /** Solo el que tiene el mando: decide cómo va la cosa. */
  _llevar(dt, mundo) {
    const E = this.actual, { multi, rivales } = mundo;
    if (E.fase !== EN_CURSO) { if (E.t <= 0) this._cerrar(rivales); return; }
    this.solos = this.voy || multi.lista.some((r) => r.enModo && r.visto) ? 0 : this.solos + dt;
    if (this.solos > 10) { this._cerrar(rivales); return; } // no quedó nadie
    if (E.tipo === GUERRA) this._guerra(dt, mundo); else if (E.tipo === CONVOY) this._convoy(dt, mundo); else this._caceria(dt, mundo);
    if (E.t <= 0 && E.fase === EN_CURSO) this._termina(E.tipo === GUERRA ? GANADO : PERDIDO, rivales); // en la guerra gana el que lleve más puntos
  }

  _termina(fase, rivales) {
    Object.assign(this.actual, { fase, t: 5 });
    for (const q of [...rivales.lista]) if (q.de === 'modo' && q.vida > 0) rivales.quitar(q);
  }
  _cerrar(rivales) { rivales.despejar('modo'); this.actual = null; this.espera = DESCANSO; }

  /** Un rival del modo cerca de (x, z), que va para allá. */
  _mandar(x, z, tipo, mundo, { lejos = 15, radio = 5, moto = false, banda = this.actual.d[19] } = {}) {
    const { rivales, jugador, multi } = mundo, p = moto ? { x, z } : rivales.sitio(x, z, lejos, mundo, [jugador, ...multi.lista.filter((r) => r.visto)]);
    const q = p && rivales.poner({ ...p, banda: banda | 0, tipo, radio, moto });
    if (!q) return null;
    q.centro.x = q.meta.x = x; q.centro.z = q.meta.z = z;
    return q;
  }

  /** Los que participan y andan en la calle: { pos, bando }. */
  _gente({ jugador: J, multi, cartel, carcel }) {
    const L = this.g ??= [];
    L.length = 0;
    if (this.voy && !J.adentro && J.vida > 0 && !carcel.activa) L.push({ pos: J.pos, b: this._bando(cartel.mio) });
    for (const r of multi.lista) if (r.enModo && r.visto && !r.adentro && !r.preso) L.push({ pos: r.pos, b: this._bando(r.cartel) });
    return L;
  }

  _guerra(dt, mundo) {
    const E = this.actual, { d } = E, { rivales } = mundo, Z = CAMPOS[d[0]];
    if ((this.reloj -= dt) <= 0) { // cinco veces por segundo sobra
      const paso = 0.2 - this.reloj, G = this._gente(mundo);
      this.reloj = 0.2;
      Z.forEach(([x, z], i) => {
        let b = 0, pelea = false;
        for (const g of G) if (dist(g.pos, x, z) < RADIO) { if (b && b !== g.b) pelea = true; b = g.b; }
        for (const q of rivales.lista) if (!q.pana && q.vida > 0 && q.de === 'modo' && dist(q.pos, x, z) < RADIO) { if (b && b !== LA_BANDA) pelea = true; b = LA_BANDA; break; }
        const k = 1 + i * 3;
        if (pelea) return;
        if (!b || b === d[k]) { d[k + 1] = Math.max(0, d[k + 1] - paso / TOMAR); return; }
        if (d[k + 2] !== b) { d[k + 2] = b; d[k + 1] = 0; }
        if ((d[k + 1] += paso / TOMAR) >= 1) { d[k] = b; d[k + 1] = 0; }
      });
    }
    if ((this.punto += dt) > CADA) {
      this.punto -= CADA;
      for (let i = 0; i < 3; i++) {
        const b = d[1 + i * 3];
        if (!b || (b === LA_BANDA && this._gente(mundo).length < 3 && (this.mitad = !this.mitad))) continue; // con poca gente la banda suma a la mitad
        for (let k = 10; k < 18; k += 2) if (d[k] === b || !d[k]) { d[k] = b; if (++d[k + 1] >= META) this._termina(GANADO, rivales); break; }
      }
      if (E.fase) return;
    }
    // Refuerzos: a la zona que no tengan, o a la que tengan sin nadie
    if ((this.refuerzo -= dt) > 0) return;
    this.refuerzo = 5;
    if (rivales.enemigos >= rivales.tope || d[18] > rivales.tope * 6) return;
    const cuantos = Z.map(([x, z]) => rivales.lista.filter((q) => q.de === 'modo' && q.vida > 0 && dist(q.centro, x, z) < 2).length);
    let i = 0;
    for (let k = 1; k < 3; k++) if (cuantos[k] < cuantos[i] || (cuantos[k] === cuantos[i] && d[1 + k * 3] !== LA_BANDA && d[1 + i * 3] === LA_BANDA)) i = k;
    const n = d[18]++;
    this._mandar(...Z[i], n % 4 === 3 ? TIPO.pesado : n % 2 ? TIPO.rafaga : TIPO.raso, mundo, { lejos: 12 });
    if (d[18] < 3) this.refuerzo = 0.3; // de entrada llegan varios
  }

  _convoy(dt, mundo) {
    const E = this.actual, { d } = E, { jugador: J, multi, rivales, vehiculos } = mundo, [x0, z0, , x1, z1] = RUTAS[d[0]];
    const mio = J.maneja && J.vehiculo.convoy, r = mio ? null : multi.lista.find((o) => o.v && o.convoy && o.visto);
    let rap = 0;
    if (mio || r) {
      const v = mio ? J.vehiculo : r;
      d[1] = v.pos.x; d[2] = v.pos.z; d[3] = v.rumbo;
      d[4] = mio ? v.vida : r.vidaV;
      d[5] = mio ? multi.num || 1 : r.num;
      rap = v.rapidez;
      this.sinChofer = 0;
    } else {
      if (d[5] && (d[5] === (multi.num || 1) || (this.sinChofer += dt) > 1.3)) d[5] = 0;
      const c = this.camion;
      if (!d[5] && c && vehiculos.lista.includes(c)) { d[1] = c.pos.x; d[2] = c.pos.z; d[3] = c.rumbo; d[4] = c.vida; }
    }
    if (d[4] <= 0) { this._termina(PERDIDO, rivales); return; }
    const falta = Math.hypot(x1 - d[1], z1 - d[2]), avance = 1 - falta / Math.hypot(x1 - x0, z1 - z0);
    d[7] = Math.max(d[7], avance);
    if (falta < 11 && rap < 5 && (mio || r)) { this._termina(GANADO, rivales); return; }
    // Le salen al paso desde la esquina de adelante: unos en moto y otros a pie
    if (d[6] < PASADAS.length && avance > PASADAS[d[6]]) {
      d[6]++;
      let n = null, m = Infinity;
      for (const o of nodos) { const l = dist(o, d[1], d[2]), f = dist(o, x1, z1); if (l > 32 && l < 95 && f < m) { m = f; n = o; } }
      for (const q of [...rivales.lista]) if (q.de === 'modo' && dist(q.pos, d[1], d[2]) > 70) rivales.quitar(q);
      const b = d[6] % 2, cupo = rivales.tope - rivales.enemigos;
      if (n) for (let i = 0; i < Math.min(cupo, 3); i++) this._mandar(n.x + i * 2.5, n.z + (i % 2) * 2.5, i ? TIPO.raso : TIPO.rafaga, mundo, { moto: i < 2, lejos: 8, banda: b });
      for (const q of rivales.lista) if (q.de === 'modo') { q.donde.x = q.centro.x = d[1]; q.donde.z = q.centro.z = d[2]; q.memoria = 12; }
    }
  }

  _caceria(dt, mundo) {
    const { d } = this.actual, { rivales } = mundo;
    if ((this.refuerzo -= dt) > 0) return;
    this.refuerzo = 2;
    let jefe = null, n = 0;
    for (const q of rivales.lista) if (q.de === 'modo' && q.vida > 0) { if (q.tipo === TIPO.jefe) jefe = q; else n++; }
    if (!jefe && !d[4]) { jefe = this._mandar(d[1], d[2], TIPO.jefe, mundo, { lejos: 5, radio: 7 }); if (!jefe) return; }
    const guardias = Math.min(rivales.tope - 1, 2 + this._gente(mundo).length);
    while (d[4] < guardias && n < guardias) { d[4]++; n++; this._mandar(d[1], d[2], d[4] === 2 ? TIPO.pesado : d[4] % 2 ? TIPO.rafaga : TIPO.raso, mundo, { lejos: 6, radio: 7 }); }
    if (jefe) { d[1] = jefe.pos.x; d[2] = jefe.pos.z; d[6] = jefe.vida; }
    d[4] = Math.max(1, d[4]);
  }

  /** Cayó un rival (lo cuenta rivales.js, en el aparato con el mando). */
  cayo(q, quien, { rivales }) {
    const E = this.actual;
    if (q.de !== 'modo' || !E || E.fase || E.tipo !== CACERIA || q.tipo !== TIPO.jefe) return;
    E.d[5] = quien;
    this._termina(GANADO, rivales);
  }

  /** Cada aparato paga lo suyo, con su propia tabla. */
  _cobrar(mundo) {
    const E = this.actual, { d } = E, M = MODOS[E.tipo], { ui, progreso, audio, cartel, multi, jugador: J } = mundo;
    let gane = E.fase === GANADO, paga = M.paga, extra = '';
    if (E.tipo === GUERRA) {
      let b = 0, m = 0;
      for (let k = 10; k < 18; k += 2) if (d[k + 1] > m) { m = d[k + 1]; b = d[k]; }
      gane = b === this._bando(cartel.mio);
      extra = `${b ? this._nombreBando(b, mundo) : 'Nadie'}: ${m} puntos`;
    } else if (E.tipo === CONVOY) { paga = Math.round(M.paga * (0.4 + 0.6 * clamp(d[4], 0, 100) / 100)); extra = `La carga llegó al ${Math.round(clamp(d[4], 0, 100))} %`; }
    else if (gane && d[5] === multi.num) { paga += 40; extra = 'Tú tumbaste al jefe: +$40'; }
    if (!gane) paga = CONSUELO;
    progreso.ganar(paga, gane ? 12 : 1, true);
    ui.balance(gane ? `${M.nombre}: ganaste` : `${M.nombre}: se perdió`, [`+$${paga}`, (gane || E.tipo === GUERRA) && extra].filter(Boolean), gane ? 'bien' : 'alerta');
    audio.caja();
    if (gane && !J.vehiculo) J.gesto('celebrar', 1.4, false);
  }

  // ───────── El camión ─────────
  /** Parado, cada aparato tiene el suyo en el mismo sitio. Andando, solo existe el del que lo maneja. */
  _elCamion(dt, mundo) {
    const { jugador: J, vehiculos, multi, policia } = mundo, E = this.actual, hay = E?.tipo === CONVOY && E.fase === EN_CURSO, mio = J.maneja && J.vehiculo.convoy;
    if (this.camion && !vehiculos.lista.includes(this.camion)) this.camion = null;
    if (!hay) {
      if (mio) J.vehiculo.convoy = false; // se queda siendo un camión cualquiera
      else if (this.camion && this.camion !== J.vehiculo) vehiculos.quitar(this.camion);
      this.camion = null;
      return;
    }
    const { d } = E, yo = multi.num || 1;
    if (mio) {
      if (this.camion && this.camion !== J.vehiculo) vehiculos.quitar(this.camion);
      this.camion = J.vehiculo;
      this.camion.dureza = AGUANTE;
      this.puja = d[5] && d[5] !== yo ? this.puja + dt : 0;
      if (this.puja > 1.5) { J.bajar(mundo, true); vehiculos.quitar(this.camion); this.camion = null; mundo.ui.aviso('Alguien agarró el volante primero'); }
      if (d[7] > 0.4 && this.sapo !== E.id) { this.sapo = E.id; policia.delito(Math.max(0, 2 - policia.calor), 'Denunciaron el camión: viene PoliCarabobo', mundo); }
      return;
    }
    if (!d[5] && !this.camion) {
      const v = this.camion = vehiculos.crear(CAMION, d[1], d[2], d[3], 2);
      Object.assign(v, { convoy: true, robado: true, vida: d[4], dureza: AGUANTE });
    } else if (d[5] && d[5] !== yo && this.camion) { vehiculos.quitar(this.camion); this.camion = null; }
    else if (!d[5] && !this.esMio) { // el sitio bueno es el del que lleva el mando
      const c = this.camion;
      if (Math.hypot(c.pos.x - d[1], c.pos.z - d[2]) > 2.5) { c.pos.x = d[1]; c.pos.z = d[2]; c.rumbo = d[3]; }
      c.vida = d[4];
    }
  }

  // ───────── Lo que se ve ─────────
  _pintar(mundo) {
    const E = this.actual, on = !!E && E.fase === EN_CURSO, L = this.sitios ??= [];
    L.length = 0;
    if (on && E.tipo === GUERRA) CAMPOS[E.d[0]].forEach(([x, z], i) => L.push([x, z, E.d[1 + i * 3] ? this._colorBando(E.d[1 + i * 3], mundo) : '#fff3da']));
    else if (on && E.tipo === CONVOY) { const r = RUTAS[E.d[0]]; L.push([r[3], r[4], '#ffc52e']); }
    this.aros.forEach((g, i) => {
      const s = L[i];
      g.visible = !!s && this.voy;
      if (!g.visible) return;
      if (g.position.x !== s[0] || g.position.z !== s[1]) g.position.set(s[0], alturaSuelo(s[0], s[1]) + 0.06, s[1]);
      if (g.tono !== s[2]) { g.tono = s[2]; for (const m of g.children) m.material.color.set(s[2]); }
    });
  }

  marcas(L, mundo) {
    const E = this.actual;
    if (!E || E.fase || !this.voy) return;
    let n = 0;
    const pon = (x, z, color, r = 11) => { const p = this.puntos[n++]; Object.assign(p, { x, z, color, r }); L.push(p); };
    for (const [x, z, c] of this.sitios) pon(x, z, c, 12);
    if (E.tipo === CONVOY && !(mundo.jugador.vehiculo?.convoy)) pon(E.d[1], E.d[2], '#6fe0b4', 10);
    if (E.tipo === CACERIA) pon(E.d[1], E.d[2], '#ff5a3c', 12);
  }

  /** Lo que dice el tablero, con la misma forma que un golpe. */
  tarea(mundo) {
    const E = this.actual;
    if (!E || !this.voy || E.fase) return null;
    const { d } = E, M = MODOS[E.tipo], J = mundo.jugador, reloj = `${Math.floor(Math.max(0, E.t) / 60)}:${String(Math.floor(Math.max(0, E.t) % 60)).padStart(2, '0')}`;
    const T = this.tablero ??= { pasos: [] };
    Object.assign(T, { titulo: `${M.corto} ${reloj}`, paga: M.paga, avance: 0, i: 0 });
    if (E.tipo === GUERRA) {
      const yo = this._bando(mundo.cartel.mio);
      let mias = 0, mios = 0, otros = 0;
      for (let i = 0; i < 3; i++) {
        if (d[1 + i * 3] === yo) mias++;
        const [x, z] = CAMPOS[d[0]][i];
        if (dist(J.pos, x, z) < RADIO) T.avance = d[2 + i * 3];
      }
      for (let k = 10; k < 18; k += 2) if (d[k] === yo) mios = d[k + 1]; else otros = Math.max(otros, d[k + 1]);
      T.pasos = [`Zonas tuyas: ${mias} de 3`];
      T.pista = `Tú ${mios} · ellos ${otros} · gana el que llegue a ${META}`;
    } else if (E.tipo === CONVOY) {
      const r = RUTAS[d[0]], va = J.vehiculo && (J.vehiculo.convoy || J.con?.convoy);
      T.pasos = [d[5] ? (va ? `Lleva la carga a ${zonaDe(r[3], r[4])}` : 'Acompaña el camión') : 'Móntate en el camión'];
      T.pista = `Carga: ${Math.round(d[4])} % · faltan ${Math.round(Math.hypot(r[3] - d[1], r[4] - d[2]) / 10) * 10} m`;
    } else {
      T.pasos = [`Tumba a ${JEFES[d[3]] ?? 'el jefe'}, de ${BANDAS[d[19]]?.n ?? 'la banda'}`];
      T.pista = `En ${zonaDe(d[1], d[2])}, a ${Math.round(dist(J.pos, d[1], d[2]) / 10) * 10} m`;
      T.avance = d[6] ? 1 - clamp(d[6] / 240, 0, 1) : 0;
    }
    return T;
  }

  // ───────── Compartido con la sala ─────────
  empacar(e, i) {
    const E = this.actual;
    e[i++] = E?.tipo ?? 0;
    if (!E) return i;
    e[i++] = E.id; e[i++] = E.fase; e[i++] = E.t; e[i++] = E.lider;
    for (let k = 0; k < N; k++) e[i++] = E.d[k];
    return i;
  }

  leer(e, i) {
    const tipo = e[i++] | 0;
    if (!tipo) { this.actual = null; return i; }
    if (!MODOS[tipo] || i + 4 + N > e.length) return -1;
    const id = e[i++], fase = clamp(e[i++] | 0, 0, 2), t = clamp(e[i++], 0, 600), lider = e[i++];
    if (this.actual?.id !== id) this.actual = { id, d: Array(N).fill(0) };
    const { d } = this.actual;
    Object.assign(this.actual, { tipo, fase, t, lider });
    for (let k = 0; k < N; k++) d[k] = clamp(e[i++], -16777216, 16777216);
    d[0] = clamp(d[0] | 0, 0, 2); // es un índice de la tabla
    d[19] = clamp(d[19] | 0, 0, BANDAS.length - 1);
    d[3] = tipo === CACERIA ? clamp(d[3] | 0, 0, JEFES.length - 1) : d[3];
    return i;
  }
}
