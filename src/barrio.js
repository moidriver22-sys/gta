import * as THREE from 'three';
import { Malla, MAT, crearAzar, letrero, dampAngulo, clamp } from './utils.js';
import { alturaSuelo, LUGARES } from './map.js';
import { vecino, peque, ponerTrago } from './characters.js';
import { silla } from './obra.js';
import { entreHoras } from './rutina.js';

/** Esquinas de las calles principales: por ahí van los autobuses y el camión del aseo. */
const PRINCIPALES = 'abcdfghiklno';
// [x, z, rumbo del autobús] junto a la acera, por la derecha de cada sentido
const PARADAS = [[-77.4, 38, 0], [-62.6, -40, Math.PI], [-36, 25.4, Math.PI / 2], [22, -66.6, Math.PI / 2], [-30, -112.6, Math.PI / 2], [-96, -77.4, -Math.PI / 2], [-90, 66.6, -Math.PI / 2]];
const BASURA = [[-62.9, -22], [-62.9, 34], [-77.1, -8], [-77.1, 56], [-42, 25.1], [8, 25.1], [-28, 14.9], [36, 25.1], [30, -66.9], [-30, -77.1], [-100, -66.9], [30, -112.9], [-60, -112.9], [-117, -20], [-117, 50], [-30, 66.9], [-90, 77.1]];
/** Vecinos sentados afuera con su cornetica. rumbo: hacia dónde miran. */
const TERTULIAS = [
  { x: -17.2, z: 6.4, rumbo: Math.PI / 2, ritmos: ['salsa', 'tropical'] },
  { x: 22.2, z: 26.5, rumbo: Math.PI, ritmos: ['vallenato'] },
  { x: -61.7, z: 55, rumbo: -Math.PI / 2, ritmos: ['tropical', 'salsa'] },
  { x: 29, z: -40.6, rumbo: 0, ritmos: ['regueton'] },
];

/** La rutina de Santa Cruz: aseo, autobuses, ciclistas, tertulias y niños jugando. */
export class Barrio {
  constructor(escena, mundo) {
    this.escena = escena;
    this.r = crearAzar(606);
    this.t = 0;
    this._servicios(mundo);
    this._paradas(mundo);
    this._bolsas();
    this._tertulias(mundo);
    this._ninos();
    mundo.npcs.oyentes.push((x, z, radio) => { for (const n of this.ninos) if (Math.hypot(n.x - x, n.z - z) < radio + 25) this.miedo = 22; });
  }

  // ───────── Autobuses, aseo y ciclistas ─────────
  _servicios({ trafico, jugador }) {
    this.cupos = [['bus', 2, PRINCIPALES, 2], ['aseo', 1, PRINCIPALES, 1], ['bici', 2, null, 2]]; // modelo, cuántos ahora, por dónde, cuántos como mucho
    for (const [m, n, red] of this.cupos) for (let i = 0; i < n; i++) trafico.agregar(m, jugador.pos, 25, red);
    this.repone = 0;
  }

  /** Cuántos autobuses y ciclistas salen (el aseo siempre pasa). */
  limitar(n, { trafico, jugador }) {
    for (const c of this.cupos) {
      if (c[0] === 'aseo') continue;
      c[1] = c[3] = n;
      const faltan = trafico.recortar(n, jugador.pos, (t) => t.v.modelo === c[0]);
      for (let i = 0; i < faltan; i++) trafico.agregar(c[0], jugador.pos, 45, c[2]);
    }
  }

  /** El aseo pasa de mañana y al caer la noche; los autobuses descansan de madrugada. */
  horario(h, bus) {
    const van = { bus: bus > 0.05, aseo: entreHoras(h, 5.5, 11) || entreHoras(h, 18, 23), bici: entreHoras(h, 5.5, 22) };
    for (const c of this.cupos) c[1] = van[c[0]] ? c[3] : 0;
    this.cupoNinos = h < 12.5 ? 2 : h < 14 ? 3 : 5; // de mañana casi todos están en la escuela
  }

  _reponer(dt, { trafico, jugador }) { // si te llevas uno, al rato sale otro
    if ((this.repone += dt) < 15) return;
    this.repone = 0;
    for (const [m, n] of this.cupos) if (m !== 'aseo' || !this.pila) trafico.recortar(n, jugador.pos, (t) => t.v.modelo === m, 80);
    for (const [m, n, red] of this.cupos) if (trafico.lista.filter((t) => t.v.modelo === m).length < n) trafico.agregar(m, jugador.pos, 80, red);
  }

  _paradas({ npcs }) {
    const m = new Malla();
    this.paradas = PARADAS.map(([x, z, rumbo]) => {
      const s = Math.sin(rumbo), k = Math.cos(rumbo), y = alturaSuelo(x, z), fx = -k, fz = s; // hacia la acera
      const px = x + s * 1.6, pz = z + k * 1.6;
      m.cil(0.035, 0.04, 2.5, px, y + 1.25, pz, 0x8d8f8e, 8);
      const l = letrero('PARADA', 0.62, 0.34, { fondo: '#1f5fae', tinta: '#ffffff', borde: '#ffffff' });
      l.material.side = THREE.DoubleSide;
      l.position.set(px, y + 2.35, pz);
      l.rotation.y = rumbo + Math.PI;
      this.escena.add(l);
      const cola = [0, 1].map((i) => {
        const casa = { x: x - s * i * 0.9 + fx * 0.25, z: z - k * i * 0.9 + fz * 0.25 }, n = npcs.agregar(casa.x, casa.z, 'guion', rumbo + Math.PI / 2);
        n.guion = (dt) => this._pasajero(n, dt);
        return Object.assign(n, { casa: { ...casa, giro: n.rumbo }, rol: 'bus', sube: null, vuelve: 0 });
      });
      return { x, z, rumbo, s, k, cola };
    });
    this.escena.add(m.malla(MAT.color));
  }

  _pasajero(n, dt) {
    n.anda = 0;
    if (n.vuelve > 0) { // ya se fue en el autobús; al rato llega otro
      n.vuelve -= dt;
      n.pj.grupo.position.y = -50;
      n.pos.y = -50;
      if (n.vuelve <= 0) Object.assign(n.pos, n.casa);
      return;
    }
    const meta = n.sube ?? n.casa, dx = meta.x - n.pos.x, dz = meta.z - n.pos.z, d = Math.hypot(dx, dz);
    if (d > 0.12) {
      n.anda = Math.min(1.7, d * 4);
      n.pos.x += (dx / d) * n.anda * dt;
      n.pos.z += (dz / d) * n.anda * dt;
      n.rumbo = dampAngulo(n.rumbo, Math.atan2(dx, dz), 8, dt);
    } else if (n.sube) { n.sube = null; n.vuelve = 28 + Math.random() * 20; }
  }

  _autobuses(mundo) {
    for (const t of mundo.trafico.lista) {
      if (t.v.modelo !== 'bus') continue;
      const p = t.v.pos;
      for (const q of this.paradas) {
        const dx = q.x - p.x, dz = q.z - p.z, a = dx * q.s + dz * q.k, l = Math.abs(dx * q.k - dz * q.s);
        if (t.parada === q || l > 7.5 || a < 1 || a > 4.5 || Math.cos(t.v.rumbo - q.rumbo) < 0.9) continue;
        t.parada = q;
        t.pausa = 5;
        mundo.audio.aire(p);
        q.cola.forEach((n, i) => { if (n.modo === 'guion' && !(n.vuelve > 0)) setTimeout(() => { n.sube = { x: p.x + q.s * 3 - q.k * 1.35, z: p.z + q.k * 3 + q.s * 1.35 }; }, 700 + i * 800); });
      }
    }
  }

  // ───────── Aseo ─────────
  _bolsas() {
    const r = this.r;
    this.pilas = BASURA.map(([x, z]) => {
      const m = new Malla(), y = alturaSuelo(x, z);
      for (let i = 0; i < 4; i++) {
        const a = r.entre(-0.45, 0.45), b = r.entre(-0.4, 0.4), t = r.entre(0.24, 0.34), c = r.de([0x1c1d20, 0x24262b, 0xe4e1d8, 0x2b2d33]);
        m.geo(new THREE.SphereGeometry(t, 9, 7), c, a, t * 0.72, b, r() * 0.4, r() * 3, 0, 1, 0.85, 0.95).cil(0.02, 0.07, 0.12, a, t * 1.5, b, c, 6);
      }
      m.caja(0.42, 0.3, 0.36, 0.5, 0.15, 0.3, 0xb08a5a, { ry: 0.4 });
      const g = m.malla(MAT.color, true, 0.9);
      g.position.set(x, y, z);
      this.escena.add(g);
      return { x, z, g, falta: 0 };
    });
    const b = new Malla();
    b.geo(new THREE.SphereGeometry(0.26, 9, 7), 0x1c1d20, 0, -0.2, 0, 0, 0, 0, 1, 1.1, 1).cil(0.02, 0.06, 0.12, 0, 0.1, 0, 0x1c1d20, 6);
    this.obreros = [-1, 1].map((s) => {
      const pj = vecino(r, { camisa: 0xe8752e, pantalon: 0x2f3b52, gorra: 0xe8752e, franja: 0xe9f06a, falda: false, shorts: false, lentes: false, zapatos: 0x2a2c30 }), bolsa = b.malla(MAT.color, true, 0.9);
      bolsa.position.set(0, -0.4, 0.05);
      bolsa.visible = false;
      pj.antebrazos[1].add(bolsa);
      return { pj, bolsa, s, modo: 'fuera' };
    });
  }

  _aseo(dt, mundo) {
    const t = mundo.trafico.lista.find((o) => o.v.modelo === 'aseo');
    for (const p of this.pilas) if (p.falta > 0 && (p.falta -= dt) <= 0) p.g.visible = true;
    if (!t) { // el camión no está o se lo llevaron: los obreros se bajan
      for (const o of this.obreros) if (o.modo !== 'fuera') { o.pj.grupo.removeFromParent(); o.modo = 'fuera'; }
      this.pila = null;
      return;
    }
    const v = t.v, s = Math.sin(v.rumbo), k = Math.cos(v.rumbo);
    if (!this.pila) {
      this.pila = this.pilas.find((p) => {
        const dx = p.x - v.pos.x, dz = p.z - v.pos.z, a = dx * s + dz * k;
        return !p.falta && p.g.visible && a < -1 && a > -5 && Math.abs(dx * k - dz * s) < 6.5; // solo las del lado del camión
      }) ?? null;
      if (this.pila) { t.pausa = 60; this.obreros.forEach((o) => { o.modo = 'va'; }); mundo.audio.aire(v.pos); }
    }
    for (const o of this.obreros) {
      const g = o.pj.grupo, atras = { x: v.pos.x - s * 4.1 + k * o.s * 0.7, z: v.pos.z - k * 4.1 - s * o.s * 0.7 };
      if (o.modo === 'fuera') { v.gMod.add(g); g.position.set(o.s * 0.72, 0.54, -3.72); g.rotation.set(0, 0, 0); g.visible = true; o.modo = 'subido'; }
      if (o.modo === 'subido') { o.pj.cuerpo.position.y = 0; o.pj._ir(dt, [0.05, -1.55, -1.55, -0.5, -0.5, 0, 0, 0.08, 0.08, 0.12, 0.05, 0]); continue; }
      if (g.parent !== this.escena) { this.escena.add(g); g.position.set(atras.x, 0, atras.z); g.rotation.set(0, v.rumbo + Math.PI, 0); }
      const vuelve = o.modo === 'vuelve', meta = vuelve ? atras : { x: this.pila.x + o.s * 0.35, z: this.pila.z }, dx = meta.x - g.position.x, dz = meta.z - g.position.z, d = Math.hypot(dx, dz);
      if (d > (vuelve ? 0.35 : 0.75)) {
        g.position.x += (dx / d) * 2.1 * dt;
        g.position.z += (dz / d) * 2.1 * dt;
        g.rotation.y = dampAngulo(g.rotation.y, Math.atan2(dx, dz), 9, dt);
        o.pj.caminar(dt, 2.1);
      } else if (!vuelve) { o.modo = 'vuelve'; o.bolsa.visible = true; if (this.obreros.every((q) => q.modo === 'vuelve')) { this.pila.g.visible = false; this.pila.falta = 150; } }
      else { o.bolsa.visible = false; mundo.audio.golpe(v.pos, 0.6); o.modo = 'fuera'; }
      g.position.y = alturaSuelo(g.position.x, g.position.z);
    }
    if (this.pila && this.obreros.every((o) => o.modo === 'subido' || o.modo === 'fuera')) { this.pila = null; t.pausa = 0.6; }
  }

  // ───────── Vecinos con su cornetica ─────────
  _tertulias({ npcs, audio }) {
    const m = new Malla(), r = this.r;
    this.led = new THREE.MeshBasicMaterial({ color: 0xff2fa0 });
    this.corneticas = audio.puestos = TERTULIAS.map(({ x, z, ritmos }) => ({ x, z, ritmos, animo: 1 }));
    for (const T of TERTULIAS) {
      const s = Math.sin(T.rumbo), k = Math.cos(T.rumbo), P = (a, b) => [T.x + a * k + b * s, T.z - a * s + b * k], y = alturaSuelo(T.x, T.z);
      const [mx, mz] = P(0, 0.35), aros = new Malla();
      m.cil(0.32, 0.32, 0.03, mx, y + 0.5, mz, 0xf2f1ec, 18).cil(0.03, 0.03, 0.5, mx, y + 0.25, mz, 0xd8d6cf, 8).cil(0.2, 0.2, 0.02, mx, y + 0.01, mz, 0xd8d6cf, 14);
      for (const [a, b] of [[0.12, 0.05], [-0.1, 0.12], [0.02, -0.15]]) m.cil(0.026, 0.026, 0.13, mx + a, y + 0.58, mz + b, 0x6b3d17, 9).cil(0.01, 0.024, 0.05, mx + a, y + 0.665, mz + b, 0x6b3d17, 9).cil(0.027, 0.027, 0.045, mx + a, y + 0.58, mz + b, 0xf4f1e8, 9);
      // Cornetica portátil: cilindro con tapas de colores y asa
      const [cx, cz] = P(1.55, 0.25);
      m.caja(0.4, 0.62, 0.34, cx, y + 0.31, cz, 0x17181b, { ry: T.rumbo }).tubo([cx - k * 0.14, y + 0.62, cz + s * 0.14], [cx - k * 0.14, y + 0.74, cz + s * 0.14], 0.012, 0.012, 0x2a2c30).tubo([cx + k * 0.14, y + 0.62, cz - s * 0.14], [cx + k * 0.14, y + 0.74, cz - s * 0.14], 0.012, 0.012, 0x2a2c30).tubo([cx - k * 0.14, y + 0.74, cz + s * 0.14], [cx + k * 0.14, y + 0.74, cz - s * 0.14], 0.014, 0.014, 0x2a2c30);
      for (const h of [0.17, 0.44]) {
        m.geo(new THREE.CylinderGeometry(0.12, 0.09, 0.03, 16), 0x3a3d43, cx + s * 0.175, y + h, cz + k * 0.175, Math.PI / 2, 0, -T.rumbo);
        aros.geo(new THREE.TorusGeometry(0.13, 0.012, 5, 20), 0xffffff, cx + s * 0.185, y + h, cz + k * 0.185, 0, T.rumbo);
      }
      this.escena.add(new THREE.Mesh(aros.construir(), this.led)); // los dos aros de luz, juntos
      for (const [i, a, b, g] of [[0, -1.0, 0.1, 0.45], [1, -0.05, -0.55, 0], [2, 0.85, 0.05, -0.4]]) {
        const [px, pz] = P(a, b), giro = T.rumbo + g, pj = vecino(r);
        silla(m, px, y, pz, giro, [0xf2f1ec, 0xb8402f, 0x2f6da8][i]);
        if (i !== 1) ponerTrago(pj);
        const n = npcs.agregar(px, pz, 'guion', giro, pj);
        Object.assign(n, { rol: 'tertulia', sentado: true, guion: (dt, _, mu) => this._sentado(n, dt, mu), pose: (dt) => { if (n.anda) pj.caminar(dt, n.anda); else pj.sentarse(dt, this.t, i !== 1); } });
      }
      const [bx, bz] = P(-1.75, 0.95);
      const n = npcs.agregar(bx, bz, 'guion', T.rumbo - 2.2), trago = ponerTrago(n.pj);
      trago.visible = r.si(0.7);
      Object.assign(n, { rol: 'tertulia', casa: { x: bx, z: bz, giro: T.rumbo - 2.2 + Math.PI }, guion: (dt, _, mu) => this._sentado(n, dt, mu), pose: (dt) => { if (n.anda) n.pj.caminar(dt, n.anda); else n.pj.bailar(dt, this.t * 1.55, 3); } });
    }
    this.escena.add(m.malla(MAT.color, true, 0.6));
  }

  /** Si salió corriendo por un peo, vuelve caminando a su silla. */
  _sentado(n, dt, { colisiones, jugador }) {
    const dx = n.casa.x - n.pos.x, dz = n.casa.z - n.pos.z, d = Math.hypot(dx, dz);
    n.anda = 0;
    if (d < 0.15) { n.rumbo = dampAngulo(n.rumbo, n.casa.giro, 6, dt); return; }
    if (d > 1.5 && Math.hypot(n.pos.x - jugador.pos.x, n.pos.z - jugador.pos.z) > 60) { n.pos.x = n.casa.x; n.pos.z = n.casa.z; return; }
    n.anda = Math.min(1.5, d * 3);
    n.rumbo = dampAngulo(n.rumbo, Math.atan2(dx, dz), 6, dt);
    n.pos.x += (dx / d) * n.anda * dt;
    n.pos.z += (dz / d) * n.anda * dt;
    const h = d > 1 && colisiones.circulo(n.pos.x, n.pos.z, 0.25);
    if (h) { n.pos.x += h.nx * h.pen; n.pos.z += h.nz * h.pen; }
  }

  // ───────── Niños ─────────
  // Van aparte de la lista de gente: nada los atropella ni los hiere, y se van a su casa de noche o si hay problemas.
  _ninos() {
    const K = LUGARES.cancha, r = this.r;
    this.patio = { x0: K.x - 13.5, x1: K.x - 3, z0: K.z - 8.5, z1: K.z + 2.5 };
    this.salida = { x: 19.9, z: -25.2 };
    this.ninos = Array.from({ length: 5 }, () => {
      const pj = peque(r), n = { pj, x: r.entre(this.patio.x0, this.patio.x1), z: r.entre(this.patio.z0, this.patio.z1), rumbo: 0, vel: 0, meta: null, en: 'juego' };
      this.escena.add(pj.grupo);
      return n;
    });
    const m = new Malla();
    m.geo(new THREE.SphereGeometry(0.1, 14, 10), 0xe8c12f);
    m.geo(new THREE.TorusGeometry(0.1, 0.006, 4, 20), 0xb8402f);
    this.pelota = { malla: m.malla(MAT.color, true, 0.7), x: 28, z: -18, y: 0.26, de: null, a: null, f: 1 };
    this.escena.add(this.pelota.malla);
    this.miedo = 0;
    this.quien = 0;
  }

  _jugarNinos(dt, mundo) {
    const { jugador: J, policia, armas, vehiculos, ciclo } = mundo, P = this.patio, b = this.pelota;
    const cerca = !J.adentro && Math.hypot(J.pos.x - 27, J.pos.z + 18) < 45;
    if (cerca && (policia.estrellas > 0 || armas.enMano)) this.miedo = 14;
    this.miedo -= dt;
    const seVan = this.miedo > 0 || ciclo.hora < 6.6 || ciclo.hora > 20.5, visto = !J.adentro && Math.hypot(J.pos.x - 27, J.pos.z + 18) < 110;
    if (this.ninos[this.quien].en !== 'juego') { const i = this.ninos.findIndex((n) => n.en === 'juego'); if (i >= 0) { this.quien = i; b.f = 1; } }
    const todosSeVan = seVan;
    this.ninos.forEach((n, i) => {
      const seVan = todosSeVan || i >= (this.cupoNinos ?? 5);
      if (seVan && n.en === 'juego') { n.en = 'sale'; n.meta = null; }
      else if (!seVan && n.en === 'casa') { Object.assign(n, { en: 'juego', x: this.salida.x, z: this.salida.z, meta: null }); }
      else if (!seVan && n.en === 'sale') n.en = 'juego';
      n.pj.grupo.visible = visto && n.en !== 'casa';
      if (n.en === 'casa') return;
      // Un carro que se acerca los hace apartarse enseguida
      const v = vehiculos.lista.find((o) => o.rapidez > 1.5 && Math.hypot(o.pos.x - n.x, o.pos.z - n.z) < 11);
      let mx, mz, tope = 2.6;
      if (n.en === 'sale') { mx = this.salida.x; mz = this.salida.z; tope = 4.6; if (Math.hypot(mx - n.x, mz - n.z) < 0.8) { n.en = 'casa'; return; } }
      else if (v) { const dx = n.x - v.pos.x, dz = n.z - v.pos.z, d = Math.hypot(dx, dz) || 1; mx = n.x + (dx / d) * 4; mz = n.z + (dz / d) * 4; tope = 9; if (d < 3.4) { n.en = 'casa'; this.miedo = Math.max(this.miedo, 10); return; } }
      else if (b.f < 1 && b.a === i) { mx = b.hx; mz = b.hz; tope = 3.8; }
      else {
        if (!n.meta || Math.hypot(n.meta.x - n.x, n.meta.z - n.z) < 0.5) { n.espera = (n.espera ?? 0) - dt; if (!n.meta || n.espera <= 0) { n.meta = { x: this.r.entre(P.x0, P.x1), z: this.r.entre(P.z0, P.z1) }; n.espera = this.r.entre(0.6, 2.4); } }
        ({ x: mx, z: mz } = n.meta);
      }
      const dx = mx - n.x, dz = mz - n.z, d = Math.hypot(dx, dz);
      n.vel += ((d > 0.25 ? Math.min(tope, d * 3) : 0) - n.vel) * Math.min(1, dt * 7);
      if (d > 0.05) {
        n.x += (dx / d) * n.vel * dt;
        n.z += (dz / d) * n.vel * dt;
        if (n.vel > 0.3) n.rumbo = dampAngulo(n.rumbo, Math.atan2(dx, dz), 9, dt); else if (this.quien !== i) n.rumbo = dampAngulo(n.rumbo, Math.atan2(b.x - n.x, b.z - n.z), 5, dt);
      }
      const h = mundo.colisiones.circulo(n.x, n.z, 0.25);
      if (h) { n.x += h.nx * h.pen; n.z += h.nz * h.pen; n.meta = null; }
      n.pj.grupo.position.set(n.x, alturaSuelo(n.x, n.z), n.z);
      n.pj.grupo.rotation.y = n.rumbo;
      if (n.festeja > 0) { n.festeja -= dt; n.pj.gesto(dt, 'celebrar', 1 - n.festeja); } else if (n.patea > 0) { n.patea -= dt; n.pj.gesto(dt, 'patear', 1 - n.patea / 0.4); } else n.pj.caminar(dt, n.vel * 1.35);
    });
    // La pelota va de pie en pie
    b.malla.visible = visto && this.ninos.some((n) => n.en === 'juego');
    if (b.f < 1) {
      b.f = Math.min(1, b.f + dt / b.dura);
      b.x = b.dx + (b.hx - b.dx) * b.f; b.z = b.dz + (b.hz - b.dz) * b.f; b.y = 0.26 + Math.sin(b.f * Math.PI) * b.alza;
      if (b.f >= 1) { this.quien = b.a; b.reloj = this.r.entre(0.7, 1.8); if (this.r.si(0.2)) this.ninos[b.a].festeja = 1; if (this.r.si(0.25)) mundo.voces.vecino('peques', b, 'Los niños', false); }
    } else {
      const n = this.ninos[this.quien];
      b.x = n.x + Math.sin(n.rumbo) * 0.35; b.z = n.z + Math.cos(n.rumbo) * 0.35; b.y = 0.26;
      if ((b.reloj = (b.reloj ?? 1) - dt) <= 0 && n.en === 'juego') {
        const otros = this.ninos.map((o, i) => [o, i]).filter(([o, i]) => i !== this.quien && o.en === 'juego');
        if (otros.length) {
          const [o, i] = otros[Math.floor(this.r() * otros.length)], d = Math.hypot(o.x - n.x, o.z - n.z);
          n.rumbo = Math.atan2(o.x - n.x, o.z - n.z);
          n.patea = 0.4;
          Object.assign(b, { a: i, f: 0, dx: b.x, dz: b.z, hx: clamp(o.x + this.r.entre(-1, 1), P.x0, P.x1), hz: clamp(o.z + this.r.entre(-1, 1), P.z0, P.z1), dura: 0.35 + d * 0.09, alza: this.r.entre(0.1, 1) });
          mundo.audio.golpe(b, 0.3);
        }
      }
    }
    b.malla.position.set(b.x, b.y, b.z);
    b.malla.rotation.x += dt * (b.f < 1 ? 14 : this.ninos[this.quien].vel * 6);
  }

  actualizar(dt, mundo) {
    this.t += dt;
    this.led.color.setHSL((this.t * 0.12) % 1, 0.9, 0.35 + 0.25 * Math.abs(Math.sin(this.t * 4.8)));
    this._reponer(dt, mundo);
    this._autobuses(mundo);
    this._aseo(dt, mundo);
    this._jugarNinos(dt, mundo);
  }
}
