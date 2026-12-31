import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Malla, MAT, ahorrarHuesos, damp, letrero, soloVisible, tono } from './utils.js';
import { esMovil } from './calidad.js';

/** En el teléfono los cuerpos llevan menos caras: a ese tamaño se ven igual. */
const CARAS = esMovil() ? 0.62 : 1;

export const PIELES = [0x8d5a3b, 0xa86f49, 0xc58a5f, 0x6e432c, 0xd7a27a];
export const CAMISAS = [0xe0ad3c, 0xb8402f, 0x2f7f8a, 0xf0e6d0, 0x3b4f8a, 0x6f9a4c, 0x222222, 0xd97b9a, 0xe8752e];
export const PANTALONES = [0x2f3b52, 0x4a4238, 0x23262b, 0x8a7a5c, 0x5b6c7d];

const pieza = (dibujar, padre, x, y, z, sombra = true) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const m = new Malla();
  dibujar(m);
  g.add(m.malla(MAT.color, sombra, 0.95));
  padre.add(g);
  return g;
};

const QUIETO = new THREE.Matrix4();
/** Funde las piezas del muñeco en una sola malla con huesos: se dibuja de un golpe en vez de once. */
function fundir(pj) {
  const huesos = [pj.torso, pj.cabeza, ...pj.brazos, ...pj.antebrazos, ...pj.piernas, ...pj.pantorrillas];
  const g = mergeGeometries(huesos.map((h, i) => {
    const m = h.children.find((c) => c.isMesh), b = m.geometry, n = b.attributes.position.count, cual = new Uint8Array(n * 4), peso = new Uint8Array(n * 4);
    for (let k = 0; k < n; k++) { cual[k * 4] = i; peso[k * 4] = 255; }
    h.remove(m);
    return b.setAttribute('skinIndex', new THREE.BufferAttribute(cual, 4)).setAttribute('skinWeight', new THREE.BufferAttribute(peso, 4, true));
  }));
  const malla = new THREE.SkinnedMesh(g, MAT.gente);
  malla.castShadow = malla.receiveShadow = true;
  malla.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.7);
  malla.bind(new THREE.Skeleton(huesos, huesos.map(() => QUIETO)), QUIETO);
  ahorrarHuesos(malla.skeleton);
  pj.grupo.add(malla);
  return malla;
}

/** Volumen vertical redondeado. cortes: [y, medio ancho, medio fondo, z] de abajo hacia arriba. */
function bulto(m, cortes, color, x = 0, n = 10, cuadrado = 0.8) {
  n = Math.max(6, Math.round(n * CARAS));
  const p = ([y, w, d, z = 0], i) => {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    return [x + Math.sign(c) * Math.abs(c) ** cuadrado * w, y, z + Math.sign(s) * Math.abs(s) ** cuadrado * d];
  };
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < cortes.length - 1; j++) m.quad(p(cortes[j], i + 1), p(cortes[j], i), p(cortes[j + 1], i), p(cortes[j + 1], i + 1), color);
    for (const [c, s] of [[cortes[0], 1], [cortes.at(-1), -1]]) { // tapas
      const o = [x, c[0], c[3] ?? 0], q = p(c, i), r = p(c, i + 1);
      if (s > 0) m.quad(o, q, r, o, color); else m.quad(o, r, q, o, color);
    }
  }
}
const claro = (c, f) => tono(c, f);

/** Poses de los gestos cortos: solo se arma la que hace falta. f y onda van de 0 a 1; q es un vaivén rápido. */
const GESTOS = {
  celebrar: (f, onda, q) => [-0.05, -2.75 + q * 0.3, -2.75 - q * 0.3, -0.3, -0.3, -0.15, -0.15, 0.3, 0.3, 0.3, 0.12, Math.abs(q) * 0.2 - 0.02],
  sacudir: (f, onda, q) => [-0.12, -2.7 + q * 0.35, -2.7 + q * 0.35, -0.2, -0.2, 0.1, -0.2, 0.1, 0.15, 0.05, 0.12, 0.02],
  recoger: (f, onda, q) => [0.95 * onda, -1.1 * onda, -1.1 * onda, -0.1, -0.1, -0.95 * onda, -0.55 * onda, 1.35 * onda, 1.15 * onda, 0.08, 0.08, -0.24 * onda],
  beber: (f, onda, q) => [-0.12 * onda, 0.05, -1.32 * onda, -0.15, -2.0 * onda, 0, 0, 0, 0, 0.09, 0.04, 0],
  oler: (f, onda, q) => [0.2 * onda, 0, -1.25 * onda, -0.15, -2.2 * onda, 0, 0, 0, 0, 0.06, 0.04, 0],
  lanzar: (f, onda, q) => (f < 0.45 ? [0.05, -2.3, -2.4, -1.1, -1.2, -0.4, -0.4, 0.8, 0.8, 0.02, 0.05, -0.12] : [-0.05, -2.8, -3.0, -0.1, -0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.16]),
  patear: (f, onda, q) => (f < 0.35 ? [0.05, -0.7, 0.6, -0.5, -0.5, -0.1, 0.8, 0.15, 1.3, 0.3, 0.05, -0.02] : [-0.15, 0.6, -0.8, -0.5, -0.5, 0.1, -1.15, 0.1, 0.1, 0.35, 0.05, 0]),
  entregar: (f, onda, q) => [0.08, 0, -1.3 * onda, -0.1, -0.35, 0, 0, 0, 0, 0.07, 0.03, 0],
  salvar: (f, onda, q) => [0.45 * onda, -1.1, -1.2, -0.2, -0.3, -1.45 * onda, -0.9 * onda, 1.5 * onda, 1.3 * onda, 0.25, 0.12, 0.05],
  rendirse: (f, onda, q) => [-0.04, -2.5, -2.5, -0.95, -0.95, 0, 0, 0.12, 0.12, 0.34, 0.05, -0.02],
  saludar: (f, onda, q) => [0, 0, -2.5, -0.12, -0.5 + q * 0.4, 0, 0, 0, 0, 0.16, 0.03, 0],
  recargar: (f, onda, q) => [0.1, -1.0, -1.0, -1.2 + q * 0.15, -0.9, 0, 0, 0.05, 0.05, -0.12, 0.05, 0],
};

/** Persona articulada (1,75 m, mira hacia +Z, origen en los pies). */
export class Personaje {
  constructor({ piel = 0xa86f49, camisa = 0xf0e6d0, pantalon = 0x2f3b52, gorra = null, casco = null, shorts = false, chaleco = null, pelo = 0x1d1613, falda = false, lentes = false, cadena = false, franja = null, zapatos = 0xe9e4da, largo = false, mujer = false } = {}) {
    this.grupo = soloVisible(new THREE.Group());
    this.cuerpo = new THREE.Group();
    this.grupo.add(this.cuerpo);
    this.fase = Math.random() * 6;
    const sombraPiel = claro(piel, 0.82), B = mujer ? 0.84 : 1, fino = (l) => (mujer ? l.map(([y, w, d, z]) => [y, w * B, d * B, z]) : l); // brazos más delgados

    this.torso = pieza((m) => {
      bulto(m, mujer ? [[-0.07, 0.162, 0.118], [0.0, 0.182, 0.126], [0.06, 0.168, 0.112]] : [[-0.07, 0.15, 0.105], [0.0, 0.17, 0.115], [0.06, 0.165, 0.11]], falda ? camisa : pantalon);
      bulto(m, mujer ? [[0.03, 0.172, 0.116], [0.15, 0.138, 0.098], [0.31, 0.17, 0.142, 0.018], [0.42, 0.184, 0.124, 0.006], [0.505, 0.182, 0.1], [0.55, 0.13, 0.08], [0.572, 0.075, 0.066]]
        : [[0.02, 0.172, 0.118], [0.14, 0.168, 0.112], [0.3, 0.198, 0.128, 0.008], [0.43, 0.224, 0.134, 0.006], [0.51, 0.222, 0.115], [0.55, 0.15, 0.085], [0.572, 0.08, 0.07]], camisa, 0, 12);
      if (franja) bulto(m, mujer ? [[0.27, 0.166, 0.138, 0.016], [0.36, 0.182, 0.138, 0.014]] : [[0.27, 0.196, 0.13, 0.008], [0.36, 0.214, 0.136, 0.008]], franja, 0, 12);
      if (!falda) bulto(m, [[0.012, 0.177, 0.123], [0.045, 0.176, 0.122]], 0x1c1714);
      m.caja(0.045, 0.035, 0.012, 0, 0.028, 0.125, 0xc9b26a); // hebilla
      bulto(m, [[0.53, 0.062, 0.06], [0.66, 0.055, 0.055, 0.004]], piel, 0, 8, 1);
      m.geo(new THREE.TorusGeometry(0.076, 0.014, 5, 12), claro(camisa, 0.78), 0, 0.557, 0.004, Math.PI / 2); // cuello
      if (cadena) m.geo(new THREE.TorusGeometry(0.088, 0.008, 4, 14), 0xe8c14a, 0, 0.53, 0.05, Math.PI / 2 + 0.75);
      if (chaleco) {
        bulto(m, [[0.06, 0.195, 0.142], [0.2, 0.198, 0.145], [0.4, 0.226, 0.158, 0.006], [0.5, 0.17, 0.14]], chaleco, 0, 12, 0.7);
        for (const s of [-1, 1]) m.caja(0.1, 0.12, 0.05, s * 0.09, 0.17, 0.165, 0x2a2c30).caja(0.1, 0.03, 0.055, s * 0.09, 0.225, 0.166, 0x3a3d43).caja(0.07, 0.07, 0.26, s * 0.12, 0.53, 0, chaleco);
        m.caja(0.4, 0.07, 0.27, 0, 0.0, 0, 0x101114).caja(0.07, 0.19, 0.13, -0.215, -0.09, 0.01, 0x0c0d0f); // correaje y pistolera
        m.caja(0.06, 0.13, 0.05, 0.14, 0.42, 0.17, 0x0f1012).cil(0.006, 0.006, 0.16, 0.16, 0.54, 0.17, 0x0f1012, 5); // radio
        m.caja(0.045, 0.055, 0.02, -0.11, 0.4, 0.172, 0xe0ad2c); // placa
      }
      if (falda) bulto(m, [[-0.34, 0.27, 0.23], [-0.15, 0.225, 0.18], [0.05, 0.168, 0.115]], camisa, 0, 12, 1);
    }, this.cuerpo, 0, 0.88, 0);

    // La cabeza va aparte para que mire hacia los lados
    this.cabeza = pieza((m) => {
      bulto(m, [[0.0, 0.055, 0.06, 0.03], [0.035, 0.088, 0.096, 0.018], [0.11, 0.106, 0.118, 0.006], [0.19, 0.11, 0.124], [0.25, 0.096, 0.108, -0.004], [0.285, 0.05, 0.06, -0.006]], piel, 0, 12, 0.9);
      m.caja(0.03, 0.05, 0.035, 0, 0.115, 0.128, piel, { rx: -0.25 }).caja(0.06, 0.014, 0.012, 0, 0.055, 0.112, 0x7c3b33).caja(0.05, 0.008, 0.012, 0, 0.044, 0.113, sombraPiel);
      for (const s of [-1, 1]) {
        m.caja(0.036, 0.02, 0.012, s * 0.046, 0.15, 0.112, 0xf4efe6).caja(0.017, 0.02, 0.014, s * 0.045, 0.15, 0.114, 0x1a1412).caja(0.046, 0.011, 0.016, s * 0.047, 0.178, 0.114, pelo);
        m.caja(0.02, 0.055, 0.035, s * 0.112, 0.135, 0, sombraPiel);
      }
      if (lentes) { for (const s of [-1, 1]) m.caja(0.062, 0.034, 0.012, s * 0.045, 0.15, 0.128, 0x14161a).caja(0.008, 0.012, 0.12, s * 0.112, 0.155, 0.06, 0x14161a); m.caja(0.03, 0.008, 0.012, 0, 0.158, 0.128, 0x14161a); }
      if (casco) {
        m.geo(new THREE.SphereGeometry(0.165, 14, 10), casco, 0, 0.15, -0.005, 0, 0, 0, 1, 1.06, 1.12);
        m.caja(0.235, 0.105, 0.06, 0, 0.145, 0.15, 0x1c2226).caja(0.2, 0.05, 0.06, 0, 0.035, 0.14, casco).caja(0.05, 0.02, 0.26, 0, 0.325, -0.01, claro(casco, 0.7));
      } else if (gorra) {
        bulto(m, [[0.085, 0.062, 0.03, -0.09], [0.13, 0.1, 0.05, -0.074], [0.2, 0.112, 0.07, -0.06]], pelo, 0, 12, 1);
        m.geo(new THREE.SphereGeometry(0.128, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), gorra, 0, 0.178, -0.004, 0, 0, 0, 1, 1.06, 1.08);
        bulto(m, [[0.158, 0.127, 0.137, -0.004], [0.182, 0.129, 0.139, -0.004]], claro(gorra, 0.85), 0, 14, 1);
        bulto(m, [[0.178, 0.098, 0.075, 0.155], [0.192, 0.1, 0.078, 0.15]], claro(gorra, 0.85), 0, 12, 0.75);
        m.geo(new THREE.SphereGeometry(0.013, 6, 4), claro(gorra, 0.8), 0, 0.318, -0.004);
        if (mujer) bulto(m, [[-0.2, 0.02, 0.018, -0.15], [-0.06, 0.05, 0.04, -0.165], [0.1, 0.05, 0.045, -0.15], [0.17, 0.03, 0.03, -0.125]], pelo, 0, 8, 1); // cola que sale por detrás de la gorra
      } else {
        m.geo(new THREE.SphereGeometry(0.133, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), pelo, 0, 0.18, -0.006, -0.26, 0, 0, 1, 1, 1.09);
        bulto(m, [[largo ? -0.12 : 0.07, 0.09, 0.05, -0.085], [0.2, 0.118, 0.07, -0.062]], pelo, 0, 10, 1);
        if (mujer) { // melena suelta: cae a los hombros por los lados
          bulto(m, [[-0.17, 0.1, 0.03, -0.12], [-0.02, 0.128, 0.05, -0.1], [0.14, 0.13, 0.075, -0.066]], pelo, 0, 10, 1);
          for (const s of [-1, 1]) bulto(m, [[-0.07, 0.018, 0.035, -0.03], [0.06, 0.024, 0.055, -0.02], [0.2, 0.022, 0.06, -0.01]], pelo, s * 0.116, 7, 1);
        } else if (largo) m.geo(new THREE.SphereGeometry(0.05, 8, 6), pelo, 0, 0.22, -0.15);
        if (mujer) for (const s of [-1, 1]) m.geo(new THREE.TorusGeometry(0.018, 0.004, 4, 8), 0xe8c14a, s * 0.128, 0.09, 0.02, 0, Math.PI / 2);
      }
      if (chaleco && gorra) m.caja(0.05, 0.05, 0.02, 0, 0.25, 0.125, 0xe0ad2c);
    }, this.torso, 0, 0.635, 0);

    this.brazos = [];
    this.antebrazos = [];
    this.piernas = [];
    this.pantorrillas = [];
    for (const s of [1, -1]) { // +X es la izquierda del personaje
      const b = pieza((m) => {
        m.geo(new THREE.SphereGeometry(0.074 * B, 10, 8), camisa, 0, -0.012, 0, 0, 0, 0, 1, 1.05, 1.08);
        bulto(m, fino([[mujer ? -0.12 : -0.2, 0.062, 0.067], [-0.1, 0.066, 0.072], [-0.02, 0.071, 0.078]]), camisa, 0, 10, 1);
        bulto(m, fino([[-0.29, 0.04, 0.043], [mujer ? -0.11 : -0.17, 0.049, 0.053]]), chaleco ? camisa : piel, 0, 8, 1);
      }, this.torso, s * (mujer ? 0.2 : 0.24), 0.485, 0, false);
      this.antebrazos.push(pieza((m) => {
        bulto(m, fino([[-0.25, 0.03, 0.033], [-0.1, 0.041, 0.044], [0.015, 0.041, 0.044]]), chaleco ? camisa : piel, 0, 8, 1);
        bulto(m, [[-0.35, 0.02, 0.036, 0.006], [-0.3, 0.028, 0.046, 0.004], [-0.245, 0.026, 0.034]], piel, 0, 8, 0.8);
        m.caja(0.022, 0.06, 0.024, -s * 0.026, -0.285, 0.036, piel, { rx: 0.35 }); // pulgar
        if (s > 0 && !chaleco) m.geo(new THREE.TorusGeometry(0.034, 0.009, 4, 10), 0x24282d, 0, -0.232, 0, Math.PI / 2).caja(0.012, 0.028, 0.03, 0.035, -0.232, 0, 0xc8ccd0);
      }, b, 0, -0.28, 0, false));
      this.brazos.push(b);
      const tela = falda ? piel : pantalon;
      const p = pieza((m) => {
        bulto(m, [[-0.43, 0.058, 0.062], [-0.2, 0.074, 0.084], [0.03, 0.086, 0.1]], tela, 0, 10, 0.9);
        if (shorts && !falda) bulto(m, [[-0.4, 0.078, 0.09], [-0.36, 0.08, 0.094]], claro(pantalon, 0.8), 0, 10, 0.9);
      }, this.cuerpo, s * 0.092, 0.86, 0);
      const bajo = shorts || falda ? piel : pantalon, calzado = chaleco ? 0x15161a : zapatos;
      this.pantorrillas.push(pieza((m) => {
        bulto(m, [[-0.35, bajo === piel ? 0.036 : 0.056, bajo === piel ? 0.04 : 0.062], [-0.14, 0.055, 0.064, -0.008], [0.02, 0.057, 0.061]], bajo, 0, 9, 0.95);
        if (bajo === piel) bulto(m, [[-0.36, 0.042, 0.046], [-0.29, 0.043, 0.047]], 0xf1efe9, 0, 8, 1); // media
        bulto(m, [[-0.415, 0.052, 0.13, 0.045], [-0.375, 0.05, 0.125, 0.043], [-0.335, 0.043, 0.07, 0.0]], calzado, 0, 10, 0.75);
        bulto(m, [[-0.43, 0.056, 0.137, 0.046], [-0.408, 0.055, 0.135, 0.046]], chaleco ? 0x0c0d0f : 0xf6f5f0, 0, 10, 0.75);
        for (const q of [0.06, 0.09]) m.caja(0.05, 0.008, 0.012, 0, -0.352 - (q - 0.06) * 0.6, q, 0x8d8a84);
      }, p, 0, -0.42, 0));
      this.piernas.push(p);
    }
    this.malla = fundir(this);
  }

  _ir(dt, v, k = 14) {
    // v: [torsoX, brazoIzqX, brazoDerX, codoIzq, codoDer, piernaIzq, piernaDer, rodillaIzq, rodillaDer, abrirBrazos, abrirPiernas, bajarCuerpo]
    // Cada articulación se escribe una sola vez: tocar un ángulo obliga a three a rehacer su giro completo
    const f = 1 - Math.exp(-k * dt), va = (r, x, z) => { r.set(r.x + (x - r.x) * f, r.y, r.z + (z - r.z) * f); };
    const T = this.torso.rotation, H = this.cabeza.rotation;
    T.x += (v[0] - T.x) * f;
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, A = this.antebrazos[i].rotation, Q = this.pantorrillas[i].rotation;
      va(this.brazos[i].rotation, v[1 + i], s * v[9]);
      va(this.piernas[i].rotation, v[5 + i], s * v[10]);
      if (i) va(A, v[4], this.cruza ?? 0); else A.x += (v[3] - A.x) * f; // la derecha lleva la mano al centro de la cara
      Q.x += (v[7 + i] - Q.x) * f;
    }
    this.cruza = 0;
    this.cuerpo.position.y += (v[11] - this.cuerpo.position.y) * f;
    H.set(damp(H.x, -v[0] * 0.75, 9, dt), damp(H.y, this.mira ?? 0, 7, dt), H.z);
  }

  /** Vuelve a la vertical sin saltos: así una pose se funde con la siguiente. */
  _erguir(dt, giro = 0, lado = 0) {
    const C = this.cuerpo.rotation, T = this.torso.rotation, f = 1 - Math.exp(-12 * dt);
    if (C.x || C.y || C.z) { const q = Math.abs(C.x) + Math.abs(C.y) + Math.abs(C.z) < 1e-4 ? 0 : 1 - f; C.set(C.x * q, C.y * q, C.z * q); }
    T.set(T.x, T.y + (giro - T.y) * f, T.z + (lado - T.z) * f);
  }

  /** vel en m/s: 0 = parado, ~1.5 caminando, >5 corriendo. */
  caminar(dt, vel, agarra = false) {
    const anda = Math.min(1, vel / 3), sw = Math.sin(this.fase);
    this._erguir(dt, agarra ? 0 : -sw * 0.1 * anda, agarra ? 0 : Math.cos(this.fase) * 0.025 * anda); // hombros contra la cadera
    if (agarra) { // corre con los brazos estirados para agarrar
      this.fase += dt * (4 + vel);
      const s = Math.sin(this.fase), a = Math.min(0.9, vel * 0.16), q = Math.cos(this.fase);
      return this._ir(dt, [0.28, -1.45, -1.35, -0.15, -0.25, -a * s, a * s, Math.max(0, q) * a * 1.4, Math.max(0, -q) * a * 1.4, 0.05, 0, 0]);
    }
    if (vel < 0.15) {
      this.fase += dt;
      const r = Math.sin(this.fase * 1.8) * 0.03;
      return this._ir(dt, [r * 0.5, r, -r, -0.12, -0.12, 0, 0, 0, 0, 0.07, 0.03, 0]);
    }
    // De caminar a correr hay un trecho intermedio: todo se mezcla con `c`
    const c = Math.min(1, Math.max(0, (vel - 2.9) / 2.4)), mz = (a, b) => a + (b - a) * c;
    this.fase += dt * mz(2.5 + vel * 2.3, 5 + vel * 0.95);
    const s = Math.sin(this.fase), a = mz(0.3 + Math.min(0.24, vel * 0.09), 0.95), q = Math.cos(this.fase);
    return this._ir(dt, [mz(0.05, 0.22), a * s, -a * s, mz(-0.3, -1.4), mz(-0.3, -1.4), -a * s, a * s,
      Math.max(0, q) * mz(0.8, 1.5), Math.max(0, -q) * mz(0.8, 1.5), 0.08, 0, Math.abs(q) * mz(0.025, 0.07)]);
  }

  /** Agachado: rodillas dobladas y pasos cortos. */
  agacharse(dt, vel, arma = false) {
    this._erguir(dt);
    this.fase += dt * (vel < 0.15 ? 0 : 3 + vel * 2.4);
    const s = Math.sin(this.fase), a = Math.min(0.42, vel * 0.22);
    this._ir(dt, [0.42, arma ? -1.75 : -0.5 + a * s, arma ? -1.85 : -0.5 - a * s, arma ? -0.12 : -0.8, arma ? -0.05 : -0.8, -1.35 - a * s, -0.75 + a * s, 1.75, 1.7, 0.1, 0.1, -0.36], 10);
    if (arma) { this.brazos[0].rotation.z = damp(this.brazos[0].rotation.z, -0.34, 14, dt); this.brazos[1].rotation.z = damp(this.brazos[1].rotation.z, 0.2, 14, dt); }
  }

  /** Gestos cortos; `f` va de 0 a 1. */
  gesto(dt, tipo, f) {
    const onda = Math.sin(f * Math.PI), q = Math.sin(f * Math.PI * 6);
    this._erguir(dt, 0, tipo === 'celebrar' ? q * 0.12 : 0);
    const P = GESTOS[tipo](f, onda, q);
    if (tipo === 'beber' || tipo === 'oler') this.cruza = 0.75 * onda;
    this._ir(dt, P, tipo === 'lanzar' || tipo === 'patear' || tipo === 'salvar' ? 20 : 12);
  }

  /** Sentado en una silla de 45 cm; de vez en cuando se toma un trago o gesticula. */
  sentarse(dt, t = 0, bebe = false) {
    this._erguir(dt);
    const u = (t * 0.13 + this.fase) % 1, trago = bebe && u < 0.18 ? Math.sin((u / 0.18) * Math.PI) : 0, habla = Math.sin(t * 2.1 + this.fase) * 0.12;
    this.cruza = trago * 0.75;
    this._ir(dt, [0.02 - trago * 0.1, -0.55 + habla, -0.6 - trago * 0.5, -0.75, -0.9 - trago * 1.1, -1.5, -1.5, 1.5, 1.45, 0.12, 0.12, -0.36], 9);
  }

  /** Saca una de FIERROS ('pistola', 'fusil'…), o guarda el arma con null. */
  armar(arma) {
    if (this.arma === arma || !this.armas) return;
    if (this.arma) this.armas[this.arma].visible = false;
    this.arma = arma;
    if (arma) (this.armas[arma] ?? fierro(this, arma)).visible = true;
  }

  /** Avanza con el arma arriba; `vel` como en caminar(). */
  apuntar(dt, vel, alza = 0) {
    this._erguir(dt);
    this.fase += dt * (vel < 0.15 ? 0 : 4 + vel);
    const s = Math.sin(this.fase), q = Math.cos(this.fase), a = Math.min(0.85, vel * 0.15), t = 0.06 - alza * 0.35, u = alza * 0.65;
    this._ir(dt, [t, -1.42 - t - u, -1.5 - t - u, -0.12, -0.03, -a * s - (a ? 0 : 0.22), a * s + (a ? 0 : 0.2), Math.max(0, q) * a * 1.4 + 0.1, Math.max(0, -q) * a * 1.4 + 0.1, a, 0.05, -0.03]);
    // Las dos manos se juntan en la empuñadura
    this.brazos[0].rotation.z = damp(this.brazos[0].rotation.z, -0.34, 30, dt);
    this.brazos[1].rotation.z = damp(this.brazos[1].rotation.z, 0.2, 30, dt);
  }

  /** Sentado en una moto. pedal: ángulo de la biela, solo en bicicleta. Con `tiro` (radianes desde el frente) apunta hacia allá con una mano. */
  montar(dt, inclinado = 0.18, pedal = null) {
    const q = this.tiro ?? null;
    this._erguir(dt, q === null ? 0 : Math.max(-1.9, Math.min(1.9, q)));
    if (q !== null) { this._ir(dt, [inclinado * 0.5, this.atras ? -0.5 : -0.9, -1.52, -0.5, -0.03, -1.15, -1.15, 1.35, 1.35, 0.12, 0.24, 0], 18); return; }
    if (this.atras) { this._ir(dt, [inclinado * 0.8, -0.85, -0.85, -0.6, -0.6, -1.2, -1.2, 1.3, 1.3, 0.12, 0.3, 0]); return; } // de parrillero: agarrado del que maneja
    if (pedal !== null) {
      const p = Math.sin(pedal) * 0.38;
      this._ir(dt, [0.32, -1.25, -1.25, -0.25, -0.25, -0.95 + p, -0.95 - p, 1.2 - p * 0.9, 1.2 + p * 0.9, 0.1, 0.03, 0]);
      return;
    }
    this._ir(dt, [inclinado, -1.0 - inclinado, -1.0 - inclinado, -0.35, -0.35, -1.15, -1.15, 1.35, 1.35, 0.16, 0.24, 0]);
  }

  /** De pie y agarrado en la tolva de una pick-up; con `tiro` apunta hacia allá. */
  enTolva(dt) {
    const q = this.tiro ?? null;
    this._erguir(dt, 0);
    if (q !== null) this.cuerpo.rotation.y = q;
    this.fase += dt;
    const b = Math.sin(this.fase * 3.1) * 0.05;
    this._ir(dt, q === null ? [0.2 + b, -0.95, -0.95, -0.5, -0.5, -0.5, -0.25, 0.75, 0.6, 0.35, 0.16, -0.1] : [0.06, -1.42, -1.5, -0.12, -0.03, -0.5, -0.1, 0.75, 0.5, 0, 0.16, -0.1]);
    if (q === null) return;
    this.brazos[0].rotation.z = damp(this.brazos[0].rotation.z, -0.34, 30, dt);
    this.brazos[1].rotation.z = damp(this.brazos[1].rotation.z, 0.2, 30, dt);
  }

  /** estilo 0..3, pulso = fase del compás en negras. */
  bailar(dt, pulso, estilo) {
    const b = pulso * Math.PI, s = Math.sin(b), c = Math.abs(Math.sin(b)), m = Math.sin(b / 2);
    this.torso.rotation.z = damp(this.torso.rotation.z, s * 0.13, 20, dt);
    this.torso.rotation.y = damp(this.torso.rotation.y, m * 0.35, 12, dt);
    if (estilo === 0) this._ir(dt, [0.1, -2.5 + c * 0.5, -2.5 + (1 - c) * 0.5, -0.6, -0.6, -0.3 * c, -0.3 * (1 - c), 0.55 * c, 0.55 * (1 - c), 0.25, 0.1, -c * 0.07]);
    else if (estilo === 1) this._ir(dt, [0.38, -0.7 + s * 0.4, -0.7 - s * 0.4, -1.4, -1.4, -0.75, -0.75, 1.0, 1.0, 0.3, 0.2, -0.11 - c * 0.07]);
    else if (estilo === 2) this._ir(dt, [0.04, -0.6 - c * 0.5, -2.7 + c * 0.35, -1.5, -0.3, s * 0.25, -s * 0.25, 0.3, 0.3, 0.15, 0.08, -c * 0.05]);
    else this._ir(dt, [0.02, -0.12, -0.75 - c * 0.1, -0.2, -1.0, 0, 0.05, 0.05, 0.1, 0.08, 0.05, -c * 0.02]); // el que está con su trago
  }

  caido(dt) {
    this.cuerpo.rotation.x = damp(this.cuerpo.rotation.x, -Math.PI / 2, 9, dt);
    this._ir(dt, [0, -0.6, 0.4, -0.3, -0.2, -0.2, 0.15, 0.3, 0.1, 0.7, 0.15, 0.13]);
  }
}

const UNIFORME = { camisa: 0x1a2747, pantalon: 0x141d36, chaleco: 0x15161a, gorra: 0x141d36 };

/** Quien juega: 'h' o 'm', de civil o de uniforme. `s` (una semilla) le cambia la ropa a los demás jugadores para que no salgan todos iguales. */
export function persona(genero, poli = false, s = null) {
  const m = genero === 'm', n = s ?? 0, de = (l, q) => l[(n >> q) % l.length], piel = s === null ? (m ? 0xb9805a : 0xa86f49) : de(PIELES, 0);
  const pj = poli ? new Personaje({ ...UNIFORME, piel, mujer: m, pelo: 0x2c1c14 })
    : m ? new Personaje({ mujer: true, piel, camisa: s === null ? 0xe0486f : de([0xe0486f, 0x2f7f8a, 0xe8752e, 0x7a4fb0], 3), pantalon: de([0x35507c, 0x23262b, 0x4a4238], 5), pelo: de([0x2c1c14, 0x1d1613, 0x5a3620], 7), cadena: true, zapatos: 0xf4f3ee })
      : s === null ? new Personaje({ piel, camisa: 0xf2e9d3, pantalon: 0x2f3b52, gorra: 0xb8261d, cadena: true, franja: 0xb8261d, zapatos: 0xf4f3ee })
        : new Personaje({ piel, camisa: 0xf0e6d0, pantalon: de([0x2f3b52, 0x4a4238, 0x23262b], 3), gorra: de([0x222222, 0x2f7f8a, 0xe0ad3c], 5), cadena: !!(n & 64), franja: de([0x2f7f8a, 0x3b4f8a, 0x6f9a4c, 0xe8752e], 7), zapatos: 0xf4f3ee });
  if (poli) insignia(pj);
  ponerArmas(pj);
  pj.trago = ponerTrago(pj);
  pj.trago.visible = false;
  return pj;
}

function insignia(pj) {
  const espalda = letrero('POLICARABOBO', 0.36, 0.07, { fondo: null, tinta: '#ffd76a' });
  espalda.position.set(0, 0.36, -0.156);
  espalda.rotation.y = Math.PI;
  pj.torso.add(espalda);
}

/** Oficial de PoliCarabobo: uniforme azul marino, chaleco negro y gorra (o casco si va en moto). */
export function oficial(r, enMoto = false) {
  const pj = new Personaje({ ...UNIFORME, piel: r.de(PIELES), ...(enMoto && { casco: 0xf1efe8, gorra: null }) });
  insignia(pj);
  ponerArmas(pj);
  return pj;
}

/** Cómo se ve cada arma: el cañón sigue la línea del antebrazo (hacia -Y). */
const FIERROS = {
  // Glock: corredera, armazón, guardamonte, cañón y miras
  pistola: (m) => {
    m.caja(0.03, 0.2, 0.032, 0, -0.075, 0.068, 0x23262a).caja(0.031, 0.17, 0.026, 0, -0.06, 0.04, 0x141517);
    m.caja(0.032, 0.05, 0.12, 0, 0.008, -0.012, 0x141517, { rx: -0.14 }).caja(0.034, 0.052, 0.02, 0, 0.018, -0.078, 0x1d1f22, { rx: -0.14 });
    m.caja(0.008, 0.055, 0.008, 0, -0.065, 0.005, 0x141517).caja(0.008, 0.008, 0.03, 0, -0.04, 0.02, 0x2d3034).cil(0.008, 0.008, 0.02, 0, -0.18, 0.068, 0x050506, 8);
    for (const y of [-0.165, 0.012]) m.caja(0.008, 0.012, 0.01, 0, y, 0.089, 0xe9e9e4);
    for (let k = 0; k < 4; k++) m.caja(0.032, 0.004, 0.028, 0, 0.005 - k * 0.01, 0.068, 0x0e0f11);
  },
  // .38: tambor, cañón corto y cacha de madera
  revolver: (m) => m.cil(0.012, 0.012, 0.15, 0, -0.14, 0.066, 0x8d9299, 8).caja(0.014, 0.13, 0.014, 0, -0.13, 0.048, 0x7b8087).cil(0.025, 0.025, 0.05, 0, -0.045, 0.058, 0x9aa0a7, 8)
    .caja(0.026, 0.09, 0.05, 0, -0.03, 0.05, 0x6f747b).caja(0.03, 0.045, 0.11, 0, 0.022, -0.012, 0x6b3d1c, { rx: -0.25 }).caja(0.008, 0.05, 0.008, 0, -0.045, 0.004, 0x6f747b).caja(0.006, 0.014, 0.012, 0, -0.205, 0.08, 0xe9e9e4).caja(0.01, 0.02, 0.02, 0, 0.022, 0.08, 0x6f747b),
  // Uzi: cajón corto con el cargador saliendo por la empuñadura
  uzi: (m) => m.caja(0.044, 0.27, 0.06, 0, -0.08, 0.056, 0x1c1e21).cil(0.011, 0.011, 0.08, 0, -0.25, 0.058, 0x0d0e10, 8).caja(0.034, 0.05, 0.12, 0, -0.03, -0.02, 0x141517).caja(0.026, 0.036, 0.15, 0, -0.03, -0.12, 0x2a2d31)
    .caja(0.012, 0.03, 0.016, 0, -0.1, 0.094, 0x3a3e44).caja(0.036, 0.02, 0.05, 0, 0.065, 0.05, 0x33373c).caja(0.008, 0.012, 0.018, 0, -0.2, 0.094, 0xe9e9e4),
  // Escopeta de bomba: madera adelante y atrás
  escopeta: (m) => m.cil(0.015, 0.015, 0.52, 0, -0.36, 0.066, 0x1d1f23, 8).cil(0.013, 0.013, 0.4, 0, -0.32, 0.036, 0x25282c, 8).caja(0.044, 0.15, 0.05, 0, -0.27, 0.036, 0x7a4a22).caja(0.042, 0.2, 0.07, 0, -0.02, 0.05, 0x24272b)
    .caja(0.036, 0.26, 0.075, 0, 0.2, 0.022, 0x6b3d1c, { rx: 0.12 }).caja(0.034, 0.05, 0.09, 0, 0.03, -0.012, 0x6b3d1c).caja(0.008, 0.01, 0.012, 0, -0.61, 0.086, 0xe8c14a),
  fusil: (m) => m.caja(0.05, 0.42, 0.075, 0, -0.1, 0.05, 0x1b1d20).caja(0.022, 0.32, 0.022, 0, -0.44, 0.06, 0x2a2d31).caja(0.045, 0.26, 0.09, 0, 0.22, 0.03, 0x17181b).caja(0.036, 0.07, 0.2, 0, -0.14, -0.08, 0x101113)
    .caja(0.054, 0.2, 0.05, 0, -0.26, 0.055, 0x24272b).caja(0.012, 0.012, 0.04, 0, -0.56, 0.085, 0x101113).caja(0.03, 0.08, 0.03, 0, 0.0, 0.1, 0x101113),
};
const moldes = {}; // la forma de cada arma es la misma en todas las manos
/** Las armas de `pj` se arman la primera vez que las saca. */
export function ponerArmas(pj) { pj.armas = {}; }
function fierro(pj, k) {
  const g = new THREE.Group();
  g.position.set(0, -0.33, 0.03);
  if (!moldes[k]) { const m = new Malla(); FIERROS[k](m); moldes[k] = m.malla(MAT.color, false, 0.95); }
  g.add(moldes[k].clone());
  pj.antebrazos[1].add(g);
  return pj.armas[k] = g;
}

/** Botella o vaso en la mano. */
export function ponerTrago(pj) {
  const g = pieza((m) => m.cil(0.026, 0.026, 0.12, 0, 0, 0, 0x6b3d17, 10).cil(0.011, 0.024, 0.06, 0, 0.09, 0, 0x6b3d17, 10).cil(0.012, 0.012, 0.012, 0, 0.115, 0, 0xe8c14a, 8).cil(0.0268, 0.0268, 0.05, 0, 0, 0, 0xf4f1e8, 10), pj.antebrazos[1], 0, -0.33, 0.05, false);
  g.rotation.x = 1.35; // el pico apunta hacia adelante: queda parada con el codo doblado y va a la boca al empinarla
  return g;
}

/** Vecino al azar. */
export function vecino(r, extra = {}) {
  const falda = r() < 0.22;
  return new Personaje({
    piel: r.de(PIELES), camisa: r.de(CAMISAS), pantalon: r.de(PANTALONES), falda, shorts: r() < 0.4,
    gorra: !falda && r() < 0.4 ? r.de(CAMISAS) : null, pelo: r.de([0x1d1613, 0x2c1c14, 0x4a2f1d]), largo: falda || r() < 0.15,
    lentes: r() < 0.18, cadena: r() < 0.2, franja: r() < 0.3 ? r.de(CAMISAS) : null, zapatos: r.de([0xe9e4da, 0x2a2c30, 0xb8402f, 0x2f6da8]), ...extra,
  });
}

/** Niño o niña del barrio: más bajito y de cabeza proporcionalmente más grande. */
export function peque(r) {
  const pj = vecino(r, { falda: false, shorts: true, lentes: false, cadena: false });
  pj.grupo.scale.setScalar(r.entre(0.62, 0.74));
  pj.cabeza.scale.setScalar(1.28);
  return pj;
}
