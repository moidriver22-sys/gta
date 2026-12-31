import * as THREE from 'three';
import { vecino } from './characters.js';
import { alturaSuelo } from './map.js';
import { detras } from './vista.js';
import { conducirHacia } from './trafico.js';
import { esquinaCerca, mejorEsquina, nuevoId } from './police.js';
import { ARSENAL, ORDEN } from './arsenal.js';
import { balaContra, meDieron } from './tiros.js';
import { angulo, clamp, crearAzar, dampAngulo } from './utils.js';

/** Las bandas de la calle. Inventadas, como sus nombres. */
export const BANDAS = [
  { n: 'Los del Muelle', color: '#ff7a4d', ropa: { camisa: 0xc9482c, gorra: 0x23262b, pantalon: 0x2b3444, cadena: true, falda: false, shorts: false, largo: false, franja: 0x23262b } },
  { n: 'Los Cauchos', color: '#b78bff', ropa: { camisa: 0x6a45a8, gorra: 0x6a45a8, pantalon: 0x23262b, cadena: false, falda: false, shorts: true, largo: false, lentes: true, franja: null } },
];
const ROPA_PANA = { camisa: 0x2f8f6a, gorra: 0xf0e6d0, pantalon: 0x35507c, cadena: true, falda: false, shorts: false, largo: false, franja: 0xf0e6d0 };

/** tino: de pegar de cerca y quieto · cada: s entre ráfagas · balas: por ráfaga · dano: por bala. El orden es lo que se manda por la red. */
const TIPOS = [
  { nombre: 'raso', arma: 'glock', vida: 60, tino: 0.36, dano: 6, cada: 1.5, balas: 1, alcance: 38 },
  { nombre: 'ráfaga', arma: 'uzi', vida: 55, tino: 0.24, dano: 4, cada: 1.9, balas: 5, alcance: 28 },
  { nombre: 'pesado', arma: 'escopeta', vida: 95, tino: 0.5, dano: 15, cada: 2.3, balas: 1, alcance: 17 },
  { nombre: 'jefe', arma: 'fusil', vida: 240, tino: 0.36, dano: 7, cada: 1.7, balas: 3, alcance: 48 },
  { nombre: 'pana', arma: 'uzi', vida: 130, tino: 0.62, dano: 11, cada: 1.3, balas: 4, alcance: 34 },
];
export const TIPO = { raso: 0, rafaga: 1, pesado: 2, jefe: 3, pana: 4 };
/** Donde se para cada banda cuando no hay nada. Mientras no te metas con ellos, ellos no se meten contigo. */
const ESQUINAS = [
  { x: 112, z: 18, b: 0 }, { x: 62, z: -98, b: 0 }, { x: -122, z: -28, b: 1 }, { x: 20, z: 78, b: 1 }, { x: -70, z: 196, b: 1 }, { x: 60, z: 118, b: 0 },
];
const VISTA = 44, MEMORIA = 7; // m a los que te reconocen · s que te buscan después de perderte
const DESCANSO = 150; // s antes de que una esquina se vuelva a llenar
const POR_RIVAL = 7; // números de cada uno en el paquete compartido
const NOMBRES = ['El Chino', 'Yorman', 'La Flaca', 'El Gocho'];
const PRECIO_PANA = 25;

/**
 * Rivales de la calle: patrullan su esquina, buscan dónde cubrirse y tiran. También los panas que te acompañan cuando juegas solo.
 * Piensan pocas veces por segundo y por turnos; en cada cuadro solo caminan. En una sala los lleva el aparato con el mando
 * y los demás los reflejan, igual que la policía.
 */
export class Rivales {
  constructor(escena, vehiculos) {
    this.escena = escena;
    this.vehiculos = vehiculos;
    this.r = crearAzar(5150);
    this.lista = [];
    this.tope = 4; // cuántos a la vez (lo pone calidad.js)
    this.topePanas = 1;
    this.pozo = [[], [], []]; // cuerpos que ya se armaron, por ropa: se reutilizan
    this.esquinas = ESQUINAS.map((e) => ({ ...e, hasta: 0, bravo: 0, aviso: 0, gente: 0 }));
    this.t = this.turno = this.reloj = this.panico = this.apunta = 0;
    this.multi = null; // lo pone main.js
    this.alCaer = null; // (rival, número de quién) → modos.js
    // Lo que dejan en el piso: plata y balas
    const geo = new THREE.BoxGeometry(0.3, 0.12, 0.2), mat = new THREE.MeshBasicMaterial({ color: 0xffc52e });
    this.cosas = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(geo, mat); m.visible = false; escena.add(m); return { m, t: 0, plata: 0 }; });
    this.iC = 0;
    this._o = { x: 0, y: 0, z: 0 };
  }

  get ajena() { return !!this.multi && !this.multi.soyMando; }
  get enemigos() { let n = 0; for (const q of this.lista) if (!q.pana && q.vida > 0) n++; return n; }
  get panas() { return this.lista.filter((q) => q.pana); }

  // ───────── Entrar y salir ─────────
  /** o: { x, z, banda, tipo, radio (de su ronda), de (de quién es: 'esquina' o el modo), moto }. null si no caben más. */
  poner({ x, z, banda = 0, tipo = 0, radio = 5, de = 'modo', moto = false, id = nuevoId() }) {
    const pana = tipo === TIPO.pana, F = TIPOS[tipo], ropa = pana ? 2 : banda;
    if (!F || (!pana && this.lista.length >= this.tope + 4) || (!pana && id === undefined)) return null;
    const pj = this.pozo[ropa].pop() ?? vecino(this.r, pana ? ROPA_PANA : BANDAS[banda].ropa);
    pj.armas ??= {};
    pj.cuerpo.rotation.set(0, 0, 0);
    this.escena.add(pj.grupo);
    const q = {
      id, pj, ropa, banda, tipo, F, pana, de, pos: new THREE.Vector3(x, alturaSuelo(x, z), z), vel: new THREE.Vector3(), rumbo: this.r() * 6.28, rapidez: 0, vida: F.vida, agachado: false, vehiculo: null,
      centro: { x, z }, radio, meta: { x, z }, blanco: null, ve: false, memoria: 0, donde: { x, z }, gatillo: 1 + this.r(), rafaga: 0, piensa: this.r() * 0.4, cubre: 0, asoma: 0, lento: 0, cae: 0, golpe: 0, vino: false, turno: this.turno++,
      mov: 0, v: null, nodo: null, previo: null, atasco: 0, reversa: 0, puesto: 0, espejo: null,
    };
    if (moto) this._enMoto(q);
    this.lista.push(q);
    return q;
  }

  _enMoto(q) {
    const v = q.v = this.vehiculos.crear(this.r.si(0.5) ? 'bera' : 'ek', q.pos.x, q.pos.z, q.rumbo, Math.floor(this.r() * 3));
    v.conductor = 'rival';
    v.robado = true;
    v.sentar(q.pj);
    q.vehiculo = v;
  }

  /** Cae de la moto o se baja: la moto queda ahí. */
  _aPie(q) {
    const { v } = q;
    if (!v) return;
    q.v = q.vehiculo = null;
    q.pj.tiro = null;
    v.bajar();
    v.conductor = null;
    v.soltarControles();
    q.pj.grupo.visible = true;
    this.escena.add(q.pj.grupo);
    (this.motos ??= []).push({ v, t: 40 });
  }

  quitar(q) {
    this._aPie(q);
    if (q.puesto) { q.enV.quitarAtras(q.pj); q.puesto = 0; q.enV = null; }
    this.lista = this.lista.filter((o) => o !== q);
    this.escena.remove(q.pj.grupo);
    q.pj.armar(null);
    q.pj.tiro = null;
    this.pozo[q.ropa].push(q.pj);
  }

  /** Se van los que sean de `de` (un modo que terminó, o una esquina). */
  despejar(de) { for (const q of [...this.lista]) if (q.de === de) this.quitar(q); }

  /** Un sitio libre a `d` metros de (x, z) que nadie de la partida esté viendo, si se puede. */
  sitio(x, z, d, { colisiones }, js) {
    let queda = null;
    for (let k = 0; k < 14; k++) {
      const a = this.r() * 6.283, l = d * (0.75 + this.r() * 0.5), px = x + Math.sin(a) * l, pz = z + Math.cos(a) * l;
      if (px < -135 || px > 120 || pz < -140 || pz > 230 || colisiones.circulo(px, pz, 0.5)) continue;
      queda = { x: px, z: pz };
      if (js.every((j) => Math.hypot(j.pos.x - px, j.pos.z - pz) > 16 && !colisiones.hayVista(px, pz, j.pos.x, j.pos.z))) return queda;
    }
    return queda;
  }

  // ───────── Daño ─────────
  /** Le di a uno. Devuelve true si cayó. */
  herir(q, dano, dx, dz, mundo, quien = 0) {
    if (q.vida <= 0) return false;
    if (this.ajena) mundo.multi.golpear([2, q.id, 0, Math.round(dano)]);
    q.golpe = 0.25;
    q.vida -= dano;
    this._bravo(q, mundo.jugador);
    if (q.vida > 0) return false;
    this._cayo(q, dx, dz, mundo, quien || mundo.multi.num);
    return true;
  }

  recibirDano(r, [, id, , dano], mundo) {
    const q = this.lista.find((o) => o.id === id);
    if (!q || q.pana || q.vida <= 0 || Math.hypot(q.pos.x - r.pos.x, q.pos.z - r.pos.z) > 130) return;
    q.vida -= clamp(dano, 0, 130);
    this._bravo(q, r);
    if (q.vida <= 0) this._cayo(q, Math.sign(q.pos.x - r.pos.x) * 0.7, Math.sign(q.pos.z - r.pos.z) * 0.7, mundo, r.num);
  }

  _cayo(q, dx, dz, mundo, quien) {
    q.vida = 0;
    q.cae = q.pana ? 14 : 7;
    q.agachado = false;
    if (q.v) { q.vel.copy(q.v.vel).multiplyScalar(0.5); this._aPie(q); } else q.vel.set(dx * 2, 0, dz * 2);
    if (q.puesto) this._bajarPana(q);
    q.pj.armar(null);
    if (q.pana) { mundo.ui.aviso(`Tumbaron a ${q.nombre}`, 'alerta'); return; }
    this._suelta(q);
    if (!this.ajena) { if (q.esquina) q.esquina.hasta = this.t + DESCANSO; this.alCaer?.(q, quien); }
  }

  _suelta(q) {
    const c = this.cosas[this.iC];
    this.iC = (this.iC + 1) % this.cosas.length;
    c.t = 30;
    c.plata = 6 + Math.floor(Math.random() * 10) + q.tipo * 6;
    c.m.position.set(q.pos.x, q.pos.y + 0.14, q.pos.z);
    c.m.visible = true;
  }

  /** Se prendió: él y los de su grupo. */
  _bravo(q, con) {
    if (q.esquina) q.esquina.bravo = this.t + 25;
    if (con && !q.pana) for (const o of this.lista) if (!o.pana && (o === q || (o.de === q.de && Math.hypot(o.pos.x - q.pos.x, o.pos.z - q.pos.z) < 25))) { o.donde.x = con.pos.x; o.donde.z = con.pos.z; o.memoria = MEMORIA; o.blanco ??= con; }
  }

  /** Sonó un tiro cerca. */
  oir(x, z) { for (const e of this.esquinas) if (e.gente && Math.hypot(e.x - x, e.z - z) < 16) e.bravo = this.t + 20; }

  // ───────── Con quién es la cosa ─────────
  /** Los de la partida a los que `q` les puede tirar. */
  _contra(q, mundo) {
    const L = this.l ??= [], { jugador: J, multi, modos, carcel } = mundo, esq = q.esquina;
    L.length = 0;
    if (q.pana) { for (const o of this.lista) if (!o.pana && o.vida > 0 && (!o.esquina || o.esquina.bravo > this.t)) L.push(o); return L; }
    const bravo = esq ? esq.bravo > this.t : true;
    if (bravo && !J.adentro && J.vida > 0 && !carcel.activa && (esq || modos.voy) && !(this.gracia > this.t)) L.push(J);
    if (bravo) for (const r of multi.lista) if (r.visto && !r.adentro && !r.preso && r.activo && (esq || r.enModo)) L.push(r);
    if (bravo) for (const o of this.lista) if (o.pana && o.vida > 0 && !o.puesto) L.push(o);
    return L;
  }

  _pensar(q, mundo) {
    const { colisiones, jugador: J } = mundo, r = this.r;
    let mejor = null, dm = VISTA;
    for (const o of this._contra(q, mundo)) {
      const d = Math.hypot(o.pos.x - q.pos.x, o.pos.z - q.pos.z) * (o === q.blanco ? 0.75 : 1);
      if (d < dm && colisiones.hayVista(q.pos.x, q.pos.z, o.pos.x, o.pos.z, o.agachado && !o.vehiculo ? 0.75 : 1.3)) { dm = d; mejor = o; }
    }
    q.ve = !!mejor;
    if (mejor) { q.blanco = mejor; q.memoria = MEMORIA; q.donde.x = mejor.pos.x; q.donde.z = mejor.pos.z; }
    if (q.v || q.puesto) return;
    if (q.pana) { this._seguir(q, J); if (!q.ve) return; }
    if (q.memoria <= 0) { // en lo suyo
      q.blanco = null;
      q.agachado = false;
      if (Math.hypot(q.meta.x - q.pos.x, q.meta.z - q.pos.z) < 0.7 && r.si(0.12)) { const a = r() * 6.283, l = r() * q.radio; q.meta.x = q.centro.x + Math.sin(a) * l; q.meta.z = q.centro.z + Math.cos(a) * l; }
      return;
    }
    if (q.cubre > 0) return; // está cubierto
    if (!q.ve) { if (q.asoma <= 0) { q.agachado = false; q.meta.x = q.donde.x; q.meta.z = q.donde.z; } return; }
    const d = Math.hypot(q.donde.x - q.pos.x, q.donde.z - q.pos.z);
    if (q.asoma > 0) return;
    // Tiró su rato: ahora se cubre, sobre todo si está herido. El jefe aguanta más de pie
    if (r.si(q.vida < q.F.vida * 0.6 ? 0.75 : 0.45)) { const c = this._cobertura(q, mundo); if (c) { q.meta.x = c.x; q.meta.z = c.z; q.cubre = r.entre(1.6, 3) + Math.hypot(c.x - q.pos.x, c.z - q.pos.z) / 4.5; return; } }
    q.asoma = r.entre(1.4, 2.6);
    q.agachado = d > 14 && r.si(0.3);
    const ideal = q.F.alcance * 0.5, a = Math.atan2(q.pos.x - q.donde.x, q.pos.z - q.donde.z), va = clamp(ideal - d, -5, 4), l = r.si(0.5) ? 3 : -3;
    q.meta.x = q.pos.x + Math.sin(a) * va + Math.cos(a) * l;
    q.meta.z = q.pos.z + Math.cos(a) * va - Math.sin(a) * l;
  }

  /** Detrás de un carro o de una esquina que tape el tiro. */
  _cobertura(q, { colisiones }) {
    const B = q.donde, c = this.c ??= { x: 0, z: 0 };
    let dm = 13, hay = false;
    for (const v of this.vehiculos.lista) {
      if (v.esMoto || v.rapidez > 1 || Math.abs(v.pos.x - q.pos.x) + Math.abs(v.pos.z - q.pos.z) > 16) continue;
      const a = Math.atan2(v.pos.x - B.x, v.pos.z - B.z), l = v.esp.radio + 1, x = v.pos.x + Math.sin(a) * l, z = v.pos.z + Math.cos(a) * l, d = Math.hypot(x - q.pos.x, z - q.pos.z);
      if (d < dm && !colisiones.circulo(x, z, 0.34)) { dm = d; c.x = x; c.z = z; hay = true; }
    }
    if (hay) return c;
    for (let k = 0; k < 6; k++) {
      const a = this.r() * 6.283, l = 3 + this.r() * 6, x = q.pos.x + Math.sin(a) * l, z = q.pos.z + Math.cos(a) * l;
      if (!colisiones.circulo(x, z, 0.4) && !colisiones.hayVista(x, z, B.x, B.z, 0.9) && colisiones.hayVista(x, z, q.pos.x, q.pos.z, 0.6)) { c.x = x; c.z = z; return c; }
    }
    return null;
  }

  // ───────── Por cuadro ─────────
  actualizar(dt, mundo) {
    const { jugador: J } = mundo;
    this.t += dt;
    this.panico -= dt;
    this._cosas(dt, mundo);
    if (this.motos?.length) for (const m of [...this.motos]) if ((m.t -= dt) <= 0 || m.v.conductor) { this.motos = this.motos.filter((o) => o !== m); if (!m.v.conductor && Math.hypot(m.v.pos.x - J.pos.x, m.v.pos.z - J.pos.z) > 25) this.vehiculos.quitar(m.v); else if (!m.v.conductor) this.motos.push(Object.assign(m, { t: 10 })); }
    if (this.multi?.dentro && this.multi.lista.length) for (const q of this.panas) { mundo.ui.aviso(`${q.nombre} te deja con tu gente`); this.quitar(q); }
    if (!this.ajena && (this.reloj -= dt) <= 0) { this.reloj = 0.5; this._poblar(mundo); this._provocar(mundo); }
    for (const q of [...this.lista]) {
      if (q.vida <= 0) { this._tirado(q, dt, mundo); continue; }
      if (this.ajena && !q.pana) { this._reflejo(q, dt, mundo); this._arrollado(q, mundo); continue; }
      q.memoria -= dt; q.gatillo -= dt; q.cubre -= dt; q.asoma -= dt; q.golpe -= dt;
      if ((q.piensa -= dt) <= 0) { q.piensa = 0.28 + (q.turno % 4) * 0.03; this._pensar(q, mundo); }
      if (q.v) this._rodar(q, dt, mundo); else if (q.puesto) this._sentado(q, mundo); else { this._andar(q, dt, mundo); this._arrollado(q, mundo); }
      this._tirar(q, mundo);
    }
  }

  _tirado(q, dt, mundo) {
    q.cae -= dt;
    q.vel.multiplyScalar(Math.max(0, 1 - 3 * dt));
    q.pos.addScaledVector(q.vel, dt);
    const h = mundo.colisiones.circulo(q.pos.x, q.pos.z, 0.3);
    if (h) { q.pos.x += h.nx * h.pen; q.pos.z += h.nz * h.pen; }
    q.pos.y = alturaSuelo(q.pos.x, q.pos.z);
    this._poner(q, dt, mundo);
    if (q.cae <= 0 && (!this.ajena || q.pana || q.cae < -4)) { if (q.pana) mundo.ui.aviso(`${q.nombre} se fue al ambulatorio`); this.quitar(q); }
  }

  _arrollado(q, mundo) {
    const J = mundo.jugador, v = J.maneja ? J.vehiculo : null;
    if (!v || q.pana || v.rapidez < 5 || v.distancia(q.pos.x, q.pos.z) > 0.3) return;
    mundo.audio.choque(q.pos, 5);
    this.herir(q, 130, v.vel.x * 0.4, v.vel.z * 0.4, mundo);
  }

  _andar(q, dt, mundo) {
    const p = q.pos, dx = q.meta.x - p.x, dz = q.meta.z - p.z, d = Math.hypot(dx, dz) || 0.01, pelea = q.memoria > 0 || q.pana;
    const v = d < 0.35 ? 0 : Math.min(d * 3, q.pana ? (d > 8 ? 7 : 4.6) : q.cubre > 0 ? 4.8 : pelea ? (q.ve ? 2.4 : 3.8) : 1.3) * (q.agachado ? 0.5 : 1);
    if (q.cubre > 0) q.agachado = d < 0.8;
    const f = 1 - Math.exp(-9 * dt);
    q.vel.x += ((dx / d) * v - q.vel.x) * f;
    q.vel.z += ((dz / d) * v - q.vel.z) * f;
    const x0 = p.x, z0 = p.z;
    p.addScaledVector(q.vel, dt);
    for (const c of this.vehiculos.lista) {
      if (Math.abs(c.pos.x - p.x) + Math.abs(c.pos.z - p.z) > 6) continue;
      const s = Math.sin(c.rumbo), k = Math.cos(c.rumbo);
      for (const o of c.circulos) { const a = p.x - c.pos.x - s * o, b = p.z - c.pos.z - k * o, r = Math.hypot(a, b) || 0.01, pen = c.esp.radio * 0.95 + 0.32 - r; if (pen > 0) { p.x += (a / r) * pen - (b / r) * pen * 0.8; p.z += (b / r) * pen + (a / r) * pen * 0.8; } }
    }
    const h = mundo.colisiones.circulo(p.x, p.z, 0.32);
    if (h) { p.x += h.nx * h.pen; p.z += h.nz * h.pen; }
    p.y = alturaSuelo(p.x, p.z);
    q.rapidez = Math.hypot(p.x - x0, p.z - z0) / Math.max(dt, 0.001);
    // Atascado contra una pared: prueba por otro lado
    q.lento = v > 1 && q.rapidez < v * 0.3 ? q.lento + dt : 0;
    if (q.lento > 0.7) { q.lento = 0; q.cubre = 0; const a = Math.atan2(dx, dz) + (this.r.si(0.5) ? 1.4 : -1.4); q.meta.x = p.x + Math.sin(a) * 5; q.meta.z = p.z + Math.cos(a) * 5; q.asoma = 1.2; }
    const mira = q.ve && !(q.cubre > 0 && d > 0.8) ? Math.atan2(q.blanco.pos.x - p.x, q.blanco.pos.z - p.z) : v > 0.2 ? Math.atan2(dx, dz) : q.rumbo;
    q.rumbo = dampAngulo(q.rumbo, mira, q.ve ? 12 : 7, dt);
    this._poner(q, dt, mundo);
  }

  /** Dibuja el cuerpo donde va; lo que nadie ve no se anima. */
  _poner(q, dt, mundo) {
    const J = mundo.jugador.pos, g = q.pj.grupo, lejos = Math.abs(q.pos.x - J.x) + Math.abs(q.pos.z - J.z);
    g.visible = lejos < 130 && !detras(q.pos.x, q.pos.z, 9);
    if (!g.visible) return;
    q.debe = (q.debe ?? 0) + dt;
    if (lejos > 45 && (q.n = (q.n ?? 0) + 1) % 2) return;
    dt = q.debe;
    q.debe = 0;
    g.position.copy(q.pos);
    g.rotation.set(0, q.rumbo, 0);
    if (q.vida <= 0) { q.pj.caido(dt); return; }
    const alerta = q.memoria > 0 || q.pana;
    q.pj.armar(alerta ? ARSENAL[q.F.arma].malla : null);
    if (q.golpe > 0) q.pj.torso.rotation.z = Math.sin(q.golpe * 40) * 0.16; // acusa el golpe
    if (q.agachado) q.pj.agacharse(dt, q.rapidez, alerta); else if (q.ve) q.pj.apuntar(dt, q.rapidez); else q.pj.caminar(dt, q.rapidez);
  }

  /** ¿Le toca apretar el gatillo? */
  _tirar(q, mundo) {
    const { F, blanco: B } = q;
    if (!q.ve || !B || q.gatillo > 0 || (B.vida !== undefined && B.vida <= 0) || (q.agachado && q.cubre > 0)) return;
    const d = Math.hypot(B.pos.x - q.pos.x, B.pos.z - q.pos.z);
    if (d > F.alcance) return;
    if (q.rafaga <= 0) q.rafaga = F.balas;
    q.rafaga--;
    q.gatillo = q.rafaga > 0 ? ARSENAL[F.arma].cadencia * 1.15 : F.cada * (0.75 + Math.random() * 0.6);
    const { audio, multi, npcs, jugador: J } = mundo, o = this._o, yaw = Math.atan2(B.pos.x - q.pos.x, B.pos.z - q.pos.z);
    if (q.puesto) q.enV.boca(q.puesto, yaw, o); else if (q.v) q.v.boca(0, yaw, o); else { o.x = q.pos.x + Math.sin(yaw) * 0.75; o.y = q.pos.y + (q.agachado ? 1 : 1.4); o.z = q.pos.z + Math.cos(yaw) * 0.75; }
    const mio = B === J, R = balaContra(o.x, o.y, o.z, B, F, mundo), remoto = !mio && B.num ? B : null, efecto = F.balas > 1 ? 0.5 : 1;
    audio.disparo(q.pos, F.arma);
    if (!q.pana) multi.tiro(ORDEN.indexOf(F.arma), o.x, o.y, o.z, R.bx, R.by, R.bz, R.pega && remoto ? F.dano : 0, remoto, 2);
    if (this.panico <= 0) { this.panico = 1.6; npcs.asustar(q.pos.x, q.pos.z, 26, 'tiros'); }
    if (mio) { if (R.pega) meDieron(F.dano, R.bx, R.by, R.bz, mundo); else if (Math.random() < 0.4 * efecto) audio.silbido(J.pos); return; }
    if (R.pega && !remoto) { mundo.efectos.herida(R.bx, R.by, R.bz); this.herir(B, F.dano, Math.sin(yaw), Math.cos(yaw), mundo); }
  }

  /** En moto: persigue por la calle, se pone al lado y dispara. */
  _rodar(q, dt, mundo) {
    const { v } = q, c = v.ctrl, B = q.blanco, col = mundo.colisiones, m = B ? B.pos : q.centro;
    const d = Math.hypot(m.x - v.pos.x, m.z - v.pos.z), rapB = B?.rapidez ?? 0;
    let giro;
    c.mano = false;
    if (q.ve && B) {
      q.nodo = null;
      const vb = (B.vehiculo ?? B).vel, lado = q.turno % 2 ? 1 : -1, s = Math.sin(v.rumbo), k = Math.cos(v.rumbo);
      giro = conducirHacia(v, m.x + vb.x * 0.5 + k * lado * 3, m.z + vb.z * 0.5 - s * lado * 3, d < 11 ? Math.max(0, rapB - 1) : Math.min(25, rapB + 8));
      if (d < 9 && rapB < 2) { c.gas = v.rapidez > 1 ? -1 : 0; c.mano = true; }
    } else {
      if (!q.nodo) { q.nodo = esquinaCerca(v.pos, col); q.previo = null; }
      if (Math.hypot(q.nodo.x - v.pos.x, q.nodo.z - v.pos.z) < 7) { const n = mejorEsquina(q.nodo, m, q.previo); q.previo = q.nodo; q.nodo = n; }
      giro = conducirHacia(v, q.nodo.x, q.nodo.z, Math.hypot(q.nodo.x - v.pos.x, q.nodo.z - v.pos.z) < 15 ? 9 : 19);
    }
    q.reversa -= dt;
    q.atasco = c.gas > 0 && v.rapidez < 1 ? q.atasco + dt : Math.max(0, q.atasco - dt);
    if (q.atasco > 0.9) { q.reversa = 1; q.atasco = 0; q.nodo = null; }
    if (q.reversa > 0) { c.gas = -1; c.giro = -Math.sign(giro || 1); }
    q.pos.copy(v.pos);
    q.vel.copy(v.vel);
    q.rapidez = v.rapidez;
    q.rumbo = v.rumbo;
    q.pj.armar(ARSENAL[q.F.arma].malla);
    q.pj.tiro = q.ve && B ? angulo(Math.atan2(m.x - v.pos.x, m.z - v.pos.z) - v.rumbo) : null;
    if (v.vida <= 0 || (v.golpe > 11 && q.vida > 0)) { q.vida -= v.golpe > 11 ? 40 : 0; q.vel.copy(v.vel); this._aPie(q); if (q.vida <= 0) this._cayo(q, 0, 0, mundo, mundo.multi.num); } // se cayó de la moto
  }

  // ───────── Esquinas ─────────
  _poblar(mundo) {
    const { jugador: J, multi, modos } = mundo;
    for (const e of this.esquinas) {
      let cerca = Math.hypot(J.pos.x - e.x, J.pos.z - e.z);
      for (const r of multi.lista) if (r.visto) cerca = Math.min(cerca, Math.hypot(r.pos.x - e.x, r.pos.z - e.z));
      e.gente = 0;
      for (const q of this.lista) if (q.esquina === e && q.vida > 0) e.gente++;
      if (e.gente && cerca > 115) { for (const q of [...this.lista]) if (q.esquina === e) this.quitar(q); e.gente = 0; }
      if (e.gente || e.hasta > this.t || cerca > 80 || cerca < 32 || modos.actual || this.enemigos + 2 > this.tope) continue;
      const n = this.tope > 5 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const p = this.sitio(e.x, e.z, 2.5, mundo, []);
        const q = p && this.poner({ ...p, banda: e.b, tipo: i ? TIPO.raso : TIPO.rafaga, radio: 4, de: `esquina ${e.x}` });
        if (q) { q.esquina = e; q.centro.x = e.x; q.centro.z = e.z; }
      }
      e.bravo = 0;
    }
  }

  /** Apuntarles de cerca es buscarles pelea; pasar por ahí, no. */
  _provocar({ jugador: J, armas, voces }) {
    for (const e of this.esquinas) {
      if (!e.gente) continue;
      const dx = e.x - J.pos.x, dz = e.z - J.pos.z, d = Math.hypot(dx, dz);
      if (d < 13 && e.aviso < this.t && e.bravo < this.t) { e.aviso = this.t + 60; voces.vecino(armas.enMano ? 'bandaArma' : 'banda', e, BANDAS[e.b].n); }
      this.apunta = d < 15 && armas.enMano && J.apuntando && (dx * Math.sin(J.rumbo) + dz * Math.cos(J.rumbo)) / d > 0.85 ? this.apunta + 0.5 : Math.max(0, this.apunta - 0.1);
      if (this.apunta >= 1.5) { this.apunta = 0; e.bravo = this.t + 20; }
    }
  }

  // ───────── Los panas ─────────
  impidePana({ multi, bolsillo: b, jugador: J, carcel }) {
    if (multi.lista.length) return 'Con gente en la sala, tu combo son ellos';
    if (this.panas.length >= this.topePanas) return 'Ya andas acompañado';
    if (J.adentro || J.poli || carcel.activa) return 'Ahorita no';
    return b.plata < PRECIO_PANA ? `Cuesta $${PRECIO_PANA}` : '';
  }

  llamarPana(mundo) {
    const no = this.impidePana(mundo), { jugador: J, bolsillo, ui, audio, voces } = mundo;
    if (no) { ui.aviso(no); return false; }
    bolsillo.pagar(PRECIO_PANA);
    const p = this.sitio(J.pos.x, J.pos.z, 9, mundo, []) ?? J.pos, q = this.poner({ x: p.x, z: p.z, tipo: TIPO.pana, de: 'pana' });
    q.nombre = NOMBRES[(this.nPana = (this.nPana ?? -1) + 1) % NOMBRES.length];
    audio.caja();
    ui.aviso(`${q.nombre} anda contigo: te cubre y se monta donde haya puesto`, 'bien');
    voces.vecino('pana', q.pos, q.nombre);
    return true;
  }

  _seguir(q, J) {
    const d = Math.hypot(J.pos.x - q.pos.x, J.pos.z - q.pos.z), v = J.maneja ? J.vehiculo : null, i = v && d < 7 ? v.puestoLibre() : 0;
    if (i) { v.sentarAtras(i, q.pj); q.puesto = i; q.enV = v; q.agachado = false; q.pj.armar(ARSENAL[q.F.arma].malla); return; }
    if (d > 60 && !J.adentro) { const s = J.rumbo + 2.6; q.pos.x = J.pos.x + Math.sin(s) * 18; q.pos.z = J.pos.z + Math.cos(s) * 18; } // te alcanza por su cuenta
    if (q.ve && d < 14) return;
    const a = J.rumbo + (q.turno % 2 ? 2.5 : -2.5);
    if (d > 3.4) { q.cubre = 0; q.meta.x = J.pos.x + Math.sin(a) * 2.2; q.meta.z = J.pos.z + Math.cos(a) * 2.2; q.agachado = false; }
  }

  _bajarPana(q) {
    const v = q.enV, l = v.esp.radio + 0.8;
    v.quitarAtras(q.pj);
    q.puesto = 0;
    q.enV = null;
    q.pos.set(v.pos.x - Math.cos(v.rumbo) * l, 0, v.pos.z + Math.sin(v.rumbo) * l);
    q.pos.y = alturaSuelo(q.pos.x, q.pos.z);
    this.escena.add(q.pj.grupo);
  }

  _sentado(q, { jugador: J }) {
    const v = q.enV;
    if (J.vehiculo !== v || !v.atras.includes(q.pj)) { if (v) this._bajarPana(q); return; }
    q.pos.copy(v.pos);
    q.rapidez = v.rapidez;
    q.pj.tiro = q.ve && q.blanco ? angulo(Math.atan2(q.blanco.pos.x - v.pos.x, q.blanco.pos.z - v.pos.z) - v.rumbo) : null;
  }

  // ───────── Lo que dejan en el piso ─────────
  _cosas(dt, { jugador: J, progreso, armas, ui, audio }) {
    for (const c of this.cosas) {
      if (c.t <= 0) continue;
      c.t -= dt;
      c.m.rotation.y += dt * 2;
      const cerca = !J.adentro && !J.poli && (J.pos.x - c.m.position.x) ** 2 + (J.pos.z - c.m.position.z) ** 2 < 2.2;
      if (cerca) { c.t = 0; progreso.ganar(c.plata, 0, true); const b = armas.municion(0.35); ui.aviso(`+$${c.plata}${b ? ` y balas para ${armas.esp.la}` : ''}`, 'bien'); audio.caja(); }
      if (c.t <= 0) c.m.visible = false;
    }
  }

  /** Los puntos rojos del mapa: los que ya están peleando, o los de un modo si están cerca. */
  marcas(L, { jugador: J }) {
    for (const q of this.lista) {
      if (q.vida <= 0) continue;
      if (q.pana) { if (!q.puesto) L.push(this._marca(q, '#6fe0b4', 6)); continue; }
      if (q.memoria > 0 || q.de === 'modo') { if (q.tipo === TIPO.jefe || Math.hypot(q.pos.x - J.pos.x, q.pos.z - J.pos.z) < 60) L.push(this._marca(q, '#ff5a3c', q.tipo === TIPO.jefe ? 10 : 6)); }
    }
  }
  _marca(q, color, r) { const m = q.marca ??= { x: 0, z: 0, color, r, borde: false }; m.x = q.pos.x; m.z = q.pos.z; return m; }

  // ───────── Compartidos con la sala ─────────
  empacar(e, i) {
    const i0 = i++;
    let n = 0;
    for (const q of this.lista) {
      if (q.pana || (q.vida <= 0 && q.cae < 1)) continue;
      n++;
      e[i++] = q.id; e[i++] = q.tipo + q.banda * 8 + (q.v ? 16 : 0) + (q.de === 'modo' ? 32 : 0); e[i++] = q.pos.x; e[i++] = q.pos.z; e[i++] = q.rumbo; e[i++] = Math.max(0, q.vida);
      e[i++] = (q.agachado ? 1 : 0) | (q.ve ? 2 : 0) | (q.memoria > 0 ? 4 : 0);
    }
    e[i0] = n;
    return i;
  }

  leer(e, i, mundo) {
    const n = e[i++] | 0, van = this.van ??= new Set();
    if (n < 0 || n > 20 || i + n * POR_RIVAL > e.length) return -1;
    van.clear();
    for (let k = 0; k < n; k++) {
      const id = e[i++], c = e[i++] | 0, x = clamp(e[i++], -300, 300), z = clamp(e[i++], -300, 300), rumbo = e[i++] % (Math.PI * 2), vida = clamp(e[i++], 0, 400), f = e[i++] | 0;
      let q = this.lista.find((o) => o.id === id);
      van.add(id);
      if (!q) { if (vida <= 0 || !TIPOS[c & 7] || (c & 7) === TIPO.pana) continue; q = this.poner({ x, z, id, tipo: c & 7, banda: (c >> 3) & 1, de: c & 32 ? 'modo' : 'esquina', moto: !!(c & 16) }); if (!q) continue; }
      const m = q.espejo ??= { x, z, vx: 0, vz: 0, t: 0.12 };
      m.vx = clamp((x - m.x0) / m.t || 0, -30, 30); m.vz = clamp((z - m.z0) / m.t || 0, -30, 30);
      Object.assign(m, { x, z, x0: x, z0: z, rumbo, t: 0 });
      if (q.v && !(c & 16)) this._aPie(q);
      q.agachado = !!(f & 1); q.ve = !!(f & 2); q.memoria = f & 4 ? 2 : 0;
      if (vida <= 0 && q.vida > 0) this._cayo(q, 0, 0, mundo, 0); else if (q.vida > 0) q.vida = Math.min(vida, q.vida + 40);
    }
    for (const q of [...this.lista]) if (!q.pana && !van.has(q.id) && q.vida > 0) this.quitar(q);
    return i;
  }

  _reflejo(q, dt, mundo) {
    const m = q.espejo, p = q.pos;
    if (!m) return;
    if ((m.t += dt) < 0.4) { m.x += m.vx * dt; m.z += m.vz * dt; }
    const k = 1 - Math.exp(-9 * dt), x0 = p.x, z0 = p.z;
    if (Math.abs(m.x - p.x) + Math.abs(m.z - p.z) > 12) { p.x = m.x; p.z = m.z; }
    p.x += (m.x - p.x) * k;
    p.z += (m.z - p.z) * k;
    p.y = alturaSuelo(p.x, p.z);
    q.golpe -= dt;
    q.rumbo = dampAngulo(q.rumbo, m.rumbo, 9, dt);
    q.rapidez = Math.min(30, Math.hypot(p.x - x0, p.z - z0) / Math.max(dt, 0.001));
    if (!q.v) { this._poner(q, dt, mundo); return; }
    const { v } = q;
    v.pos.x = p.x; v.pos.z = p.z;
    v.rumbo = q.rumbo;
    v.vel.set(m.vx, 0, m.vz);
    v.ctrl.gas = q.rapidez > 1.5 ? 0.6 : 0;
    q.pj.armar(ARSENAL[q.F.arma].malla);
  }

  /** Al tomar el mando: siguen desde donde iban. */
  heredar() { for (const q of this.lista) if (q.espejo) { q.espejo = null; q.meta.x = q.pos.x; q.meta.z = q.pos.z; q.centro.x = q.pos.x; q.centro.z = q.pos.z; if (q.de === 'esquina') { let dm = 40; for (const e of this.esquinas) { const d = Math.hypot(e.x - q.pos.x, e.z - q.pos.z); if (d < dm) { dm = d; q.esquina = e; } } } } }
}
