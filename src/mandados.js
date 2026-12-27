import * as THREE from 'three';
import { crearAzar, clamp, dampAngulo } from './utils.js';
import { alturaSuelo } from './map.js';
import { vecino } from './characters.js';

/** Vecinos que piden favores: nombre, dónde se paran. Cada uno descansa un rato entre un favor y otro. */
const VECINOS = [
  ['La señora Petra', -10.6, 12.6, true], ['El Negro Luis', 44.5, 12.6, false], ['La Chela', -61.9, -14, true], ['El señor Tomás', -46, 26.4, false],
  ['Yuleisi', 26, -39.6, true], ['El pescador Nando', -48, -145, false], ['La China', 14, -131, true], ['El viejo Eustaquio', 69.4, 32, false],
];
const COSAS = ['una bolsa de harina', 'unas medicinas', 'un termo de café', 'unas llaves', 'un repuesto', 'un pescado fresco', 'una torta'];
/** Orillas donde alguien espera una carrera, y a dónde puede ir. */
const ORILLAS = [[-60.9, 28.5], [46, 26.4], [-22, -127.8], [-78.6, -50], [20, -66.2], [-20, 66.2], [-60.9, -100], [69, 58], [-115.6, -40], [36, -127.8]];
const PIDEN = 3; // pasajeros esperando a la vez
const REPOSO = 80; // s para que un vecino vuelva a pedir algo

/** Encargos de cuadra: rápidos, limpios y con todo el mundo saludándote después. */
export class Mandados {
  constructor(escena, npcs, mangos) {
    const r = this.r = crearAzar(271);
    this.npcs = npcs;
    this.actual = null; // { tipo, de, meta, paga, que }
    this.viaje = null; // { n, v, meta, paga, golpes, t }
    this.t = 0;
    const rombo = new THREE.OctahedronGeometry(0.13, 0).scale(1, 1.5, 1), mat = new THREE.MeshBasicMaterial({ color: 0xffd12e }), azul = new THREE.MeshBasicMaterial({ color: 0x6fd0ff });
    const plantar = (x, z, extra, m, nombre) => {
      const n = npcs.agregar(x, z, 'guion', r() * 6.28, vecino(r, extra)), a = new THREE.Mesh(rombo, m);
      a.position.y = 2.2;
      n.pj.grupo.add(a);
      return Object.assign(n, { nombre, aviso: a, reposo: 0, guion: (dt, _, { jugador: J }) => { const dx = J.pos.x - n.pos.x, dz = J.pos.z - n.pos.z; if (dx * dx + dz * dz < 40) n.rumbo = dampAngulo(n.rumbo, Math.atan2(dx, dz), 5, dt); } });
    };
    this.vecinos = VECINOS.map(([nombre, x, z, falda], i) => Object.assign(plantar(x, z, { falda, largo: falda, gorra: falda ? null : r.de([0x2f6da8, 0xf0e6d0, null]) }, mat, nombre), { rol: 'mandado', pide: this._pedir(i) }));
    this.pasajeros = ORILLAS.slice(0, PIDEN).map(([x, z]) => plantar(x, z, { falda: false }, azul, 'Pasajero'));
    this.pasajeros.forEach((n, i) => { n.orilla = i; });
    this.mangos = mangos;
  }

  _pedir(i) {
    const k = this.r();
    if (k < 0.22) return { tipo: 'mangos', cuantos: 2, texto: 'traerle 2 mangos', paga: 8 };
    if (k < 0.4) return { tipo: 'birras', cuantos: 1, texto: 'traerle una birra', paga: 7 };
    const que = this.r.de(COSAS);
    return { tipo: 'llevar', que, texto: `llevar ${que}`, quien: (i + 1 + Math.floor(this.r() * (VECINOS.length - 1))) % VECINOS.length };
  }

  _libres() { return this.vecinos.filter((n) => n.reposo <= 0 && n.modo === 'guion' && this.npcs.lista.includes(n)); }

  /** A dónde ir para seguir (o conseguir) un mandado. */
  sitios() { return this.actual ? [this.actual.meta.pos] : this._libres().map((n) => n.pos); }
  esperan() { return this.viaje ? [this.viaje.meta] : this.pasajeros.filter((n) => this.npcs.lista.includes(n) && n.modo === 'guion').map((n) => n.pos); }

  opcion(mundo) {
    const { jugador: J, bolsillo: b, policia, ui, progreso } = mundo, a = this.actual;
    if (J.vehiculo || J.adentro) return null;
    const d = (n) => Math.hypot(n.pos.x - J.pos.x, n.pos.z - J.pos.z);
    if (a && a.tipo === 'llevar' && d(a.meta) < 2.4) return { d: 0.4, texto: `Entregarle ${a.que} a ${a.meta.nombre}`, hacer: () => this._cumplir(mundo) };
    const n = this.vecinos.find((o) => d(o) < 2.3 && o.modo === 'guion' && this.npcs.lista.includes(o));
    if (!n) return null;
    if (policia.estrellas > 0) return { d: 1, texto: `${n.nombre}: «¡Con esa gente atrás no, mijo!»`, hacer: () => {} };
    if (a) {
      if (a.de !== n) return { d: 1.3, texto: `${n.nombre}: «Termina primero lo de ${a.de.nombre}»`, hacer: () => {} };
      if (a.tipo !== 'llevar' && b[a.tipo] >= a.cuantos) return { d: 0.5, texto: `Darle ${a.cuantos > 1 ? `${a.cuantos} mangos` : 'la birra'} a ${n.nombre}`, hacer: () => { b[a.tipo] -= a.cuantos; this._cumplir(mundo); } };
      return { d: 1.3, texto: 'Dejar el mandado', hacer: () => { this.actual = null; ui.aviso('Dejaste el mandado'); } };
    }
    if (n.reposo > 0) return { d: 1.4, texto: `Saludar a ${n.nombre}`, hacer: () => mundo.saludar() };
    return { d: 0.9, texto: `Ayudar a ${n.nombre}: ${n.pide.texto}`, hacer: () => {
      const p = n.pide, meta = p.tipo === 'llevar' ? this.vecinos[p.quien] : n, lejos = Math.hypot(meta.pos.x - n.pos.x, meta.pos.z - n.pos.z);
      this.actual = { ...p, de: n, meta, t: 0, paga: Math.round((p.paga ?? 5 + lejos * 0.09) * progreso.bono) };
      J.gesto('entregar', 0.6);
      mundo.voces.frase(n.nombre, p.tipo === 'llevar' ? `Llévale ${p.que} a ${meta.nombre}, ¿sí?` : p.tipo === 'mangos' ? '¿Me tumbas un par de mangos?' : '¿Me consigues una fría en la cava?');
      ui.aviso(p.tipo === 'llevar' ? 'Mandado: es el punto amarillo del mapa' : 'Consíguelo y vuelve');
    } };
  }

  _cumplir(mundo) {
    const a = this.actual, { jugador: J, progreso, audio, ui, voces } = mundo, propina = a.t < 45 ? 2 : 0;
    this.actual = null;
    a.de.reposo = REPOSO;
    a.de.pide = this._pedir(this.vecinos.indexOf(a.de));
    J.gesto('entregar', 0.7);
    a.meta.saluda = 1.3;
    audio.caja();
    voces.vecino('gracias', J.pos, a.meta.nombre);
    progreso.cuentas.mandados++;
    ui.aviso(`Mandado cumplido: +$${a.paga}${propina ? ` y $${propina} por rápido` : ''}`, 'bien');
    progreso.ganar(a.paga + propina, 2);
  }

  cancelar() { this.actual = null; if (this.viaje) this._bajar(null); }

  marcas() {
    const m = this._libres().map((n) => ({ x: n.pos.x, z: n.pos.z, color: '#ffe08a', r: 6, borde: false }));
    if (!this.viaje) for (const p of this.esperan()) m.push({ x: p.x, z: p.z, color: '#6fd0ff', r: 6, borde: false });
    if (this.actual) m.push({ x: this.actual.meta.pos.x, z: this.actual.meta.pos.z, color: '#ffd12e', r: 12, borde: true });
    if (this.viaje) m.push({ x: this.viaje.meta.x, z: this.viaje.meta.z, color: '#6fd0ff', r: 12, borde: true });
    return m;
  }

  texto({ jugador: J }) {
    const a = this.actual, w = this.viaje, d = (p) => Math.round(Math.hypot(p.x - J.pos.x, p.z - J.pos.z));
    if (J.adentro) return '';
    if (w) return `Carrera: ${d(w.meta)} m ($${w.paga}). ${w.golpes ? 'Se quejó del golpe' : 'Maneja suave'}`;
    if (this.cerca) return this.cerca;
    if (!a) return '';
    return a.tipo === 'llevar' ? `Llevar ${a.que} a ${a.meta.nombre}: ${d(a.meta.pos)} m` : `Mandado: ${a.texto.replace('traerle', 'llevarle')} a ${a.de.nombre}`;
  }

  actualizar(dt, mundo) {
    this.t += dt;
    if (this.actual) this.actual.t += dt;
    const { jugador: J, policia } = mundo, y = 2.2 + Math.sin(this.t * 2.6) * 0.06;
    for (const n of this.vecinos) { n.reposo -= dt; n.aviso.visible = n.reposo <= 0 && !this.actual && n.modo === 'guion'; n.aviso.position.y = y; n.aviso.rotation.y = this.t * 1.6; }
    for (const n of this.pasajeros) { n.aviso.visible = !this.viaje && n.modo === 'guion'; n.aviso.position.y = y; n.aviso.rotation.y = this.t * 1.6; }
    this.cerca = '';
    if (this.viaje) this._llevar(dt, mundo);
    else if (J.vehiculo && J.vehiculo.esp.asiento && !['bici', 'bus', 'aseo'].includes(J.vehiculo.modelo)) this._recoger(dt, mundo);
    else this.para = 0;
    if (policia.estrellas > 1 && this.viaje) { mundo.ui.aviso('El pasajero se bajó: no quiere nada con la policía', 'alerta'); this._bajar(null); }
  }

  /** No hace falta ningún botón: te paras al lado y se monta. */
  _recoger(dt, mundo) {
    const { jugador: J, policia, ui, progreso } = mundo, v = J.vehiculo;
    const n = this.pasajeros.find((o) => o.modo === 'guion' && this.npcs.lista.includes(o) && Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < 6.5);
    if (!n) { this.para = 0; return; }
    if (policia.estrellas > 0) { this.cerca = 'Pasajero: «¡Con la ley atrás no me monto!»'; return; }
    this.cerca = 'Párate al lado del pasajero para llevarlo';
    this.para = v.rapidez < 1.2 ? this.para + dt : 0;
    if (this.para < 0.7) return;
    this.para = 0;
    const op = ORILLAS.filter(([x, z]) => Math.hypot(x - v.pos.x, z - v.pos.z) > 70), [x, z] = op[Math.floor(this.r() * op.length)], d = Math.abs(x - v.pos.x) + Math.abs(z - v.pos.z);
    this.viaje = { n, v, meta: { x, z }, paga: Math.round((7 + d * 0.08) * progreso.bono), golpes: 0, t: 0, solo: 0 };
    this.npcs.lista = this.npcs.lista.filter((o) => o !== n);
    n.aviso.visible = false;
    if (v.esMoto) { v.gMod.add(n.pj.grupo); n.pj.grupo.position.set(0, v.esp.asiento[0] - 0.84, v.esp.asiento[1] - 0.45); n.pj.grupo.rotation.set(0, 0, 0); n.pj.grupo.visible = true; } else n.pj.grupo.visible = false;
    mundo.audio.puerta();
    ui.aviso('Carrera: llévalo al punto celeste del mapa');
  }

  _llevar(dt, mundo) {
    const w = this.viaje, { v, n } = w, { jugador: J, audio, ui, voces, progreso } = mundo;
    w.t += dt;
    if (v.esMoto) n.pj.montar(dt, 0.1);
    if (v.golpe > 4 && !(w.queja > w.t)) { w.golpes++; w.queja = w.t + 2; voces.vecino('chofer', v.pos, 'Pasajero'); }
    if (w.t > 8 && !w.hablo) { w.hablo = true; voces.vecino('paseo', v.pos, 'Pasajero'); }
    w.solo = J.vehiculo === v ? 0 : w.solo + dt;
    if (w.solo > 5) { ui.aviso('Dejaste botado al pasajero'); this._bajar(null); return; }
    if (Math.hypot(w.meta.x - v.pos.x, w.meta.z - v.pos.z) > 8) return;
    this.cerca = 'Párate aquí para que se baje';
    if (v.rapidez > 1.5) return;
    const paga = Math.max(3, Math.round(w.paga * (1 - Math.min(0.6, w.golpes * 0.2)))), propina = w.golpes ? 0 : 3;
    this._bajar(w.meta);
    audio.caja();
    ui.aviso(`Carrera cobrada: +$${paga}${propina ? ` y $${propina} por manejar suave` : ''}`, 'bien');
    progreso.ganar(paga + propina, w.golpes ? 1 : 2);
  }

  /** Se baja al lado y sigue su camino; el próximo espera en otra orilla. */
  _bajar(meta) {
    const { n, v } = this.viaje, s = Math.sin(v.rumbo), k = Math.cos(v.rumbo), l = v.esp.radio + 0.7, g = n.pj.grupo;
    this.viaje = null;
    this.npcs.escena.add(g);
    n.pos.x = v.pos.x - k * l; n.pos.z = v.pos.z + s * l; n.pos.y = alturaSuelo(n.pos.x, n.pos.z);
    n.rumbo = v.rumbo;
    const lleno = new Set(this.pasajeros.map((o) => o.orilla)), libre = ORILLAS.map((_, i) => i).filter((i) => !lleno.has(i) && Math.hypot(ORILLAS[i][0] - v.pos.x, ORILLAS[i][1] - v.pos.z) > 50);
    n.orilla = libre[Math.floor(this.r() * libre.length)] ?? n.orilla;
    [n.casa.x, n.casa.z] = ORILLAS[n.orilla];
    n.fuera = this.npcs.tiempo + 30;
    this.npcs.lista.push(n);
    const p = this.npcs._puerta(n.pos, 3, 80) ?? { x: n.pos.x, z: n.pos.z };
    Object.assign(n, { modo: 'sale', reloj: 14, meta: p, saluda: meta ? clamp(1.3, 0, 2) : 0 });
  }
}
