import * as THREE from 'three';
import { Malla, MAT, letrero } from './utils.js';
import { LUGARES } from './map.js';
import { ponerTrago } from './characters.js';

export const PRECIO_BIRRA = 2;
const AMBAR = 0x6b3d17, CAJA = 0xf0c21f, ETIQUETA = 0xf4f1e8;

/** Botella ámbar de tercio con etiqueta blanca. */
const botella = (m, x, y, z, rz = 0) => m.cil(0.031, 0.031, 0.15, x, y + 0.075, z, AMBAR, 9, 0, 0, rz).cil(0.012, 0.028, 0.07, x, y + 0.185, z, AMBAR, 9, 0, 0, rz).cil(0.0325, 0.0325, 0.06, x, y + 0.075, z, ETIQUETA, 9, 0, 0, rz).cil(0.014, 0.014, 0.014, x, y + 0.225, z, 0xd8b24a, 7, 0, 0, rz);

/** Caja plástica amarilla con botellas; `llena` muestra los picos. */
function cajaBirra(m, x, y, z, ry, llena) {
  const s = Math.sin(ry), k = Math.cos(ry), P = (a, b) => [x + a * k + b * s, z - a * s + b * k];
  for (const [w, d, a, b] of [[0.42, 0.03, 0, 0.14], [0.42, 0.03, 0, -0.14], [0.03, 0.31, 0.2, 0], [0.03, 0.31, -0.2, 0]]) { const [u, v] = P(a, b); m.caja(w, 0.26, d, u, y + 0.13, v, CAJA, { ry }).caja(w + 0.012, 0.03, d + 0.012, u, y + 0.25, v, 0xd9a912, { ry }); }
  m.caja(0.4, 0.02, 0.29, x, y + 0.02, z, 0xb88a10, { ry });
  if (llena) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const [u, v] = P(-0.14 + i * 0.093, -0.09 + j * 0.09); botella(m, u, y + 0.03, v); }
}

const COLORES = [0xff2fa0, 0xffc21f, 0x25d6ff, 0x9a3bff, 0x3dff7a];
const Y = 0.15;

/** Las rumbas de Santa Cruz: dónde quedan y cómo se llaman. Qué suena en cada una lo decide minitecas.js. */
export const RUMBAS = [
  { id: 'cancha', nombre: 'La miniteca de la cancha', letrero: 'MINITECA LA BESTIA', lugar: LUGARES.fiesta, giro: 0, luces: 2 },
  { id: 'malecon', nombre: 'La parranda del malecón', letrero: 'SONIDO EL PORTEÑO', lugar: LUGARES.malecon, giro: 0, gente: 9, luces: 1 },
  { id: 'licoreria', nombre: 'La rumba de la licorería', letrero: 'SALSA EN LA AVENIDA', lugar: LUGARES.licoreria, giro: Math.PI / 2, gente: 8, luces: 1 },
];

const _m = new THREE.Matrix4(), _c = new THREE.Color(), _e = new THREE.Euler();

const MAT_CONO = MAT.color.clone(); // aparte: compartir material entre mallas sueltas e instancias obliga a revisarlo en cada cuadro

/** Una rumba: miniteca, luces al ritmo y gente bailando. */
export class Fiesta {
  constructor(escena, colisiones, npcs, { id, nombre, letrero: rotulo, lugar, giro, gente: cuantos = 13, luces = 3 }) {
    const { x, z } = lugar;
    Object.assign(this, { id, nombre });
    this.compas = 0; // en negras; lo pone main.js desde el reloj del audio
    this.animo = 1; // 0 recogida, 1 a reventar; lo pone rutina.js
    this.susto = 0; // s que dura callada después de un peo
    this.pos = new THREE.Vector3(x, 2, z);
    const g = this.grupo = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = giro;
    escena.add(g);

    const m = new Malla();
    // Dos torres de cornetas; los conos van aparte para que golpeen con el bajo
    this.conos = [];
    let conoGeo = null;
    for (const s of [-1, 1]) {
      const cx = s * 3.3, cz = -3.2;
      m.caja(1.7, 1.5, 1.2, cx, Y + 0.75, cz, 0x1c1a1d).caja(1.7, 1.5, 1.2, cx, Y + 2.27, cz, 0x242126);
      m.caja(1.7, 0.7, 1.1, cx, Y + 3.4, cz, 0x1c1a1d);
      for (const y of [0.0, 1.52, 3.03]) m.caja(1.76, 0.05, 1.24, cx, Y + y + 0.02, cz, 0xe0ad3c);
      m.hexa([cz + 0.5, cz + 0.62, 0.35], [cz + 0.5, cz + 0.62, 0.7], Y + 3.2, Y + 3.62, 0x5a5560, cx);
      for (const y of [0.78, 2.3]) {
        const c = new Malla();
        c.cil(0.62, 0.62, 0.06, 0, 0, 0, 0xb9b2bd, 14, Math.PI / 2);
        c.cil(0.55, 0.22, 0.12, 0, 0, 0.02, 0x2f2b33, 14, Math.PI / 2);
        c.geo(new THREE.IcosahedronGeometry(0.17, 1), 0xe0ad3c, 0, 0, 0.05);
        conoGeo ??= c.construir();
        this.conos.push([cx, Y + y, cz + 0.62]);
      }
      m.barra([s * 4.6, 0, -3.4], [s * 4.6, 5, -3.4], 0.12, 0xaeb3b5);
    }
    // Mesa del DJ, cavas y vasos
    m.caja(2.6, 1.05, 0.8, 0, Y + 0.52, -3, 0x2a1f3d).caja(2.8, 0.06, 0.95, 0, Y + 1.07, -3, 0x15131a);
    for (const s of [-0.75, 0.75]) m.cil(0.28, 0.28, 0.05, s, Y + 1.13, -3, 0x3a3740, 12).cil(0.09, 0.09, 0.06, s, Y + 1.14, -3, 0xe0ad3c, 8);
    m.caja(0.5, 0.1, 0.45, 0, Y + 1.15, -3, 0x4a4552);
    for (const [a, b, c] of [[3.6, 0.6, 0x2f6da8], [-3.9, 0.2, 0xb8402f]]) m.caja(0.9, 0.5, 0.55, a, Y + 0.25, b, c).caja(0.94, 0.1, 0.59, a, Y + 0.54, b, 0xf0ece0);
    // Birras: cajas amarillas apiladas, mesa plástica con botellas y vasos, y las vacías en el piso
    for (const [a, b, n, ry] of [[4.5, 1.3, 3, 0.2], [4.95, 0.9, 2, -0.3], [-4.8, 1.0, 3, 0.1], [-4.7, 1.55, 1, 0.5]]) for (let i = 0; i < n; i++) cajaBirra(m, a, Y + i * 0.265, b, ry + i * 0.06, i === n - 1);
    m.caja(0.9, 0.04, 0.9, 3.4, Y + 0.72, 2.1, 0xf2f1ec);
    for (const a of [-1, 1]) for (const b of [-1, 1]) m.caja(0.05, 0.7, 0.05, 3.4 + a * 0.38, Y + 0.36, 2.1 + b * 0.38, 0xe4e2da);
    for (const [a, b] of [[-0.25, -0.2], [-0.1, 0.22], [0.28, 0.05], [0.12, -0.28], [0.3, 0.3]]) botella(m, 3.4 + a, Y + 0.74, 2.1 + b);
    for (const [a, b, c] of [[0.02, 0.02, 0xb8402f], [-0.3, 0.1, 0xf4f1e8], [0.05, 0.32, 0xb8402f]]) m.cil(0.04, 0.03, 0.11, 3.4 + a, Y + 0.795, 2.1 + b, c, 10).cil(0.036, 0.036, 0.01, 3.4 + a, Y + 0.84, 2.1 + b, 0xe8c25a, 10);
    for (const [a, b, g] of [[-2.9, 2.6, 0.4], [2.3, 3.1, 1.8], [-3.6, -0.6, 2.6], [4.1, 2.9, 0.9]]) m.tubo([a, Y + 0.032, b], [a + Math.cos(g) * 0.15, Y + 0.032, b + Math.sin(g) * 0.15], 0.031, 0.031, AMBAR, 9).tubo([a + Math.cos(g) * 0.15, Y + 0.032, b + Math.sin(g) * 0.15], [a + Math.cos(g) * 0.23, Y + 0.032, b + Math.sin(g) * 0.23], 0.028, 0.012, AMBAR, 9);
    for (const a of [3.35, 3.6, 3.85]) botella(m, a, Y + 0.48, 0.6);
    m.barra([-4.6, 4.9, -3.4], [4.6, 4.9, -3.4], 0.14, 0xaeb3b5).barra([-4.6, 4.5, -3.4], [4.6, 4.5, -3.4], 0.08, 0xaeb3b5);
    // Mástiles de la guirnalda
    for (const s of [-1, 1]) m.barra([s * 4.4, 0, 3.8], [s * 4.4, 4, 3.8], 0.09, 0x8d8373);
    g.add(m.malla(MAT.color));
    this.rotular = (miniteca) => { // el letrero de la mesa dice qué miniteca está puesta
      if (this.rotulo) { this.rotulo.removeFromParent(); this.rotulo.material.map.dispose(); this.rotulo.material.dispose(); this.rotulo.geometry.dispose(); }
      const t = this.rotulo = letrero(`${rotulo}\n${miniteca.toUpperCase()}`, 2.5, 0.7, { fondo: '#2a1f3d', tinta: '#ffd12e', borde: '#ff2fa0' });
      t.position.set(0, Y + 0.6, -2.59);
      g.add(t);
    };

    const aviso = letrero('BIRRAS BIEN FRÍAS\nLA OSA', 0.85, 0.36, { fondo: '#1f5fae', tinta: '#ffffff', borde: '#f0c21f' });
    aviso.position.set(3.6, Y + 0.25, 0.885);
    g.add(aviso);

    // Conos, focos, haces y bombillitos van en instancias: cuatro llamadas de dibujo en vez de veintiuna
    const varias = (geo, mat, n) => {
      const q = new THREE.InstancedMesh(geo, mat, n);
      q.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 0), 10);
      for (let i = 0; i < n; i++) { q.setMatrixAt(i, _m.identity()); if (mat !== MAT_CONO) q.setColorAt(i, _c.set(0xffffff)); }
      g.add(q);
      return q;
    };
    this.mConos = varias(conoGeo, MAT_CONO, this.conos.length);
    this.colores = COLORES.map((c) => new THREE.Color(c));
    this.mFocos = varias(new THREE.BoxGeometry(0.42, 0.42, 0.35), new THREE.MeshBasicMaterial(), 6);
    this.mHaces = varias(new THREE.ConeGeometry(1.1, 6.4, 10, 1, true).translate(0, -3.2, 0), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), 6);
    // Bombillitos de colores
    const linea = [], sitios = [];
    this.cualColor = [];
    const P = [[-4.6, 4.9, -3.4], [-4.4, 4, 3.8], [4.4, 4, 3.8], [4.6, 4.9, -3.4], [-4.4, 4, 3.8]];
    for (let k = 0; k < 4; k++) {
      let ant = null;
      for (let i = 0; i <= 12; i++) {
        const f = i / 12, q = [0, 1, 2].map((e) => P[k][e] + (P[k + 1][e] - P[k][e]) * f);
        q[1] -= 4 * f * (1 - f) * 0.55;
        if (ant) linea.push(...ant, ...q);
        ant = q;
        if (i % 12 === 0) continue;
        sitios.push([q[0], q[1] - 0.1, q[2]]);
        this.cualColor.push((i + k) % 5);
      }
    }
    this.mBomb = varias(new THREE.IcosahedronGeometry(0.1, 0), new THREE.MeshBasicMaterial(), sitios.length);
    sitios.forEach(([a, b, c], i) => this.mBomb.setMatrixAt(i, _m.makeTranslation(a, b, c)));
    const lg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(linea, 3));
    g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x221c22 })));
    this.luces = [[-2.5, 0], [2.5, 1.5], [0, 3]].slice(0, luces).map(([a, b], i) => {
      const l = new THREE.PointLight(COLORES[i], 30, 15, 1.5);
      l.position.set(a, 3, b);
      g.add(l);
      return l;
    });

    g.updateMatrixWorld(true);
    const w = (a, b) => new THREE.Vector3(a, 0, b).applyMatrix4(g.matrixWorld);
    for (const [a, b, r] of [[-3.3, -3.2, 0.95], [3.3, -3.2, 0.95], [0, -3, 0.75], [-0.9, -3, 0.6], [0.9, -3, 0.6]]) {
      const p = w(a, b);
      colisiones.agregar(p.x - r, p.x + r, p.z - r, p.z + r, 1.1, true);
    }
    this.cabina = w(0, -1.9); // delante de la mesa del DJ
    this.cavas = [w(3.6, 0.6), w(-3.9, 0.2)].map((c) => Object.assign(c, { fiesta: this }));
    // El bonche
    const gente = [[0, -4, Math.PI * 0, 2]];
    for (let i = 0; i < cuantos; i++) {
      const a = i * 2.4, r = 0.7 + Math.sqrt(i) * 0.86;
      gente.push([Math.cos(a) * r * 1.15, 0.7 + Math.sin(a) * r * 0.85, i < 8 ? Math.PI + Math.sin(i * 7) * 0.8 : Math.atan2(-Math.cos(a), -Math.sin(a)), i % 4]);
    }
    for (const [a, b, rumbo, estilo] of gente) {
      const p = w(a, b);
      const n = Object.assign(npcs.agregar(p.x, p.z, 'baila', rumbo + g.rotation.y), { estilo, fiesta: this, rol: id });
      if (estilo === 3) ponerTrago(n.pj);
    }
  }

  /** En la cava se compran las birras. */
  opcion({ jugador: J, bolsillo, ui, audio }) {
    const d = Math.min(...this.cavas.map((c) => Math.hypot(c.x - J.pos.x, c.z - J.pos.z)));
    if (J.vehiculo || d > 1.6) return null;
    if (!this.vende) return { d, texto: 'La cava está vacía: la rumba arranca por la tarde', hacer: () => {} };
    return { d, texto: `Comprar una birra ($${PRECIO_BIRRA})`, hacer: () => {
      if (!bolsillo.pagar(PRECIO_BIRRA)) { ui.aviso('No te alcanza ni pa una birra'); return; }
      bolsillo.birras++;
      J.gesto('entregar', 0.6);
      audio.caja();
      ui.aviso(`Birra fría: tienes ${bolsillo.birras}. Tómala ${ui.segun('con 2', 'en Acciones')}`);
    } };
  }

  /** La licorería vende a cualquier hora. */
  get vende() { return this.animo > 0 || this.id === 'licoreria'; }
  get suena() { return this.animo > 0 && this.susto <= 0; }

  /** Tiros o un peo cerca: apagan la música y la gente espera a que se calme. */
  asustar(x, z, radio, tipo) {
    const d = Math.hypot(x - this.pos.x, z - this.pos.z);
    if (d < (tipo === 'tiros' ? radio + 8 : radio * 0.4)) this.susto = tipo === 'tiros' ? 15 : 5;
  }

  /** noche (0..1): de noche las luces mandan. */
  actualizar(dt, noche = 0, foco = this.pos, ver = 400) {
    this.susto = Math.max(0, this.susto - dt);
    const cerca = Math.hypot(foco.x - this.pos.x, foco.z - this.pos.z) < ver;
    this.grupo.visible = cerca;
    if (!cerca) return;
    const suena = this.suena ? 1 : 0, brillo = (0.4 + noche * 0.85) * (0.35 + this.animo * 0.65) * (this.animo > 0 ? 1 : 0);
    const pulso = this.compas;
    const f = pulso % 1, golpe = Math.exp(-f * 5) * suena, n = Math.floor(pulso);
    const col = this.colores, viva = this.animo > 0, es = 1 + golpe * 0.09;
    if (es !== this.esAntes) {
      this.esAntes = es;
      for (let i = 0; i < this.conos.length; i++) { const c = this.conos[i]; this.mConos.setMatrixAt(i, _m.makeScale(es, es, es).setPosition(c[0], c[1], c[2])); }
      this.mConos.instanceMatrix.needsUpdate = true;
    }
    this.mHaces.visible = viva;
    for (let i = 0; i < 6; i++) {
      const on = !viva ? 0 : !suena ? 0.5 : (n + i) % 3 !== 0 ? 1 : 0.12;
      _m.makeRotationFromEuler(_e.set(-0.75 + Math.sin(pulso * 0.8 + i) * 0.25, 0, Math.sin(pulso * 0.55 + i * 1.3) * 0.5)).setPosition(-3.75 + i * 1.5, 4.7, -3.3);
      this.mFocos.setMatrixAt(i, _m);
      this.mHaces.setMatrixAt(i, _m);
      this.mFocos.setColorAt(i, _c.copy(col[i % 5]).multiplyScalar(0.25 + on * 0.75));
      this.mHaces.setColorAt(i, _c.copy(col[i % 5]).multiplyScalar((on * (0.07 + golpe * 0.16) * (0.6 + noche * 1.1)) ** 2.2)); // 2.2: la mezcla se hace ya con el color final
    }
    this.mFocos.instanceMatrix.needsUpdate = this.mFocos.instanceColor.needsUpdate = this.mHaces.instanceMatrix.needsUpdate = this.mHaces.instanceColor.needsUpdate = true;
    const brilla = viva ? n % 2 : 2 + Math.round(noche * 20); // los bombillitos solo cambian con el compás
    if (brilla !== this.brillaAntes) {
      this.brillaAntes = brilla;
      for (let i = 0; i < this.cualColor.length; i++) { const k = this.cualColor[i]; this.mBomb.setColorAt(i, _c.copy(col[k]).multiplyScalar(!viva ? 0.12 + noche * 0.3 : (n + k) % 2 ? 1 : 0.35)); }
      this.mBomb.instanceColor.needsUpdate = true;
    }
    for (let i = 0; i < this.luces.length; i++) { const l = this.luces[i]; if (!l.visible) continue; l.color.copy(col[(n + i * 2) % 5]); l.intensity = (22 + golpe * 60) * brillo; }
  }
}
