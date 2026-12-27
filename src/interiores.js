import * as THREE from 'three';
import { Malla, MAT, crearAzar, soloVisible, tono } from './utils.js';
import { vecino } from './characters.js';
import { silla } from './obra.js';

// Los cuartos se construyen lejos del barrio: al entrar por una puerta se pasa a uno de ellos.
const BASE = { x: 420, z: 420 }, SEPARA = 60, Y = 0.15, ALTO = 2.8;
/** Puertas que se abren: la más cercana a cada punto. casa: qué interior tiene. */
const CASAS = [
  { x: -19, z: 5, casa: 0 }, { x: -19.3, z: -17.3, casa: 1 }, { x: -14, z: -35.3, casa: 2 }, { x: 7.7, z: -7.8, casa: 1 }, { x: 27.2, z: 26.9, casa: 2 }, { x: -11.9, z: 26.9, casa: 0 },
  { x: 68.8, z: 8.9, casa: 0 }, { x: -61.3, z: -17.7, casa: 2 }, { x: 14, z: -41.3, casa: 1 }, { x: -78.8, z: -12.4, casa: 0 },
];
const ESTILOS = [
  { pared: 0xe9c7a0, zocalo: 0x8f5a3a, piso: [0xc9b59a, 0xb59c7e], mueble: 0x7a3f2e, vecino: { falda: true, camisa: 0x6f9a4c, pelo: 0x8f8a86, largo: true }, nombre: 'La señora Carmen', dice: ['¡Pasa, mijo, que estás en tu casa!', 'Si ves al del gas, me avisas.', 'De noche no te me quedes en la avenida.', '¿Ya comiste? Agarra un mango ahí.'] },
  { pared: 0xa9d3cf, zocalo: 0x3f7f86, piso: [0xd8d2c4, 0x9fb0ae], mueble: 0x2f5f8a, vecino: { falda: false, gorra: null, camisa: 0xf0e6d0, pelo: 0xcfcbc4 }, nombre: 'El señor Ramón', dice: ['Siéntate, que ya empieza el juego.', 'Yo trabajé cuarenta años en ese puerto.', 'Desde el Fortín Solano se ve toda la bahía.', 'La policía pasa más por la avenida que por aquí.'] },
  { pared: 0xf2dd9a, zocalo: 0xb8703a, piso: [0xb8553f, 0xa3472f], mueble: 0x5a6b3a, vecino: { falda: true, camisa: 0xd97b9a, largo: true }, nombre: 'La vecina Mireya', dice: ['¡Cierra, que se sale el fresco!', 'Mi muchacho pesca allá en el malecón.', 'El que cumple los mandados se gana a la cuadra.', 'Si corres con bulla, todo el mundo te ve.'] },
];

const CANALES = [0x4f8fd0, 0x5fb06a, 0xd08a4f];

/** Lo que hace casa a una casa: cortinas, alfombra, reloj, sillas, santos y matas. */
function detallar(m, k, e, r) {
  const tela = [0xe8c9a0, 0x7fb4bd, 0xd98a6a][k];
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) m.caja(0.1, 1.25, 0.05, -2.3 + s * (0.42 + i * 0.09), Y + 1.65, -0.06 - (i % 2) * 0.03, tono(tela, 0.92 + (i % 2) * 0.12)); // cortina de la ventana
  m.caja(1.7, 0.04, 0.04, -2.3, Y + 2.3, -0.06, 0x8a6a42).caja(0.85, 0.95, 0.02, -2.3, Y + 1.7, -0.012, 0xcfe4ee).caja(0.03, 0.95, 0.03, -2.3, Y + 1.7, -0.02, 0xf1eee6);
  m.caja(1.5, 0.012, 2.1, -2.15, Y + 0.008, -2, tono(e.zocalo, 1.15)).caja(1.25, 0.014, 1.85, -2.15, Y + 0.01, -2, tono(tela, 0.95)); // alfombra
  m.cil(0.17, 0.17, 0.035, 0.87, Y + 2.05, -4.75, 0xf4f1e8, 18, 0, 0, Math.PI / 2).caja(0.01, 0.1, 0.018, 0.846, Y + 2.09, -4.75, 0x1c1a18).caja(0.01, 0.018, 0.08, 0.846, Y + 2.05, -4.72, 0x1c1a18); // reloj
  for (const [a, b, g] of [[-1.4, -3.95, Math.PI], [-0.62, -4.75, -Math.PI / 2]]) silla(m, a, Y, b, g, tono(e.mueble, 1.25));
  m.caja(0.5, 0.04, 0.22, -3.86, Y + 1.35, -4.3, 0x8a6a42, { ry: Math.PI / 2 }).caja(0.1, 0.26, 0.08, -3.86, Y + 1.5, -4.3, 0x4f7fb0).geo(new THREE.SphereGeometry(0.045, 8, 6), 0xd7a27a, -3.86, Y + 1.67, -4.3).cil(0.03, 0.03, 0.12, -3.86, Y + 1.43, -4.12, 0xf4f1e8, 8).cil(0.03, 0.03, 0.12, -3.86, Y + 1.43, -4.48, 0xb8402f, 8); // repisa con la Virgen del Valle
  m.cil(0.17, 0.13, 0.28, -3.7, Y + 0.14, -0.4, 0xb5613f, 12); // mata de la esquina
  for (let i = 0; i < 8; i++) { const g = i * 0.8; m.barra([-3.7, Y + 0.28, -0.4], [-3.7 + Math.cos(g) * 0.26, Y + r.entre(0.75, 1.1), -0.4 + Math.sin(g) * 0.24], 0.04, tono(0x4f8a3a, r.entre(0.8, 1.2))); }
  for (let i = 0; i < 4; i++) m.caja(0.09, 0.12, 0.012, -3.236, Y + 1.25 + (i % 2) * 0.17, -5.95 + i * 0.1, [0xf0c21f, 0xb8402f, 0x2f7f8a, 0x6f9a4c][i], { ry: Math.PI / 2 }); // imanes de la nevera
  m.caja(0.02, 0.62, 0.42, 3.98, Y + 1.7, -3.1, 0xf4f1e8).caja(0.022, 0.2, 0.36, 3.978, Y + 1.88, -3.1, tela); // almanaque del cuarto
}

/** Una casa por dentro: sala con cocina, cuarto y patio destechado con lavadero. Origen en la puerta; adentro es -Z. */
function armar(escena, col, k, e) {
  const x0 = BASE.x + k * SEPARA, z0 = BASE.z, m = new Malla(), techo = new Malla(), luz = new Malla(), r = crearAzar(200 + k);
  const pared = (ax, bx, az, bz, alto = ALTO, color = e.pared) => {
    const w = bx - ax, d = bz - az, x = (ax + bx) / 2, z = (az + bz) / 2;
    m.caja(w, alto, d, x, Y + alto / 2, z, color).caja(w + 0.03, 0.75, d + 0.03, x, Y + 0.375, z, e.zocalo).caja(w + 0.05, 0.05, d + 0.05, x, Y + 0.77, z, tono(e.zocalo, 1.25)).caja(w + 0.05, 0.06, d + 0.05, x, Y + alto + 0.03, z, 0xe9e4da);
    col.agregar(x0 + ax, x0 + bx, z0 + az, z0 + bz, alto + Y);
  };
  const cosa = (ax, bx, az, bz, alto) => col.agregar(x0 + ax, x0 + bx, z0 + az, z0 + bz, alto, true);
  // Piso de baldosas y patio de cemento
  for (let i = 0; i < 16; i++) for (let j = 0; j < 14; j++) { const x = -4 + i * 0.5, z = -j * 0.5; m.quad([x, Y, z], [x + 0.5, Y, z], [x + 0.5, Y, z - 0.5], [x, Y, z - 0.5], tono(e.piso[(i + j) % 2], r.entre(0.95, 1.04))); }
  m.quad([-4, Y, -7], [4, Y, -7], [4, Y, -12], [-4, Y, -12], 0xa9a297);
  // Paredes: frente con puerta, costados, división del cuarto y salida al patio
  pared(-4.15, -0.55, 0, 0.15); pared(0.55, 4.15, 0, 0.15); pared(-4.15, -4, -12, 0); pared(4, 4.15, -12, 0); pared(-4.15, 4.15, -12.15, -12);
  pared(0.9, 1.02, -3.2, 0); pared(0.9, 1.02, -7, -4.3); pared(-4, -1.6, -7.12, -7); pared(-0.5, 4, -7.12, -7);
  col.agregar(x0 - 0.7, x0 + 0.7, z0 + 0.1, z0 + 0.4, 3); // la puerta cerrada
  m.caja(1.05, 2.2, 0.06, 0, Y + 1.1, 0.09, e.mueble).caja(0.7, 0.8, 0.03, 0, Y + 1.55, 0.05, tono(e.mueble, 1.2)).geo(new THREE.SphereGeometry(0.04, 8, 6), 0xd8b24a, 0.4, Y + 1.05, 0.03);
  for (const [a, b] of [[-0.55, 0], [0.55, 0]]) m.caja(0.1, 2.3, 0.2, a, Y + 1.15, b + 0.07, 0xf1eee6);
  // Sala: sofá, mesita, televisor, cuadros y ventilador de pie
  m.caja(0.85, 0.42, 2.1, -3.5, Y + 0.24, -2, e.mueble).caja(0.24, 0.55, 2.1, -3.85, Y + 0.65, -2, e.mueble);
  for (const s of [-1, 1]) m.caja(0.85, 0.3, 0.22, -3.5, Y + 0.55, -2 + s * 1.05, tono(e.mueble, 0.88)).caja(0.6, 0.14, 0.92, -3.42, Y + 0.5, -2 + s * 0.48, tono(e.mueble, 1.18));
  cosa(-3.95, -3.05, -3.2, -0.8, 0.8);
  m.caja(0.6, 0.05, 1, -2.2, Y + 0.4, -2, 0x8a6a42).caja(0.3, 0.05, 0.3, -2.2, Y + 0.44, -1.8, 0xf1efe9).cil(0.05, 0.035, 0.16, -2.2, Y + 0.53, -2.25, 0x3f6f8a, 10);
  for (const a of [-1, 1]) for (const b of [-1, 1]) m.caja(0.05, 0.38, 0.05, -2.2 + a * 0.25, Y + 0.19, -2 + b * 0.43, 0x6b4f30);
  cosa(-2.5, -1.9, -2.5, -1.5, 0.5);
  m.caja(0.42, 0.55, 1.3, 0.66, Y + 0.28, -1.6, 0x6b4f30).caja(0.07, 0.62, 1.05, 0.72, Y + 0.98, -1.6, 0x121316).caja(0.1, 0.08, 0.3, 0.7, Y + 0.6, -1.6, 0x121316);
  cosa(0.42, 0.9, -2.3, -0.9, 1.2);
  m.cil(0.2, 0.22, 0.04, 0.45, Y + 0.02, -2.9, 0xe8e6df, 14).cil(0.02, 0.02, 1.1, 0.45, Y + 0.57, -2.9, 0xc9ccce, 8).geo(new THREE.TorusGeometry(0.24, 0.012, 5, 20), 0x8fa9b8, 0.42, Y + 1.25, -2.86, 0, -0.8).cil(0.05, 0.05, 0.12, 0.45, Y + 1.25, -2.9, 0x3f6f8a, 10, Math.PI / 2);
  detallar(m, k, e, r);
  for (const [z, a, h, c] of [[-1.4, 0.7, 0.5, 0x3a6f9a], [-2.5, 0.5, 0.65, 0xb8604a], [-0.65, 0.35, 0.45, 0x5f8a4a]]) m.caja(0.03, h + 0.08, a + 0.08, -3.98, Y + 1.75, z, 0x5b3f24).caja(0.035, h, a, -3.97, Y + 1.75, z, c).caja(0.037, h * 0.35, a, -3.97, Y + 1.75 - h * 0.3, z, tono(c, 0.7));
  // Cocina al fondo de la sala
  m.caja(2.3, 0.85, 0.6, -2.8, Y + 0.43, -6.65, 0xe4dfd2).caja(2.36, 0.06, 0.66, -2.8, Y + 0.88, -6.64, 0x5d625f).caja(0.6, 0.02, 0.5, -3.4, Y + 0.92, -6.65, 0x1a1b1d).caja(0.5, 0.03, 0.42, -2.3, Y + 0.915, -6.65, 0xb9bec0);
  for (const [a, b] of [[-3.55, -6.52], [-3.25, -6.52], [-3.55, -6.78], [-3.25, -6.78]]) m.cil(0.08, 0.08, 0.02, a, Y + 0.94, b, 0x3a3c40, 12);
  m.cil(0.13, 0.12, 0.17, -3.55, Y + 1.03, -6.52, 0xc9cccf, 14).cil(0.135, 0.135, 0.02, -3.55, Y + 1.12, -6.52, 0xaeb2b5, 14).tubo([-2.3, Y + 0.92, -6.88], [-2.3, Y + 1.15, -6.75], 0.015, 0.015, 0xc9ccce);
  m.caja(1.8, 0.55, 0.32, -2.9, Y + 1.9, -6.82, 0xe4dfd2).caja(0.7, 1.65, 0.65, -3.6, Y + 0.83, -5.75, 0xf0efea).caja(0.02, 0.7, 0.03, -3.24, Y + 1.2, -5.5, 0x9a9d9f).caja(0.02, 0.02, 0.65, -3.245, Y + 0.95, -5.75, 0xc4c6c4);
  cosa(-3.98, -1.6, -7, -6.3, 1); cosa(-4, -3.2, -6.1, -5.4, 1.7);
  m.cil(0.5, 0.5, 0.05, -1.4, Y + 0.72, -4.7, 0x8a6a42, 20).cil(0.05, 0.05, 0.7, -1.4, Y + 0.36, -4.7, 0x6b4f30, 8).cil(0.14, 0.09, 0.09, -1.4, Y + 0.79, -4.7, 0xe9e4da, 14);
  for (const [a, b, c] of [[0, 0, 0xf0a62c], [0.06, 0.03, 0xe8b93a], [-0.05, 0.05, 0xd98a2e]]) m.geo(new THREE.SphereGeometry(0.055, 8, 6), c, -1.4 + a, Y + 0.85, -4.7 + b);
  cosa(-1.8, -1.0, -5.1, -4.3, 0.8);
  // Cuarto: cama, escaparate, mesita y hamaca
  const sabana = [0x4f7fb0, 0xb8604a, 0x7a5fa0][k];
  m.caja(1.35, 0.3, 1.95, 3.25, Y + 0.18, -1.1, 0x6b4f30).caja(1.32, 0.18, 1.9, 3.25, Y + 0.42, -1.1, 0xf4f1e8).caja(1.36, 0.1, 1.35, 3.25, Y + 0.5, -1.4, sabana).caja(1.35, 0.8, 0.07, 3.25, Y + 0.55, -0.12, 0x6b4f30);
  for (const s of [-1, 1]) m.caja(0.5, 0.12, 0.32, 3.25 + s * 0.32, Y + 0.57, -0.42, 0xffffff);
  cosa(2.55, 3.95, -2.1, 0, 0.7);
  m.caja(0.6, 2, 1.3, 3.68, Y + 1, -5.9, 0x7a5836).caja(0.02, 1.8, 0.02, 3.37, Y + 1, -5.9, 0x3f2d1a).caja(0.03, 0.1, 0.03, 3.36, Y + 1, -5.8, 0xd8b24a).caja(0.03, 0.1, 0.03, 3.36, Y + 1, -6, 0xd8b24a);
  cosa(3.35, 4, -6.6, -5.2, 2);
  m.caja(0.4, 0.5, 0.4, 2.3, Y + 0.25, -0.3, 0x6b4f30).cil(0.07, 0.1, 0.12, 2.3, Y + 0.56, -0.3, 0xe9e4da, 12).cil(0.08, 0.13, 0.16, 2.3, Y + 0.72, -0.3, 0xf0d9a0, 14);
  for (let i = 0; i < 12; i++) { // hamaca
    const f = (q) => [1.15 + (2.7 * q) / 12, Y + 1.75 - Math.sin((q / 12) * Math.PI) * 0.95, -4.75], a = f(i), b = f(i + 1), w = (q) => Math.sin((q / 12) * Math.PI) * 0.42 + 0.02;
    m.quad([a[0], a[1] + 0.05, a[2] - w(i)], [a[0], a[1] + 0.05, a[2] + w(i)], [b[0], b[1] + 0.05, b[2] + w(i + 1)], [b[0], b[1] + 0.05, b[2] - w(i + 1)], i % 2 ? sabana : 0xf0e6d0);
    m.quad([a[0], a[1] + 0.045, a[2] + w(i)], [a[0], a[1] + 0.045, a[2] - w(i)], [b[0], b[1] + 0.045, b[2] - w(i + 1)], [b[0], b[1] + 0.045, b[2] + w(i + 1)], i % 2 ? sabana : 0xf0e6d0);
  }
  // Patio: batea, ropa tendida, matas y pipote de agua
  m.caja(1.2, 0.8, 0.6, -3.2, Y + 0.4, -11.55, 0xbdb7ab).caja(1.0, 0.03, 0.42, -3.2, Y + 0.815, -11.55, 0x7fb2c0).cil(0.32, 0.32, 0.95, 3.4, Y + 0.48, -11.4, 0x2f6da8, 16).cil(0.33, 0.33, 0.04, 3.4, Y + 0.97, -11.4, 0x25588a, 16);
  cosa(-3.85, -2.55, -12, -11.2, 0.9); cosa(3.05, 3.75, -11.8, -11, 1);
  m.tubo([-4, Y + 2.1, -9.4], [4, Y + 2.1, -9.4], 0.008, 0.008, 0xe9e4da, 4);
  for (let i = 0; i < 6; i++) { const x = -3 + i * 1.15; if (i !== 2) m.caja(r.entre(0.4, 0.65), r.entre(0.5, 0.75), 0.015, x, Y + 1.78, -9.4, r.de([0xf0e6d0, 0xb8402f, 0x2f7f8a, 0x3b4f8a, 0xe0ad3c]), { rz: r.entre(-0.04, 0.04) }); }
  for (const [a, b] of [[1.2, -11.5], [2, -11.6], [-1.5, -11.6]]) { m.cil(0.2, 0.15, 0.32, a, Y + 0.16, b, 0xb5613f, 12); for (let i = 0; i < 9; i++) { const g = i * 0.7; m.barra([a, Y + 0.3, b], [a + Math.cos(g) * 0.32, Y + r.entre(0.6, 0.95), b + Math.sin(g) * 0.28], 0.035, tono(0x5f8f3a, r.entre(0.8, 1.2))); } }
  // Techo: solo se ve desde abajo, así no le tapa la vista a la cámara
  techo.quad([-4.1, Y + ALTO + 0.02, -7], [4.1, Y + ALTO + 0.02, -7], [4.1, Y + ALTO + 0.02, 0.1], [-4.1, Y + ALTO + 0.02, 0.1], 0xe9e4da);
  for (const [a, b] of [[-1.6, -3.4], [2.5, -3.2]]) { techo.caja(0.03, 0.25, 0.03, a, Y + ALTO - 0.12, b, 0x2a2c30); luz.geo(new THREE.SphereGeometry(0.07, 10, 8), 0xfff0cc, a, Y + ALTO - 0.3, b); }
  const g = soloVisible(new THREE.Group());
  g.add(m.malla(MAT.color, true, 0.5), techo.malla(MAT.color, false), luz.malla(MAT.luz, false));
  // Lo que se mueve o se prende va aparte: las aspas del ventilador y la pantalla
  const w = new Malla();
  for (let i = 0; i < 4; i++) w.caja(0.09, 0.2, 0.012, Math.cos(i * 1.571) * 0.11, Math.sin(i * 1.571) * 0.11, 0, tono(0x3f6f8a, 1.3), { rz: i * 1.571 + 1.571, ry: 0.4 });
  const cabeza = new THREE.Group(), aspas = w.malla(MAT.color, false);
  cabeza.position.set(0.42, Y + 1.25, -2.86);
  cabeza.rotation.y = -0.8;
  cabeza.add(aspas);
  const tv = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.54), new THREE.MeshBasicMaterial({ color: CANALES[k] }));
  tv.position.set(0.68, Y + 0.98, -1.6);
  tv.rotation.y = -Math.PI / 2;
  g.add(cabeza, tv);
  g.position.set(x0, 0, z0);
  g.visible = false;
  escena.add(g);
  const pj = vecino(r, e.vecino), n = { x: x0 - 3.35, z: z0 - 2.5 };
  pj.grupo.position.set(n.x, Y, n.z);
  pj.grupo.rotation.y = Math.PI / 2;
  pj.grupo.visible = false;
  escena.add(pj.grupo);
  return { g, pj, aspas, cabeza, tv, canal: k, ventilador: true, saluda: 0, agua: 0, x: x0, z: z0, nombre: e.nombre, dice: e.dice, focos: [[x0 - 1.6, 2.6, z0 - 3.4, 6, true], [x0 + 2.5, 2.6, z0 - 3.2, 6, true], [x0, 3.4, z0 - 9.5, 6, true]] };
}

/** Puertas interactivas y las casas por dentro. */
export class Interiores {
  constructor(escena, mapa, jugador) {
    this.jugador = jugador;
    this.casas = ESTILOS.map((e, k) => armar(escena, mapa.colisiones, k, e));
    for (const c of this.casas) mapa.faroles.push(...c.focos);
    // Cada punto se queda con su puerta real más cercana; se marca con un felpudo y un farolito
    const m = new Malla(), l = new Malla();
    this.puertas = CASAS.map((q) => {
      const p = mapa.puertas.map((o) => [Math.hypot(o.x - q.x, o.z - q.z), o]).sort((a, b) => a[0] - b[0])[0][1], s = Math.sin(p.giro), k = Math.cos(p.giro);
      const h = mapa.colisiones.circulo(p.x, p.z, 0.34), x = p.x + (h ? h.nx * h.pen : 0), z = p.z + (h ? h.nz * h.pen : 0);
      m.caja(0.85, 0.02, 0.5, p.x - s * 0.28, Y + 0.012, p.z - k * 0.28, 0x7a3f2e, { ry: p.giro }).caja(0.65, 0.022, 0.3, p.x - s * 0.28, Y + 0.013, p.z - k * 0.28, 0xc9a24a, { ry: p.giro });
      l.caja(0.12, 0.2, 0.12, p.x - s * 0.66 + k * 0.72, Y + 2.15, p.z - k * 0.66 - s * 0.72, 0x6fe0b4, { ry: p.giro });
      return { x, z, giro: p.giro, casa: q.casa };
    });
    escena.add(m.malla(MAT.color, false), l.malla(MAT.luz, false));
    this.t = 0;
  }

  opcion(mundo) {
    const J = this.jugador;
    if (J.vehiculo) return null;
    if (J.adentro) {
      const c = this.casas[J.adentro.casa], lx = J.pos.x - c.x, lz = J.pos.z - c.z;
      const op = this._cosas(c, lx, lz, mundo);
      if (op) return op;
      if (Math.hypot(lx, lz + 0.6) < 1.3) return { d: 0.5, texto: 'Salir a la calle', hacer: () => this._salir(mundo) };
      if (Math.hypot(lx - 2.2, lz + 1.4) < 1.2) return { d: 1, texto: 'Descansar un rato', hacer: () => this._descansar(mundo) };
      if (Math.hypot(lx + 1.4, lz + 4.7) < 1.4) return { d: 1, texto: 'Agarrar un mango de la mesa', hacer: () => { if (this.casas[J.adentro.casa].mango) return mundo.ui.aviso('Ya agarraste el tuyo'); this.casas[J.adentro.casa].mango = true; mundo.bolsillo.mangos++; J.gesto('entregar', 0.6); return mundo.ui.aviso(mundo.ui.segun('Un mango. Cómelo con 1', 'Un mango. Cómelo en Acciones')); } };
      return null;
    }
    const p = this.puertas.find((o) => Math.hypot(o.x - J.pos.x, o.z - J.pos.z) < 1.5);
    return p ? { d: 1.1, texto: 'Entrar a la casa', hacer: () => this._entrar(p, mundo) } : null;
  }

  /** Lo que se puede tocar dentro: televisor, ventilador, nevera, batea y la conversa con quien vive ahí. */
  _cosas(c, lx, lz, mundo) {
    const { ui, audio, consumo, voces } = mundo, J = this.jugador;
    const L = [
      [0.1, -1.6, 0.8, c.canal < 3 ? 'Cambiar el canal' : 'Prender el televisor', () => { c.canal = (c.canal + 1) % 4; audio.arma('seco'); }],
      [0, -2.9, 0.7, c.ventilador ? 'Apagar el ventilador' : 'Prender el ventilador', () => { c.ventilador = !c.ventilador; audio.arma('seco'); }],
      [-2.8, -5.6, 0.9, 'Tomar agua fría', () => { if (c.agua > 0) return ui.aviso('Ya te tomaste un vaso'); c.agua = 45; J.gesto('beber', 1.2, false); J.aire = 1; J.vida = Math.min(100, J.vida + 12); consumo.alcohol *= 0.6; return ui.aviso('Agua fría: recuperas aire y algo de vida', 'bien'); }],
      [-3.1, -10.9, 0.9, 'Lavarte la cara en la batea', () => { J.gesto('recoger', 0.8, true); consumo.alcohol *= 0.3; audio.hojas(J.pos); ui.aviso('Te despejaste'); }],
      [-2.75, -2.75, 0.85, `Hablar con ${c.nombre}`, () => { c.saluda = 1.3; c.va = ((c.va ?? -1) + 1) % c.dice.length; voces.frase(c.nombre, c.dice[c.va]); }],
    ];
    let mejor = null;
    for (const [x, z, r, texto, hacer] of L) { const d = Math.hypot(lx - x, lz - z); if (d < r && (!mejor || d < mejor.d)) mejor = { d, texto, hacer }; }
    return mejor;
  }

  /** La casa en la que está el jugador, o null. */
  get dentroDe() { return this.jugador.adentro ? this.casas[this.jugador.adentro.casa] : null; }

  _entrar(p, mundo) {
    const { policia, ui, audio, armas, encargos, camara } = mundo, J = this.jugador;
    if (policia.estrellas > 0 && policia.visto) return ui.aviso('No te abren: la policía te está viendo');
    armas.guardar();
    encargos.espalda.visible && ui.aviso('Deja ese bolso tranquilo ahí');
    audio.puerta();
    return ui.fundido(() => {
      const c = this.casas[p.casa];
      J.adentro = p;
      J.afuera = { x: p.x, y: J.pos.y, z: p.z };
      J.pos.set(c.x - 0.3, Y, c.z - 2.4);
      J.vel.set(0, 0, 0);
      J.rumbo = Math.PI;
      J.agachado = false;
      c.g.visible = c.pj.grupo.visible = true;
      camara.reiniciar(Math.PI);
      c.saluda = 2;
      setTimeout(() => mundo.voces.vecino('saludo', J.pos, c.nombre), 700);
    });
  }

  _salir(mundo) {
    const J = this.jugador;
    mundo.audio.puerta();
    mundo.ui.fundido(() => {
      const p = J.adentro;
      if (!p) return;
      this.ocultar();
      J.pos.set(p.x, Y, p.z);
      J.vel.set(0, 0, 0);
      J.rumbo = p.giro;
      J.adentro = null;
      mundo.camara.reiniciar(p.giro);
      if (Math.random() < 0.5) mundo.voces.vecino('adios', J.pos, this.casas[p.casa].nombre);
    });
  }

  _descansar(mundo) {
    mundo.ui.fundido(() => { this.jugador.vida = 100; this.jugador.aire = 1; mundo.consumo.limpiar(); mundo.ciclo.adelantar(); mundo.ui.aviso('Descansaste: vida completa', 'bien'); });
  }

  ocultar() { for (const c of this.casas) c.g.visible = c.pj.grupo.visible = false; }

  actualizar(dt) {
    this.t += dt;
    for (const c of this.casas) c.agua -= dt;
    const c = this.dentroDe;
    if (!c) return;
    if (c.saluda > 0) { c.saluda -= dt; c.pj.sentarse(dt, this.t); c.pj.brazos[1].rotation.x = -2.5 + Math.sin(this.t * 11) * 0.12; } else c.pj.sentarse(dt, this.t);
    c.giro = (c.giro ?? 0) + ((c.ventilador ? 26 : 0) - (c.giro ?? 0)) * Math.min(1, dt * 1.4); // arranca y se para poco a poco
    c.aspas.rotation.z += c.giro * dt;
    c.cabeza.rotation.y = -0.8 + (c.ventilador ? Math.sin(this.t * 0.6) * 0.5 : 0);
    const brilla = c.canal > 2 ? 0.05 : 0.75 + 0.25 * Math.sin(this.t * 3.7) * Math.sin(this.t * 1.9 + 1);
    c.tv.material.color.setHex(CANALES[c.canal] ?? 0x20242a).multiplyScalar(brilla);
  }
}
