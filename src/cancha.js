import * as THREE from 'three';
import { Malla, MAT, clamp, angulo, crearAzar } from './utils.js';
import { LUGARES, enCancha } from './map.js';
import { silla } from './obra.js';
import { vecino, ponerTrago } from './characters.js';
import { MesaCaida } from './caida.js';

const K = LUGARES.cancha, PISO = 0.165;
const AROS = [-1, 1].map((s) => ({ s, x: K.x + s * (K.largo / 2 - 1.89), y: 3.5, z: K.z, tablero: K.x + s * (K.largo / 2 - 1.59) }));
const RADIO_ARO = 0.24, G = 9.8, TRIPLE = 6.4;
const PUNTO = [0.66, 0.84]; // tramo del medidor en el que el tiro sale perfecto
export const MESA = { x: 20.9, z: -6.9 };

function mallaBasket() {
  const m = new Malla(), r = 0.12;
  m.geo(new THREE.SphereGeometry(r, 18, 12), 0xd9692a);
  for (const [a, b] of [[0, 0], [Math.PI / 2, 0], [0, Math.PI / 2]]) m.geo(new THREE.TorusGeometry(r, 0.0035, 4, 28), 0x22150e, 0, 0, 0, a, b);
  return m.malla(MAT.color, true, 0.6);
}
function mallaFutbol() {
  const m = new Malla(), r = 0.115, v = new THREE.IcosahedronGeometry(1, 0).attributes.position, vistos = [];
  m.geo(new THREE.SphereGeometry(r, 18, 12), 0xf4f3ee);
  for (let i = 0; i < v.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(v, i).normalize();
    if (vistos.some((o) => o.distanceTo(p) < 0.1)) continue;
    vistos.push(p);
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), p));
    m.geo(new THREE.CircleGeometry(0.043, 5), 0x1b1c1f, p.x * (r + 0.001), p.y * (r + 0.001), p.z * (r + 0.001), e.x, e.y, e.z);
  }
  return m.malla(MAT.color, true, 0.6);
}

/** Un balón con gravedad, rebote en piso, paredes, tablero y aro. */
class Balon {
  constructor(escena, malla, r, bote, casa) {
    this.malla = malla;
    escena.add(malla);
    Object.assign(this, { r, bote, casa, pos: new THREE.Vector3(), vel: new THREE.Vector3(), afuera: 0, enMano: false });
    this.volver();
  }

  volver() { this.pos.set(this.casa.x, PISO + this.r, this.casa.z); this.vel.set(0, 0, 0); this.afuera = 0; }

  paso(dt, mundo, alEncestar) {
    const p = this.pos, v = this.vel, antes = p.y, a = mundo.audio;
    v.y -= G * dt;
    p.addScaledVector(v, dt);
    if (p.y < PISO + this.r) {
      p.y = PISO + this.r;
      if (v.y < -0.7) { a.golpe(p, -v.y / 8); v.y *= -this.bote; } else v.y = 0;
      const f = Math.max(0, 1 - (v.y ? 0.4 : 0.75) * dt);
      v.x *= f; v.z *= f;
    }
    if (p.y < 4) {
      const h = mundo.colisiones.circulo(p.x, p.z, this.r);
      if (h) {
        p.x += h.nx * h.pen; p.z += h.nz * h.pen;
        const vn = v.x * h.nx + v.z * h.nz;
        if (vn < 0) { v.x -= h.nx * vn * 1.6; v.z -= h.nz * vn * 1.6; if (vn < -1.5) a.golpe(p, -vn / 12); }
      }
    }
    for (const o of AROS) {
      if (Math.abs(p.x - o.x) > 1 || Math.abs(p.z - o.z) > 1.3 || p.y < 2.8 || p.y > 4.8) continue;
      // Tablero
      const dx = p.x - o.tablero;
      if (Math.abs(dx) < this.r + 0.05 && Math.abs(p.z - o.z) < 0.9 && p.y > 3.27 && p.y < 4.43 && v.x * dx < 0) { v.x *= -0.62; p.x = o.tablero + Math.sign(dx) * (this.r + 0.051); a.golpe(p, 0.7); }
      // Aro: el punto más cercano del tubo
      const ex = p.x - o.x, ez = p.z - o.z, e = Math.hypot(ex, ez) || 1e-4, qx = o.x + (ex / e) * RADIO_ARO, qz = o.z + (ez / e) * RADIO_ARO;
      const nx = p.x - qx, ny = p.y - o.y, nz = p.z - qz, n = Math.hypot(nx, ny, nz) || 1e-4;
      if (n < this.r + 0.02) {
        const vn = (v.x * nx + v.y * ny + v.z * nz) / n;
        if (vn < 0) { const j = (1.5 * vn) / n; v.x -= nx * j; v.y -= ny * j; v.z -= nz * j; if (vn < -0.8) a.aro(p); }
        const s = (this.r + 0.021 - n) / n;
        p.x += nx * s; p.y += ny * s; p.z += nz * s;
      }
      if (antes > o.y && p.y <= o.y && e < RADIO_ARO - 0.04 && v.y < 0) { v.x *= 0.35; v.z *= 0.35; v.y *= 0.7; a.malla(p); alEncestar?.(o); }
    }
  }

  actualizar(dt, mundo, alEncestar) {
    if (!this.enMano) {
      const n = Math.max(1, Math.ceil(dt / 0.006));
      if (this.vel.lengthSq() > 0.0004 || this.pos.y > PISO + this.r + 0.01) for (let i = 0; i < n; i++) this.paso(dt / n, mundo, alEncestar);
      this.afuera = enCancha(this.pos.x, this.pos.z) ? 0 : this.afuera + dt;
      if (this.afuera > 7) this.volver();
    }
    this.malla.position.copy(this.pos);
    this.malla.rotation.x += (this.vel.z / this.r) * dt;
    this.malla.rotation.z -= (this.vel.x / this.r) * dt;
  }
}

/** Malla del aro: un cono de hilos que se sacude cuando entra el balón. */
function red(escena, o) {
  const p = [], n = 10, P = (i, k) => { const a = ((i + (k % 2) * 0.5) / n) * 6.283, r = RADIO_ARO * (1 - k * 0.12); return [Math.cos(a) * r, -k * 0.13, Math.sin(a) * r]; };
  for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) p.push(...P(i, k), ...P(i, k + 1), ...P(i, k), ...P(i + (k % 2 ? 1 : -1), k + 1));
  const l = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)), new THREE.LineBasicMaterial({ color: 0xf4f1e8 }));
  l.position.set(o.x, o.y, o.z);
  escena.add(l);
  return { l, t: 0 };
}
const PORTERO = { x: K.x + K.largo / 2 - 1.35, z: K.z, ancho: 0.75 };

/** Todo lo que se juega en la cancha: básquet, fútbol y la mesa de caída. */
export class Juegos {
  constructor(escena, colisiones, npcs, jugador, ui) {
    this.jugador = jugador;
    this.basket = new Balon(escena, mallaBasket(), 0.12, 0.76, { x: 42, z: -13.5 });
    this.futbol = new Balon(escena, mallaFutbol(), 0.115, 0.6, { x: 36, z: -18.5 });
    this.carga = -1; // -1 sin cargar; si no, segundos cargando el tiro
    this.racha = 0;
    this.goles = this.fallos = 0;
    this.redes = AROS.map((o) => red(escena, o));
    this.marcaTiro = null;
    this.mesa = new MesaCaida(ui.raiz);
    this._ponerMesa(escena, colisiones, npcs);
    // El Wilmer ataja en la arquería del este, por las tardes
    const w = this.portero = npcs.agregar(PORTERO.x, PORTERO.z, 'guion', -Math.PI / 2, vecino(crearAzar(19), { camisa: 0xe8752e, pantalon: 0x1f2126, shorts: true, falda: false, gorra: null, largo: false }));
    Object.assign(w, { nombre: 'El Wilmer', rol: 'calle', rango: 0.35, guion: (dt) => this._atajar(dt, w), pose: (dt) => { if (w.ataja > 0) w.pj.gesto(dt, 'rendirse', 0.5); else if (w.anda > 0.3) w.pj.caminar(dt, w.anda); else w.pj.apuntar(dt, 0, -0.6); } });
  }

  /** Sigue el balón de lado a lado; si lo alcanza, lo despeja. */
  _atajar(dt, w) {
    const b = this.futbol, P = PORTERO, cerca = Math.abs(b.pos.x - P.x) < 15 && Math.abs(b.pos.z - P.z) < 9 && b.pos.x < P.x + 0.4, viene = b.vel.x > 3;
    w.ataja = (w.ataja ?? 0) - dt;
    const meta = viene && P.x - b.pos.x > 3.5 ? w.pos.z : P.z + (cerca ? clamp((viene ? b.pos.z + b.vel.z * Math.max(0, (P.x - b.pos.x) / b.vel.x) : b.pos.z) - P.z, -P.ancho, P.ancho) : 0);
    const dx = P.x - w.pos.x, dz = meta - w.pos.z, d = Math.hypot(dx, dz) || 0.01, v = Math.min(viene ? 1.4 : 1.3, d * 6); // no llega a todas
    w.anda = d > 0.05 ? v : 0;
    if (w.anda) { w.pos.x += (dx / d) * v * dt; w.pos.z += (dz / d) * v * dt; }
    w.rumbo = -Math.PI / 2;
    if (!cerca || w.ataja > 0 || Math.hypot(b.pos.x - w.pos.x, b.pos.z - w.pos.z) > 0.42 || b.pos.y > 2) return;
    w.ataja = 0.7;
    if (viene) { this.fallos++; this.atajo = true; }
    b.vel.set(-Math.max(5, b.vel.x * 0.55), 2, (Math.random() - 0.5) * 6);
  }

  _ponerMesa(escena, colisiones, npcs) {
    const m = new Malla(), y = 0.15, r = crearAzar(8);
    m.caja(0.95, 0.045, 0.95, 0, y + 0.72, 0, 0x2f6da8).caja(0.9, 0.012, 0.9, 0, y + 0.748, 0, 0x2f7a55);
    for (const a of [-1, 1]) for (const b of [-1, 1]) m.caja(0.05, 0.7, 0.05, a * 0.4, y + 0.36, b * 0.4, 0x25282c);
    const puestos = [[0, -0.95, 0], [0.95, 0, -Math.PI / 2], [0, 0.95, Math.PI], [-0.95, 0, Math.PI / 2]];
    puestos.forEach(([a, b, g], i) => silla(m, a, y, b, g, i % 2 ? 0xf2f1ec : 0xb8402f));
    for (const [a, b, g, c] of [[0.05, 0.02, 0.4, 0xf6f3ea], [-0.12, 0.1, -0.3, 0xf6f3ea], [0.2, -0.12, 1.1, 0xf6f3ea], [-0.28, -0.22, 0.1, 0x9b2f2a]]) m.caja(0.09, c === 0x9b2f2a ? 0.03 : 0.003, 0.14, a, y + (c === 0x9b2f2a ? 0.77 : 0.756), b, c, { ry: g });
    m.cil(0.028, 0.028, 0.13, 0.36, y + 0.82, 0.3, 0x6b3d17, 10).cil(0.011, 0.024, 0.05, 0.36, y + 0.905, 0.3, 0x6b3d17, 10).cil(0.029, 0.029, 0.05, 0.36, y + 0.82, 0.3, 0xf4f1e8, 10);
    const g = m.malla(MAT.color, true, 0.5);
    g.position.set(MESA.x, 0, MESA.z);
    escena.add(g);
    colisiones.agregar(MESA.x - 0.5, MESA.x + 0.5, MESA.z - 0.5, MESA.z + 0.5, 0.8, true);
    this.puesto = { x: MESA.x, z: MESA.z + 0.95, rumbo: Math.PI };
    this.t = 0;
    for (const [i, ropa] of [[0, { gorra: 0xe9e4da, camisa: 0xf0e6d0, lentes: true, falda: false, pelo: 0xcfcbc4, piel: 0x8d5a3b }], [1, { falda: true, camisa: 0xd97b9a, pelo: 0x8f8a86, largo: true }]]) {
      const [a, b, rumbo] = puestos[i], pj = vecino(r, ropa);
      if (i) ponerTrago(pj);
      const n = npcs.agregar(MESA.x + a, MESA.z + b, 'guion', rumbo, pj);
      Object.assign(n, { firme: true, nombre: i ? 'La vecina Yajaira' : 'Don Chuy', guion: () => {}, sentado: true, pose: (dt) => { pj.sentarse(dt, this.t, i === 1); if (!i && this.mesa.gesto > 0) { this.mesa.gesto -= dt; pj.brazos[1].rotation.x = -1.5 - Math.abs(Math.sin(this.t * 8)) * 0.7; } } });
    }
  }

  get jugandoCartas() { return this.mesa.abierta; }
  get conBalon() { return this.basket.enMano; }

  soltar() { if (this.basket.enMano) { this.basket.enMano = false; this.basket.vel.set(0, 0, 0); this.carga = -1; } }

  opcion(mundo) {
    const J = this.jugador, d = (o) => Math.hypot(o.x - J.pos.x, o.z - J.pos.z), op = [];
    if (J.vehiculo || this.basket.enMano) return null;
    if (d(MESA) < 2.1) op.push({ d: d(MESA) - 0.6, texto: 'Jugar caída con Don Chuy', hacer: () => this._sentarse(mundo) });
    if (d(this.basket.pos) < 1.5 && this.basket.pos.y < 2.2) op.push({ d: d(this.basket.pos), texto: 'Agarrar el balón de básquet', hacer: () => { mundo.armas.guardar(); this.basket.enMano = true; mundo.ui.aviso(mundo.ui.segun('Mantén clic y suelta en la zona verde', 'Mantén Lanzar y suelta en la zona verde')); } });
    if (d(this.futbol.pos) < 1.4 && this.futbol.pos.y < 1) op.push({ d: d(this.futbol.pos), texto: 'Patear el balón', hacer: () => this._patear(mundo) });
    return op.sort((a, b) => a.d - b.d)[0] ?? null;
  }

  _sentarse(mundo) {
    const J = this.jugador, { x, z, rumbo } = this.puesto;
    if (mundo.policia.estrellas) return mundo.ui.aviso('Con la ley atrás no hay juego');
    mundo.armas.guardar();
    J.pos.set(x, J.pos.y, z);
    J.vel.set(0, 0, 0);
    J.rumbo = rumbo;
    J.agachado = false;
    mundo.liberarCursor(true);
    return this.mesa.abrir(mundo, () => { J.pos.z += 0.6; mundo.liberarCursor(false); });
  }

  _patear(mundo) {
    const J = this.jugador, yaw = mundo.camara.yaw;
    J.rumbo = yaw;
    J.gesto('patear', 0.5, true);
    const f = 11 + Math.random() * 3;
    setTimeout(() => {
      if (Math.hypot(this.futbol.pos.x - J.pos.x, this.futbol.pos.z - J.pos.z) > 2) return;
      this.futbol.vel.set(Math.sin(yaw) * f, 1.6 + Math.random() * 1.6, Math.cos(yaw) * f);
      mundo.audio.golpe(this.futbol.pos, 1);
    }, 170);
  }

  _tirar(mundo, fuerza) {
    const J = this.jugador, b = this.basket, yaw = mundo.camara.yaw;
    const desde = new THREE.Vector3(J.pos.x + Math.sin(yaw) * 0.35, J.pos.y + 2.15, J.pos.z + Math.cos(yaw) * 0.35);
    b.enMano = false;
    b.pos.copy(desde);
    J.rumbo = yaw;
    J.gesto('lanzar', 0.55, true);
    if (J.accion) J.accion.t = 0.25; // el envión ya viene de la carga
    const aro = AROS.map((o) => ({ o, d: Math.hypot(o.x - desde.x, o.z - desde.z), a: Math.abs(angulo(Math.atan2(o.x - desde.x, o.z - desde.z) - yaw)) })).filter((o) => o.a < 0.42 && o.d < 18).sort((x, y) => x.a - y.a)[0];
    if (!aro) { const f = 4 + fuerza * 6; b.vel.set(Math.sin(yaw) * f, 3.5 + fuerza * 2, Math.cos(yaw) * f); this.marcaTiro = null; return; }
    const bien = fuerza >= PUNTO[0] && fuerza <= PUNTO[1], sobra = bien ? 0 : fuerza - (PUNTO[0] + PUNTO[1]) / 2, T = 0.75 + aro.d * 0.055;
    const temblor = (J.efecto.mareo * 0.5 + (bien ? 0.0 : 0.12)) * (Math.random() - 0.5);
    const tx = (aro.o.x - desde.x) * (1 + sobra * 0.42), tz = (aro.o.z - desde.z) * (1 + sobra * 0.42) + temblor * aro.d * 0.25;
    b.vel.set(tx / T, (aro.o.y + 0.05 - desde.y) / T + 0.5 * G * T, tz / T);
    this.marcaTiro = { puntos: aro.d > TRIPLE ? 3 : 2, vence: 3 };
  }

  actualizar(dt, entrada, mundo) {
    const J = this.jugador, b = this.basket, f = this.futbol, { ui } = mundo;
    this.t += dt;
    for (const r of this.redes) if (r.t > 0) { r.t -= dt; const q = Math.max(0, r.t); r.l.scale.set(1 - Math.sin(q * 14) * q * 0.35, 1 + Math.sin(q * 16) * q * 0.7, 1 - Math.cos(q * 14) * q * 0.35); }
    if (this.atajo) { this.atajo = false; mundo.audio.golpe(f.pos, 1); mundo.voces.frase('El Wilmer', ['¡Aquí no pasa nadie!', '¡Pa fuera!', '¡Esa la vi venir!'][this.fallos % 3]); }
    if (this.mesa.abierta) {
      if (mundo.policia.estrellas) this.mesa.cerrar();
      this.mesa.actualizar(dt, entrada);
      J._colocar();
      J.pj.sentarse(dt, this.t);
    }
    if (b.enMano) {
      if (J.vehiculo || J.adentro || J.agarrado || Math.hypot(J.pos.x - K.x, J.pos.z - K.z) > 30) this.soltar();
      else {
        const boton = entrada.tecla('Clic', 'KeyE'), s = Math.sin(J.rumbo), k = Math.cos(J.rumbo), listo = this.listo;
        this.listo = listo || !boton; // que el mismo clic que lo agarró no lo lance
        if (boton && listo) this.carga = this.carga < 0 ? 0 : this.carga + dt;
        else if (this.carga >= 0) { const v = this._medida(); this.carga = -1; this._tirar(mundo, v); this.listo = false; }
        if (b.enMano) {
          const cargando = this.carga >= 0, bote = Math.abs(Math.sin(this.t * 7.5));
          if (!cargando && !J.accion && bote < 0.16 && !this.toco) { this.toco = true; mundo.audio.golpe(J.pos, 0.35); } else if (bote > 0.5) this.toco = false;
          if (cargando) { J.rumbo = mundo.camara.yaw; J.accion = { tipo: 'lanzar', t: 0.05, dura: 1, quieto: true }; } // manos arriba
          b.pos.set(J.pos.x + s * (cargando ? 0.12 : 0.42) - k * (cargando ? 0 : 0.24), J.pos.y + (cargando ? 2.02 : 0.14 + bote * 0.78), J.pos.z + k * (cargando ? 0.12 : 0.42) + s * (cargando ? 0 : 0.24));
          b.vel.set(0, 0, 0);
        }
      }
    } else if (this.carga >= 0) { this.carga = -1; J.accion = null; }
    ui.medidor(this.carga >= 0 ? this._medida() : null, PUNTO);

    b.actualizar(dt, mundo, (aro) => {
      this.redes[AROS.indexOf(aro)].t = 0.7;
      if (!this.marcaTiro) return;
      const { puntos } = this.marcaTiro;
      this.marcaTiro = null;
      this.racha++;
      mundo.bolsillo.basket += puntos;
      ui.aviso(`${puntos === 3 ? '¡Triple!' : '¡Cesta!'} Racha de ${this.racha}`, 'bien');
      if (this.racha > 1) mundo.voces.vecino('juego', J.pos);
      if (this.racha % 3 === 0) { // la gente alrededor celebra y alguien paga la apuesta de honor
        for (const n of mundo.npcs.lista) if (!n.sentado && Math.hypot(n.pos.x - J.pos.x, n.pos.z - J.pos.z) < 24) n.saluda = 1.3;
        for (const n of mundo.barrio.ninos) if (n.en === 'juego') n.festeja = 1;
        mundo.progreso.ganar(3 + this.racha, 1);
        ui.aviso(`Racha de ${this.racha}: la cancha te aplaude, +$${3 + this.racha}`, 'bien');
      }
      J.gesto('celebrar', 1, false);
    });
    if (this.marcaTiro && (this.marcaTiro.vence -= dt) <= 0) { this.marcaTiro = null; if (this.racha > 1) ui.aviso('Se acabó la racha'); this.racha = 0; }

    // Conducir el balón de fútbol: se empuja al caminar
    const dx = f.pos.x - J.pos.x, dz = f.pos.z - J.pos.z, d = Math.hypot(dx, dz) || 0.01, rap = Math.hypot(J.vel.x, J.vel.z);
    if (!J.vehiculo && !J.adentro && d < 0.48 && f.pos.y < 0.7 && rap > 0.5 && (J.vel.x * dx + J.vel.z * dz) > 0) { f.vel.x = J.vel.x * 1.25 + (dx / d) * 0.6; f.vel.z = J.vel.z * 1.25 + (dz / d) * 0.6; }
    const q = Math.abs(f.pos.x - K.x), era = this.qPrevia ?? q;
    f.actualizar(dt, mundo);
    this.qPrevia = Math.abs(f.pos.x - K.x);
    if (era < K.largo / 2 - 0.72 && this.qPrevia >= K.largo / 2 - 0.72 && Math.abs(f.pos.z - K.z) < 0.93 && f.pos.y < 1.12) {
      this.goles++;
      f.vel.multiplyScalar(0.2);
      const premio = this.goles % 3 === 0 ? 5 : 0;
      if (premio) mundo.progreso.ganar(premio, 1);
      for (const n of mundo.barrio.ninos) if (n.en === 'juego') n.festeja = 1;
      ui.aviso(`¡Goool! Van ${this.goles}${premio ? `: +$${premio}` : ''}`, 'bien');
      mundo.voces.vecino('juego', J.pos);
      setTimeout(() => f.volver(), 1800);
    }
  }

  /** El medidor sube y baja mientras se mantiene presionado. */
  _medida() { const u = (this.carga / 0.95) % 2; return clamp(u < 1 ? u : 2 - u, 0, 1); }
}
