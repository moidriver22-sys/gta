import * as THREE from 'three';
import { Malla, MAT, crearAzar, clamp, dampAngulo, soloVisible, texturaCanvas } from './utils.js';
import { alturaSuelo, superficieEn } from './map.js';

const GAVIOTAS = 7;
/** Perros de la cuadra: por dónde dan vueltas. */
const PERROS = [{ x: -8, z: 10, r: 6, color: 0xb98a55 }, { x: 34, z: -35, r: 9, color: 0x4a3a30 }, { x: -30, z: -136, r: 11, color: 0xd9c7a4 }];

function perro(color) {
  const g = soloVisible(new THREE.Group()), m = new Malla(), oscuro = 0x2a211b;
  m.geo(new THREE.CapsuleGeometry(0.13, 0.36, 3, 8), color, 0, 0.42, 0, Math.PI / 2).geo(new THREE.IcosahedronGeometry(0.125, 1), color, 0, 0.6, 0.33).caja(0.09, 0.08, 0.15, 0, 0.56, 0.45, color).caja(0.05, 0.04, 0.03, 0, 0.59, 0.53, oscuro);
  for (const s of [-1, 1]) m.caja(0.05, 0.12, 0.03, s * 0.09, 0.71, 0.3, oscuro, { rz: s * -0.35 }).caja(0.02, 0.02, 0.01, s * 0.05, 0.63, 0.45, oscuro);
  const patas = [[-0.08, 0.2], [0.08, 0.2], [-0.08, -0.2], [0.08, -0.2]].map(([x, z]) => { const p = new Malla().caja(0.055, 0.36, 0.06, 0, -0.17, 0, color).malla(MAT.color); p.position.set(x, 0.37, z); return p; });
  const cola = new Malla().tubo([0, 0, 0], [0, 0.16, -0.2], 0.03, 0.015, color, 5).malla(MAT.color, false);
  cola.position.set(0, 0.48, -0.28);
  g.add(m.malla(MAT.color, true, 0.8), cola, ...patas);
  return { g, patas, cola };
}

/** Lo que se mueve solo: gaviotas, perros, polvo que levanta la brisa, hojas que caen y polillas en los faroles. */
export class Ambiente {
  constructor(escena, mapa) {
    this.r = crearAzar(515);
    this.t = 0;
    this.ligero = false; // en el teléfono, la mitad
    this.matas = mapa.mangos;
    this.faroles = mapa.faroles;
    // Gaviotas: dos alas dobladas por pájaro, una sola malla para todas
    const a = new Float32Array([0, 0, 0.18, 0, 0, -0.18, -0.55, 0.12, -0.05, 0, 0, -0.18, 0, 0, 0.18, 0.55, 0.12, -0.05]);
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(a, 3));
    this.aves = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xf6f7f4, side: THREE.DoubleSide }), GAVIOTAS);
    this.aves.frustumCulled = false;
    this.vuelo = Array.from({ length: GAVIOTAS }, () => ({ r: this.r.entre(9, 26), y: this.r.entre(9, 17), v: this.r.entre(0.16, 0.3), f: this.r() * 6.283, x: this.r.entre(-20, 20) }));
    escena.add(this.aves);
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
    this.p = new THREE.Vector3();
    this.s = new THREE.Vector3();
    this.perros = PERROS.map((o) => { const b = perro(o.color); escena.add(b.g); return { ...o, ...b, casa: { x: o.x, z: o.z }, meta: null, quieto: this.r.entre(1, 5), rumbo: 0, vel: 0, fase: 0, miedo: 0 }; });
    // Polillas: puntitos alrededor del farol más cercano
    const n = 14;
    this.polillas = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)), new THREE.PointsMaterial({ color: 0xffe9c0, size: 0.07, transparent: true, opacity: 0.8, depthWrite: false, map: texturaCanvas(16, 16, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(8, 8, 7, 0, 7); g.fill(); }) }));
    this.polillas.frustumCulled = false;
    escena.add(this.polillas);
    this.reloj = 0;
  }

  asustar(x, z, radio) { for (const p of this.perros) if (Math.hypot(p.g.position.x - x, p.g.position.z - z) < radio * 1.3) { p.miedo = 6; p.de = { x, z }; } }

  actualizar(dt, { jugador: J, ciclo, efectos, vehiculos, colisiones }, adentro) {
    this.t += dt;
    const foco = J.pos;
    this._gaviotas(foco, ciclo.noche, adentro);
    if (adentro) { this.polillas.visible = false; return; }
    for (const p of this.perros) this._perro(p, dt, foco, vehiculos, colisiones, ciclo.hora);
    this._polillas(foco, ciclo.noche);
    // El que corre por tierra o arena levanta su polvito
    this.pisa = (this.pisa ?? 0) - dt;
    if (!J.vehiculo && J.rapidez > 4 && this.pisa <= 0 && J.enSuelo < 0.1) {
      this.pisa = this.ligero ? 0.34 : 0.2;
      const p = superficieEn(foco.x, foco.z);
      if (p === 'tierra' || p === 'arena') efectos.emitir(foco.x, foco.y + 0.06, foco.z, { vy: 0.35, tam: 0.07, crece: 3, vida: 0.6, caos: 0.3, color: p === 'arena' ? 0xe2cb9a : 0xc9b08a });
    }
    if ((this.reloj -= dt) > 0) return;
    this.reloj = this.ligero ? 0.7 : 0.35;
    // Remolinitos de tierra y hojas secas alrededor del jugador
    const a = this.r() * 6.283, l = this.r.entre(4, 17), x = foco.x + Math.cos(a) * l, z = foco.z + Math.sin(a) * l, piso = superficieEn(x, z), sopla = ciclo.hora > 11 && ciclo.hora < 19 ? 1 : 0.55;
    if ((piso === 'tierra' || piso === 'arena') && this.r.si(sopla)) for (let i = 0; i < 2; i++) efectos.emitir(x + i * 0.4, alturaSuelo(x, z) + 0.12, z, { vx: 1.6 * sopla, vz: 0.5, vy: 0.22, tam: 0.12, crece: 4, vida: 1.7, caos: 0.25, color: piso === 'arena' ? 0xe2cb9a : 0xcbb48e });
    const t = this.matas.find((o) => Math.hypot(o.x - foco.x, o.z - foco.z) < 16);
    if (t && this.r.si(0.35 * sopla)) efectos.emitir(t.x + this.r.entre(-t.copa, t.copa), t.alto + 0.4, t.z + this.r.entre(-t.copa, t.copa), { vx: 0.7, vy: -0.7, vz: 0.2, tam: 0.05, crece: 0, vida: 3.6, caos: 0.35, color: 0x8a8a3c });
  }

  _gaviotas(foco, noche, adentro) {
    this.aves.visible = !adentro && noche < 0.7 && foco.z < -60;
    if (!this.aves.visible) return;
    const cx = clamp(foco.x, -110, 100);
    this.vuelo.forEach((o, i) => {
      const a = o.f + this.t * o.v, aleteo = Math.max(0, Math.sin(this.t * 0.7 + o.f * 3)) * Math.sin(this.t * 9 + o.f);
      this.p.set(cx + o.x + Math.cos(a) * o.r * 1.6, o.y + Math.sin(this.t * 0.5 + o.f) * 1.3, -152 + Math.sin(a) * o.r);
      this.q.setFromEuler(this.e.set(0, Math.atan2(-Math.sin(a) * 1.6, Math.cos(a)), 0.32));
      this.aves.setMatrixAt(i, this.m.compose(this.p, this.q, this.s.set(1, 1 + aleteo * 3.5, 1)));
    });
    this.aves.instanceMatrix.needsUpdate = true;
  }

  _polillas(foco, N) {
    let f = null, dm = 22;
    if (N > 0.4) for (const o of this.faroles) { if (o[4]) continue; const d = Math.hypot(o[0] - foco.x, o[2] - foco.z); if (d < dm) { dm = d; f = o; } }
    this.polillas.visible = !!f;
    if (!f) return;
    const P = this.polillas.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) { const a = this.t * (1.7 + (i % 5) * 0.5) + i * 2.4, r = 0.35 + 0.3 * Math.sin(this.t * 1.3 + i); P.setXYZ(i, f[0] + Math.cos(a) * r, f[1] - 0.15 + Math.sin(this.t * 2.3 + i * 1.7) * 0.35, f[2] + Math.sin(a) * r); }
    P.needsUpdate = true;
  }

  /** Olfatea, se echa a dormir, y sale corriendo si pasa un carro o suena un tiro. Nada le hace daño. */
  _perro(p, dt, foco, vehiculos, colisiones, hora) {
    const g = p.g, q = g.position, lejos = Math.hypot((p.x) - foco.x, (p.z) - foco.z);
    g.visible = lejos < 55;
    if (!g.visible) return;
    const v = vehiculos.lista.find((o) => o.rapidez > 2 && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < 8);
    if (v) { p.miedo = 1.6; p.de = { x: v.pos.x, z: v.pos.z }; }
    p.miedo -= dt;
    let vel = 0, rumbo = p.rumbo;
    if (p.miedo > 0) { vel = 9; rumbo = Math.atan2(p.x - p.de.x, p.z - p.de.z); p.meta = null; p.quieto = 0; }
    else if (p.quieto > 0) p.quieto -= dt;
    else {
      p.meta ??= Math.hypot(foco.x - p.x, foco.z - p.z) < 7 && this.r.si(0.5) ? foco : { x: p.casa.x + this.r.entre(-p.r, p.r), z: p.casa.z + this.r.entre(-p.r, p.r) }; // a veces te sigue un rato
      const dx = p.meta.x - p.x, dz = p.meta.z - p.z;
      p.paseo = (p.paseo ?? 0) + dt;
      if (Math.hypot(dx, dz) < 1.3 || p.paseo > 9) { p.meta = null; p.paseo = 0; p.quieto = this.r.entre(2, hora > 12 && hora < 16 ? 16 : 7); } else { vel = 1.7; rumbo = Math.atan2(dx, dz); }
    }
    p.vel += (vel - p.vel) * Math.min(1, dt * 6);
    p.rumbo = dampAngulo(p.rumbo, rumbo, 7, dt);
    p.x += Math.sin(p.rumbo) * p.vel * dt;
    p.z += Math.cos(p.rumbo) * p.vel * dt;
    const h = colisiones.circulo(p.x, p.z, 0.3);
    if (h) { p.x += h.nx * h.pen; p.z += h.nz * h.pen; p.meta = null; }
    p.fase += dt * (3 + p.vel * 3.2);
    const echado = p.quieto > 2.5 && p.vel < 0.1 ? 1 : 0, a = Math.min(0.75, p.vel * 0.3);
    p.echa = (p.echa ?? 0) + (echado - (p.echa ?? 0)) * Math.min(1, dt * 4);
    p.patas.forEach((o, i) => { o.rotation.x = Math.sin(p.fase + (i % 3 ? Math.PI : 0)) * a * (1 - p.echa) - p.echa * 1.45 * (i < 2 ? 1 : -1); });
    p.cola.rotation.y = Math.sin(this.t * (lejos < 5 ? 14 : 4)) * 0.5;
    q.set(p.x, alturaSuelo(p.x, p.z) - p.echa * 0.26, p.z);
    g.rotation.y = p.rumbo;
  }
}
