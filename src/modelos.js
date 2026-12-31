import * as THREE from 'three';
import { Malla, MAT, tono, superficie, letrero } from './utils.js';

// Modelos low-poly de motos y carros. Origen en el piso, a mitad de los ejes; adelante es +Z, izquierda +X.
// Referencias visuales: public/referencias/vehiculos/

export const NEGRO = 0x1d1d1f;
const CAUCHO = 0x18171a, CROMO = 0xc9ccd0, MOTOR = 0x85888d, OSCURO = 0x33353a, VIDRIO = 0x1b262d, AMBAR = 0xf0912c, ROJO = 0xc41f1a;
const PI = Math.PI;

// ───────────────────────── Ruedas ─────────────────────────
/** estilo: 'aleacion' (5 brazos) | 'rayos' | 'taco' (rayos con caucho de enduro). */
function ruedaMoto(r, ancho, rin, estilo) {
  const m = new Malla(), taco = estilo === 'taco', R = taco ? r - 0.018 : r;
  m.geo(new THREE.TorusGeometry(R - ancho / 2, ancho / 2, 6, 20), CAUCHO, 0, 0, 0, 0, PI / 2);
  if (taco) {
    for (let i = 0; i < 20; i++) {
      for (const s of [-1, 1]) {
        const a = ((i + (s > 0 ? 0.5 : 0)) / 20) * PI * 2, q = R - 0.012;
        m.caja(ancho * 0.42, 0.05, 0.055, s * ancho * 0.24, Math.cos(a) * q, Math.sin(a) * q, 0x232226, { rx: a, rz: -s * 0.35 });
      }
    }
  }
  const ri = r - ancho * 1.02;
  m.geo(new THREE.TorusGeometry(ri, 0.017, 4, 20), rin, 0, 0, 0, 0, PI / 2);
  if (estilo === 'aleacion') {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2;
      m.barra([0, Math.cos(a) * 0.04, Math.sin(a) * 0.04], [0, Math.cos(a + 0.12) * ri, Math.sin(a + 0.12) * ri], 0.036, rin);
    }
  } else {
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * PI * 2, s = i % 2 ? 1 : -1, b = a + (i % 4 < 2 ? 0.3 : -0.3);
      m.barra([s * 0.045, Math.cos(b) * 0.05, Math.sin(b) * 0.05], [0, Math.cos(a) * ri, Math.sin(a) * ri], 0.007, 0xd9dbdd);
    }
  }
  m.cil(0.05, 0.05, 0.12, 0, 0, 0, MOTOR, 8, 0, 0, PI / 2);
  m.cil(r * 0.42, r * 0.42, 0.008, 0.062, 0, 0, 0xa6a9ad, 14, 0, 0, PI / 2); // disco de freno
  m.cil(r * 0.27, r * 0.27, 0.012, 0.062, 0, 0, 0x4b4d52, 10, 0, 0, PI / 2);
  return m.malla(MAT.color, true, 0.62);
}

function ruedaCarro(r, ancho, rin, brazos) {
  const m = new Malla(), z = PI / 2;
  m.cil(r, r, ancho, 0, 0, 0, CAUCHO, 22, 0, 0, z);
  m.cil(r * 0.72, r * 0.72, ancho + 0.008, 0, 0, 0, tono(rin, 0.42), 18, 0, 0, z);
  for (const s of [-1, 1]) {
    const x = s * (ancho / 2 + 0.006);
    m.geo(new THREE.TorusGeometry(r * 0.69, 0.016, 4, 18), rin, x, 0, 0, 0, PI / 2);
    for (let i = 0; i < brazos; i++) {
      const a = (i / brazos) * PI * 2;
      m.caja(0.016, r * 0.6, brazos > 6 ? 0.036 : 0.066, x, Math.cos(a) * r * 0.38, Math.sin(a) * r * 0.38, rin, { rx: a });
    }
    m.cil(r * 0.17, r * 0.17, 0.02, x, 0, 0, rin, 10, 0, 0, z);
  }
  return m.malla(MAT.color, true, 0.62);
}

/** Guardafango: arco de láminas sobre la rueda. Ángulos en grados desde +Z hacia arriba. */
function guardafango(m, cy, cz, R, a0, a1, ancho, color, n = 7) {
  const rad = PI / 180, p = (a, q) => [cz + Math.cos(a) * q, cy + Math.sin(a) * q];
  for (let i = 0; i < n; i++) {
    const a = (a0 + ((a1 - a0) * i) / n) * rad, b = (a0 + ((a1 - a0) * (i + 1)) / n) * rad;
    const [z0, y0] = p(a, R), [z1, y1] = p(b, R), l = Math.hypot(z1 - z0, y1 - y0) + 0.012;
    const punta = i === 0 || i === n - 1 ? 0.8 : 1;
    m.caja(ancho * punta, 0.014, l, 0, (y0 + y1) / 2, (z0 + z1) / 2, color, { rx: -Math.atan2(y1 - y0, z1 - z0) });
    for (const s of [-1, 1]) m.caja(0.012, 0.045, l, (s * ancho * punta) / 2, (y0 + y1) / 2 - Math.sin((a + b) / 2) * 0.02, (z0 + z1) / 2 - Math.cos((a + b) / 2) * 0.02, color, { rx: -Math.atan2(y1 - y0, z1 - z0) });
  }
}

/** Fuelle de goma de la horquilla: aros entre dos puntos. */
function fuelle(m, a, b, r, n = 6) {
  for (let i = 0; i < n; i++) {
    const p = (t) => a.map((v, k) => v + (b[k] - v) * t);
    m.tubo(p(i / n), p((i + 0.62) / n), r, r, 0x232427, 7).tubo(p((i + 0.55) / n), p((i + 1) / n), r * 0.76, r * 0.76, 0x151517, 7);
  }
}

function amortiguador(m, a, b, color) {
  m.tubo(a, b, 0.016, 0.016, CROMO, 6);
  for (let i = 1; i < 7; i++) {
    const t = i / 8, p = a.map((v, k) => v + (b[k] - v) * t), q = a.map((v, k) => v + (b[k] - v) * (t + 0.06));
    m.tubo(p, q, 0.034, 0.034, color, 7);
  }
}

/** Motor monocilíndrico: cárter con tapas redondas y cilindro con aletas. */
function monocilindro(m, y, z, k, tapa) {
  m.caja(0.2 * k, 0.2 * k, 0.32 * k, 0, y, z, OSCURO);
  for (const s of [-1, 1]) {
    m.cil(0.1 * k, 0.1 * k, 0.05, s * 0.115 * k, y, z + 0.05 * k, tapa, 12, 0, 0, PI / 2);
    m.cil(0.075 * k, 0.075 * k, 0.045, s * 0.11 * k, y + 0.01, z - 0.1 * k, tapa, 10, 0, 0, PI / 2);
  }
  m.caja(0.12 * k, 0.26 * k, 0.13 * k, 0, y + 0.18 * k, z + 0.085 * k, OSCURO, { rx: 0.22 });
  for (let i = 0; i < 6; i++) m.caja((i % 2 ? 0.13 : 0.17) * k, 0.03 * k, (i % 2 ? 0.14 : 0.19) * k, 0, y + (0.12 + i * 0.03) * k, z + (0.07 + i * 0.008) * k, i % 2 ? OSCURO : MOTOR, { rx: 0.22 });
  m.caja(0.14 * k, 0.07 * k, 0.17 * k, 0, y + 0.32 * k, z + 0.12 * k, tapa, { rx: 0.22 });
}

/** Ensambla cuerpo, tren delantero que gira y ruedas. */
function armarMoto({ eje, rd, rt, ancho, rin, rueda, manubrio: [my, mz], cuerpo, frente }) {
  const m = new Malla(), f = new Malla(), l = new Malla(), zt = -eje / 2, dz = eje / 2 - mz;
  cuerpo(m, zt);
  const giro = new THREE.Group();
  giro.position.set(0, 0, mz);
  frente(f, l, dz, my);
  giro.add(f.malla(MAT.color), l.malla(MAT.luz, false));
  const rf = ruedaMoto(rd, ancho * 0.88, rin, rueda), rr = ruedaMoto(rt, ancho, rin, rueda);
  rf.position.set(0, rd, dz);
  rr.position.set(0, rt, zt);
  giro.add(rf);
  const g = new THREE.Group();
  g.add(m.malla(MAT.color, true, 0.62), giro, rr);
  return {
    g, giros: [giro], ruedas: [[rf, rd], [rr, rt]],
    apoyos: [{ o: rf, y: rd, x: 0, z: eje / 2 }, { o: rr, y: rt, x: 0, z: zt }],
  };
}

function manubrio(f, my, ancho, alto, espejo) {
  for (const s of [-1, 1]) {
    f.tubo([s * 0.03, my - 0.05, 0], [s * 0.15, my + alto, -0.02], 0.014, 0.014, NEGRO, 6);
    f.tubo([s * 0.15, my + alto, -0.02], [s * ancho, my + alto - 0.02, -0.13], 0.014, 0.014, NEGRO, 6);
    f.tubo([s * (ancho - 0.11), my + alto - 0.012, -0.095], [s * (ancho + 0.02), my + alto - 0.024, -0.14], 0.022, 0.022, 0x101010, 7);
    f.tubo([s * 0.2, my + alto, -0.04], [s * 0.29, my + alto + 0.21, -0.01], 0.008, 0.008, NEGRO, 5);
    if (espejo === 'redondo') f.cil(0.062, 0.062, 0.022, s * 0.3, my + alto + 0.25, -0.01, 0x202226, 10, PI / 2).cil(0.05, 0.05, 0.004, s * 0.3, my + alto + 0.25, -0.024, 0x9fb4bd, 10, PI / 2);
    else f.caja(0.11, 0.085, 0.025, s * 0.3, my + alto + 0.24, -0.01, 0x202226).caja(0.092, 0.068, 0.004, s * 0.3, my + alto + 0.24, -0.025, 0x9fb4bd);
  }
}

function direccionales(m, y, z, x) {
  for (const s of [-1, 1]) m.tubo([s * 0.05, y, z], [s * x, y, z], 0.009, 0.009, NEGRO, 5).geo(new THREE.IcosahedronGeometry(0.032, 0), AMBAR, s * (x + 0.02), y, z);
}

// ───────────────────────── Motos de calle / trabajo (Bera SBR, EK Xpress) ─────────────────────────
/** rack: color de la parrilla de carga grande; tapa: color de las tapas laterales y del guardafango. */
export function motoCalle(col, estilo, { rack = NEGRO, tapa = col } = {}) {
  const ek = estilo === 'ek';
  const tanque = [
    [-0.13, [[0.07, 0.69], [0.1, 0.73], [0.075, 0.79], [0, 0.81]]],
    [-0.02, [[0.1, 0.67], [0.14, 0.74], [0.11, 0.84], [0, 0.88]]],
    [0.12, [[0.11, 0.66], [ek ? 0.155 : 0.165, 0.76], [0.125, ek ? 0.875 : 0.89], [0, ek ? 0.915 : 0.94]]],
    [0.27, [[0.1, 0.68], [ek ? 0.155 : 0.15, 0.78], [0.115, 0.885], [0, 0.92]]],
    [0.36, [[0.075, 0.73], [0.115, 0.79], [0.085, 0.865], [0, 0.89]]],
    [0.4, [[0.04, 0.76], [0.06, 0.8], [0.045, 0.84], [0, 0.85]]],
  ];
  const st = superficie(tanque);
  return armarMoto({
    eje: 1.32, rd: 0.305, rt: 0.3, ancho: 0.1, rin: ek ? CROMO : 0x222327, rueda: ek ? 'rayos' : 'aleacion', manubrio: [1.0, 0.36],
    cuerpo(m, zt) {
      // Chasis, basculante y amortiguadores dobles
      m.tubo([0, 0.8, 0.36], [0, 0.32, 0.3], 0.022, 0.022, NEGRO).tubo([0, 0.7, 0.3], [0, 0.66, -0.6], 0.022, 0.022, NEGRO).tubo([0, 0.68, -0.12], [0, 0.26, -0.12], 0.026, 0.026, NEGRO);
      for (const s of [-1, 1]) {
        m.barra([s * 0.085, 0.3, zt], [s * 0.085, 0.33, -0.1], 0.04, NEGRO);
        amortiguador(m, [s * 0.115, 0.33, zt + 0.02], [s * 0.11, 0.69, zt + 0.14], ek ? 0x2a2b2e : 0x2a5f9c);
        m.tubo([s * 0.1, 0.27, 0.02], [s * 0.25, 0.27, 0.02], 0.016, 0.02, 0x141414);
      }
      monocilindro(m, 0.35, 0.1, 1, ek ? 0x3a3c40 : 0xb9bcc0);
      m.loft(tanque, col);
      m.cil(0.032, 0.036, 0.022, 0, ek ? 0.925 : 0.945, 0.14, CROMO, 9); // tapa de gasolina
      for (const s of [-1, 1]) {
        // Calcomanía del tanque
        if (ek) {
          m.parche(st.k, -0.02, 0.33, [0.7, 0.85], [1.75, 1.95], 0xf4f1ea, s, 0.005);
          m.parche(st.k, 0.1, 0.34, [0.75, 0.88], [1.2, 1.38], 0xf4f1ea, s, 0.005);
        } else {
          m.parche(st.k, -0.03, 0.31, [0.75, 1.15], [1.3, 1.95], 0x15161a, s, 0.005);
          m.parche(st.k, 0.02, 0.3, [1.18, 1.26], [1.95, 2.07], 0xf08a24, s, 0.007);
          m.parche(st.k, -0.03, 0.2, [0.55, 0.65], [0.72, 0.82], 0xe9edf2, s, 0.007);
        }
        // Tapa lateral
        m.hexa([-0.4, -0.06, 0.018], [-0.46, -0.04, 0.018], [0.52, 0.47], [0.69, 0.66], tapa, s * 0.115);
        m.hexa([-0.38, -0.14, 0.006], [-0.41, -0.12, 0.006], [0.575, 0.54], [0.625, 0.6], ek ? 0xf4f1ea : 0x15161a, s * 0.136);
      }
      // Asiento corrido: bajo para el piloto, un poco más alto para el parrillero
      m.loft([
        [-0.74, [[0.08, 0.75], [0.11, 0.79], [0.09, 0.84], [0, 0.85]]],
        [-0.62, [[0.1, 0.71], [0.135, 0.76], [0.115, 0.845], [0, 0.86]]],
        [-0.42, [[0.1, 0.7], [0.14, 0.75], [0.12, 0.825], [0, 0.84]]],
        [-0.3, [[0.1, 0.69], [0.14, 0.74], [0.12, 0.795], [0, 0.81]]],
        [-0.1, [[0.08, 0.7], [0.115, 0.74], [0.09, 0.795], [0, 0.81]]],
      ], NEGRO);
      guardafango(m, 0.3, zt, 0.37, 55, 172, 0.13, ek ? 0x1a1a1c : tapa, 8);
      // Parrilla trasera
      const y = ek ? 0.86 : 0.85, zf = zt - (ek ? 0.42 : 0.3);
      for (const s of [-1, 1]) {
        m.tubo([s * 0.15, y - 0.06, -0.42], [s * 0.15, y, -0.7], 0.013, 0.013, rack, 6).tubo([s * 0.15, y, -0.7], [s * 0.11, y + 0.02, zf], 0.013, 0.013, rack, 6);
        m.tubo([s * 0.14, y - 0.01, zf + 0.12], [s * 0.1, 0.66, -0.56], 0.011, 0.011, NEGRO, 6);
        m.tubo([s * 0.05, y + 0.005, -0.74], [s * 0.05, y + 0.02, zf], 0.01, 0.01, NEGRO, 5);
      }
      for (const z of [-0.76, (zf - 0.76) / 2, zf]) m.tubo([-0.13, y + 0.01, z], [0.13, y + 0.01, z], 0.012, 0.012, rack, 6);
      if (rack !== NEGRO) { // la parrilla de reparto: más ancha, con su plancha
        for (const s of [-1, 1]) m.tubo([s * 0.17, y + 0.03, -0.58], [s * 0.17, y + 0.05, zf - 0.1], 0.014, 0.014, rack, 6);
        for (let k = 0; k < 5; k++) m.barra([-0.17, y + 0.04, -0.6 + (k * (zf + 0.5)) / 4], [0.17, y + 0.04, -0.6 + (k * (zf + 0.5)) / 4], 0.018, rack);
      }
      // Cola: stop, portaplaca y placa
      m.caja(0.13, 0.085, 0.07, 0, 0.74, zt - 0.17, ROJO).caja(0.13, 0.03, 0.072, 0, 0.7, zt - 0.17, 0xe9e4d2);
      m.barra([0, 0.7, zt - 0.14], [0, 0.44, zt - 0.36], 0.05, NEGRO).caja(0.18, 0.12, 0.012, 0, 0.53, zt - 0.34, 0xe9e4d2, { rx: 0.65 });
      direccionales(m, 0.7, zt - 0.15, 0.15);
      // Escape lateral derecho: codo desde el cilindro y silenciador largo
      const e = ek ? 0x222226 : 0x5b5458;
      m.tubo([-0.05, 0.56, 0.24], [-0.09, 0.4, 0.33], 0.02, 0.02, e).tubo([-0.09, 0.4, 0.33], [-0.13, 0.24, 0.24], 0.02, 0.02, e).tubo([-0.13, 0.24, 0.24], [-0.15, 0.22, -0.12], 0.02, 0.024, e);
      m.tubo([-0.15, 0.22, -0.12], [-0.165, 0.27, -0.4], 0.026, 0.05, e, 9).tubo([-0.165, 0.27, -0.4], [-0.175, 0.35, zt - 0.27], 0.05, ek ? 0.062 : 0.055, e, 9);
      if (!ek) m.tubo([-0.168, 0.29, -0.5], [-0.172, 0.325, -0.72], 0.054, 0.056, 0xb8b9bb, 9);
      m.tubo([0.1, 0.24, 0.0], [0.17, 0.03, -0.06], 0.012, 0.014, NEGRO, 5); // pata
    },
    frente(f, l, dz, my) {
      for (const s of [-1, 1]) {
        const x = s * 0.085, p = (t) => [x, 0.305 + (my - 0.36) * t, dz * (1 - t * 0.93)];
        f.tubo(p(0), p(0.5), 0.025, 0.025, ek ? CROMO : 0x3a3c40).tubo(p(0.45), p(1), 0.018, 0.018, CROMO);
        if (!ek) fuelle(f, p(0.45), p(0.75), 0.03, 5);
      }
      f.caja(0.23, 0.04, 0.07, 0, my - 0.07, 0.03, NEGRO).caja(0.21, 0.035, 0.06, 0, my - 0.24, 0.09, NEGRO);
      guardafango(f, 0.305, dz, 0.355, 38, 168, 0.12, col, 8);
      if (ek) guardafango(f, 0.305, dz, 0.363, 70, 120, 0.035, 0xf4f1ea, 4);
      // Faro redondo y relojes
      f.tubo([0, my - 0.12, 0.06], [0, my - 0.13, 0.19], 0.06, 0.1, ek ? NEGRO : CROMO, 12);
      l.cil(0.088, 0.088, 0.012, 0, my - 0.13, 0.196, 0xfff0c4, 12, PI / 2);
      for (const s of ek ? [-0.055, 0.055] : [0]) f.cil(ek ? 0.045 : 0.062, 0.04, 0.05, s, my + 0.0, 0.08, 0x151517, 10, 0.7).cil(ek ? 0.037 : 0.052, 0.037, 0.006, s, my + 0.022, 0.062, 0xe8e6de, 10, 0.7);
      direccionales(f, my - 0.19, 0.09, 0.15);
      manubrio(f, my, 0.36, 0.09, ek ? 'gota' : 'redondo');
    },
  });
}

// ───────────────────────── Motos altas (KLR trail, DR enduro). La usa también la policía. ─────────────────────────
export function motoAlta(col, trail) {
  const claro = !trail, panel = trail ? 0x26282c : col;
  const tanque = [
    [-0.13, [[0.07, 0.8], [0.1, 0.84], [0.07, 0.9], [0, 0.92]]],
    [0.02, [[0.11, 0.77], [0.15, 0.86], [0.11, 0.98], [0, 1.02]]],
    [0.18, [[0.12, 0.76], [trail ? 0.18 : 0.155, 0.88], [0.13, 1.05], [0, 1.1]]],
    [0.32, [[0.11, 0.79], [trail ? 0.17 : 0.14, 0.9], [0.11, 1.07], [0, 1.12]]],
    [0.42, [[0.06, 0.88], [0.09, 0.95], [0.06, 1.05], [0, 1.08]]],
  ];
  return armarMoto({
    eje: 1.5, rd: 0.395, rt: 0.35, ancho: 0.13, rin: trail ? 0x1c1d20 : 0xbfc2c6, rueda: 'taco', manubrio: [1.2, 0.42],
    cuerpo(m, zt) {
      // Chasis alto, basculante largo y monoamortiguador
      m.tubo([0, 1.0, 0.4], [0, 0.42, 0.36], 0.028, 0.028, NEGRO).tubo([0, 0.86, 0.3], [0, 0.88, -0.7], 0.024, 0.024, NEGRO).tubo([0, 0.86, -0.14], [0, 0.4, -0.14], 0.032, 0.032, NEGRO);
      for (const s of [-1, 1]) {
        m.barra([s * 0.095, 0.35, zt], [s * 0.095, 0.44, -0.12], 0.05, trail ? 0x2a2b2e : 0xaeb1b5);
        m.tubo([s * 0.09, 0.62, -0.16], [s * 0.1, 0.88, -0.72], 0.018, 0.018, NEGRO);
        m.tubo([s * 0.11, 0.4, -0.02], [s * 0.27, 0.4, -0.02], 0.018, 0.022, 0x141414);
      }
      amortiguador(m, [0, 0.42, -0.3], [0, 0.78, -0.2], trail ? 0x2a2b2e : 0xd8b23a);
      monocilindro(m, 0.48, 0.12, 1.2, trail ? 0x3c3e43 : 0xaeb1b5);
      m.loft(tanque, trail ? col : NEGRO);
      for (const s of [-1, 1]) {
        // Aletas del radiador que bajan desde el tanque
        m.hexa([0.14, 0.44, 0.018], [0.06, 0.56, 0.02], [trail ? 0.6 : 0.78, trail ? 0.68 : 0.8], [0.98, 1.05], col, s * 0.18);
        if (trail) {
          m.hexa([0.2, 0.42, 0.008], [0.22, 0.47, 0.008], [0.62, 0.68], [0.71, 0.75], 0xb9bcc0, s * 0.196);
          m.hexa([0.0, 0.3, 0.012], [-0.02, 0.26, 0.012], [0.88, 0.93], [0.95, 1.0], 0x2b2d31, s * 0.168);
        } else {
          m.hexa([0.12, 0.44, 0.006], [0.14, 0.47, 0.006], [0.88, 0.9], [0.93, 0.95], 0x2b6fd0, s * 0.203);
          m.hexa([0.2, 0.36, 0.006], [0.23, 0.42, 0.006], [0.955, 0.965], [0.985, 1.0], NEGRO, s * 0.203);
        }
        // Panel lateral trasero
        m.hexa([-0.66, -0.12, 0.016], [-0.78, -0.14, 0.018], [0.68, 0.62], [0.9, 0.85], panel, s * 0.135);
      }
      // Asiento corrido con escalón
      m.loft([
        [-0.8, [[0.08, 0.92], [0.11, 0.955], [0.09, 1.0], [0, 1.01]]],
        [-0.5, [[0.1, 0.89], [0.135, 0.935], [0.115, 0.995], [0, 1.01]]],
        [-0.28, [[0.09, 0.86], [0.125, 0.905], [0.105, 0.96], [0, 0.975]]],
        [-0.02, [[0.07, 0.86], [0.1, 0.91], [0.08, 0.985], [0, 1.0]]],
      ], NEGRO);
      m.hexa([zt - 0.34, -0.42, 0.075, 0.1], [zt - 0.36, -0.42, 0.075, 0.1], [0.86, 0.82], [0.9, 0.9], trail ? 0x1f2023 : col); // cola
      if (trail) m.caja(0.26, 0.022, 0.34, 0, 0.99, zt - 0.2, 0xb4b7ba).caja(0.2, 0.05, 0.26, 0, 0.955, zt - 0.2, NEGRO); // parrilla de aluminio
      else for (const s of [-1, 1]) m.tubo([s * 0.12, 0.95, -0.72], [s * 0.1, 0.99, zt - 0.28], 0.013, 0.013, NEGRO, 6);
      m.caja(0.11, 0.075, 0.05, 0, 0.87, zt - 0.36, ROJO);
      m.barra([0, 0.86, zt - 0.33], [0, 0.6, zt - 0.44], 0.05, NEGRO).caja(0.18, 0.12, 0.012, 0, 0.66, zt - 0.44, 0xe9e4d2, { rx: 0.4 });
      direccionales(m, 0.83, zt - 0.32, 0.16);
      // Escape alto por la derecha
      const e = trail ? 0x4c4f54 : 0xb9bcc0;
      m.tubo([-0.05, 0.78, 0.28], [-0.12, 0.6, 0.4], 0.024, 0.024, 0x6f665c).tubo([-0.12, 0.6, 0.4], [-0.17, 0.5, 0.28], 0.024, 0.024, 0x6f665c).tubo([-0.17, 0.5, 0.28], [-0.17, 0.62, -0.22], 0.024, 0.028, 0x6f665c);
      m.tubo([-0.17, 0.62, -0.22], [-0.19, 0.76, -0.48], 0.03, 0.062, e, 9).tubo([-0.19, 0.76, -0.48], [-0.2, 0.86, zt - 0.24], 0.062, 0.066, e, 9).tubo([-0.2, 0.86, zt - 0.24], [-0.2, 0.866, zt - 0.27], 0.05, 0.03, NEGRO, 9);
      m.hexa([-0.1, 0.38, 0.11], [-0.12, 0.44, 0.13], [0.3, 0.36], [0.36, 0.52], trail ? 0x26282c : 0x9c9fa4); // pechera
      m.tubo([0.12, 0.4, -0.06], [0.21, 0.03, -0.12], 0.014, 0.016, NEGRO, 5);
    },
    frente(f, l, dz, my) {
      for (const s of [-1, 1]) {
        // Horquilla larga: botella abajo, fuelle de goma arriba
        const x = s * 0.1, p = (t) => [x, 0.395 + (my - 0.44) * t, dz * (1 - t * 0.94)];
        f.tubo(p(-0.04), p(0.46), 0.032, 0.03, trail ? 0x4a4d52 : 0xc9a55a, 8).tubo(p(0.4), p(1.02), 0.022, 0.022, CROMO);
        fuelle(f, p(0.4), p(0.86), 0.042, 8);
      }
      f.caja(0.27, 0.045, 0.08, 0, my - 0.07, 0.03, NEGRO).caja(0.26, 0.045, 0.08, 0, my - 0.21, 0.08, NEGRO);
      // Guardafango alto, separado de la rueda
      f.loft([
        [dz - 0.34, [[0.07, 0.87], [0.085, 0.885], [0, 0.91]]],
        [dz - 0.05, [[0.075, 0.9], [0.095, 0.915], [0, 0.95]]],
        [dz + 0.2, [[0.06, 0.875], [0.08, 0.89], [0, 0.925]]],
        [dz + 0.43, [[0.025, 0.79], [0.035, 0.8], [0, 0.82]]],
      ], trail ? 0x2b2d31 : col);
      if (trail) {
        // Careta con cúpula transparente
        f.loft([
          [-0.04, [[0.13, my - 0.2], [0.17, my - 0.08], [0.13, my + 0.06], [0, my + 0.08]]],
          [0.1, [[0.11, my - 0.24], [0.15, my - 0.12], [0.11, my + 0.03], [0, my + 0.06]]],
          [0.22, [[0.06, my - 0.22], [0.09, my - 0.15], [0.065, my - 0.05], [0, my - 0.02]]],
        ], col);
        f.hexa([0.1, 0.14, 0.12, 0.08], [-0.04, -0.02, 0.085, 0.06], my + 0.03, my + 0.34, 0x9fb9c2);
        f.barra([-0.09, my + 0.33, -0.03], [0.09, my + 0.33, -0.03], 0.012, 0x6f8790);
        l.hexa([0.2, 0.236, 0.075, 0.06], [0.17, 0.215, 0.085, 0.07], my - 0.2, my - 0.08, 0xfff4d6);
        for (const s of [-1, 1]) f.geo(new THREE.IcosahedronGeometry(0.034, 0), 0xdfe4e6, s * 0.17, my + 0.06, 0.06);
      } else {
        // Careta portanúmero con faro cuadrado
        f.hexa([0.1, 0.17, 0.115, 0.1], [0.0, 0.09, 0.135, 0.12], my - 0.28, my + 0.1, col);
        l.caja(0.14, 0.12, 0.02, 0, my - 0.14, 0.158, 0xfff4d6, { rx: -0.2 });
        f.caja(0.165, 0.145, 0.015, 0, my - 0.14, 0.15, NEGRO, { rx: -0.2 });
        direccionales(f, my - 0.1, 0.08, 0.17);
      }
      for (const s of [-1, 1]) f.hexa([-0.12, -0.02, 0.1, 0.085], [-0.1, -0.01, 0.085, 0.07], my - 0.01, my + 0.13, claro ? col : 0x232427, s * 0.34); // cubremanos
      manubrio(f, my, 0.4, 0.07, 'cuadrado');
    },
  });
}

// ───────────────────────── Carros ─────────────────────────
export function armarCarro({ eje, r, via, rin, brazos, color, carroceria, luces }) {
  const m = new Malla(), l = new Malla(), g = new THREE.Group();
  carroceria(m);
  luces(l);
  for (const z of [eje / 2, -eje / 2]) {
    // Hueco del guardafango: solo la mitad de arriba, con su ceja del color del carro
    m.geo(new THREE.CylinderGeometry(r + 0.055, r + 0.055, via * 2 + 0.225, 14, 1, false, 0, PI), 0x101012, 0, r + 0.02, z, 0, 0, PI / 2);
    for (const s of [-1, 1]) m.geo(new THREE.TorusGeometry(r + 0.075, 0.026, 5, 12, PI), color, s * (via + 0.1), r + 0.02, z, 0, PI / 2);
  }
  g.add(m.malla(MAT.color, true, 0.62), l.malla(MAT.luz, false));
  const giros = [], ruedas = [], apoyos = [];
  for (const z of [eje / 2, -eje / 2]) {
    for (const s of [-1, 1]) {
      const w = ruedaCarro(r, 0.2, rin, brazos), p = new THREE.Group();
      p.position.set(s * (via + 0.022), r, z);
      p.add(w);
      g.add(p);
      if (z > 0) giros.push(p);
      ruedas.push([w, r]);
      apoyos.push({ o: p, y: r, x: s * via, z });
    }
  }
  return { g, giros, ruedas, apoyos };
}

/** Vidrios, techo abombado y parales. zb/zt = [atrás, adelante] en la base y en el techo. */
export function cabina(m, color, zb, zt, aB, aT, y0, y1, pilarB, vidrio, espejo) {
  m.hexa([zb[0], zb[1], aB], [zt[0], zt[1], aT], y0, y1, vidrio);
  const c = (z, k) => [z, [[aT * k + 0.012, y1 - 0.035], [aT * k + 0.02, y1 + 0.005], [aT * k * 0.72, y1 + 0.045 * k], [0, y1 + 0.06 * k]]];
  m.loft([c(zt[0] - 0.09, 0.95), c(zt[0] + 0.12, 1), c((zt[0] + zt[1]) / 2, 1.02), c(zt[1] - 0.12, 1), c(zt[1] + 0.06, 0.95)], color);
  for (const s of [-1, 1]) {
    m.barra([s * aB, y0, zb[1]], [s * aT, y1, zt[1]], 0.06, color);
    // Paral trasero ancho
    const q = [[s * (aB + 0.012), y0, zb[0] - 0.02], [s * (aB + 0.012), y0, zb[0] + 0.3], [s * (aT + 0.014), y1, zt[0] + 0.1], [s * (aT + 0.014), y1, zt[0] - 0.05]];
    if (s > 0) m.quad(q[1], q[0], q[3], q[2], color); else m.quad(q[0], q[1], q[2], q[3], color);
    m.barra([s * aB * 0.985, y0, zb[0]], [s * aT * 0.985, y1, zt[0] - 0.02], 0.06, color);
    m.barra([s * (aB + 0.004), y0, pilarB], [s * (aT + 0.004), y1, pilarB - 0.02], 0.06, NEGRO);
    m.hexa([zb[1] - 0.42, zb[1] - 0.3, 0.085], [zb[1] - 0.41, zb[1] - 0.32, 0.075], y0 + 0.05, y0 + 0.17, espejo, s * (aB + 0.12)); // retrovisor
  }
}

function lineasPuertas(m, sup, cortes, y0, y1, color, manilla, yM) {
  for (const s of [-1, 1]) {
    for (const z of cortes) m.parche(sup.y, z - 0.007, z + 0.007, [y0, y1], [y0, y1], tono(color, 0.42), s, 0.004, 1, 5);
    for (const z of cortes.slice(0, 2)) m.parche(sup.y, z - 0.98 + 0.1, z - 0.98 + 0.25, [yM, yM + 0.035], [yM, yM + 0.035], manilla, s, 0.022, 2, 1);
  }
}

/** Aveo sedán: corto, alto y redondeado; parrilla cromada grande y faros en gota. */
export function carroAveo(col) {
  const cuerpo = [
    [-1.98, [[0.66, 0.3], [0.74, 0.46], [0.75, 0.7], [0.69, 0.93], [0.54, 1.01], [0, 1.04]]],
    [-1.8, [[0.75, 0.22], [0.81, 0.45], [0.82, 0.74], [0.77, 0.97], [0.61, 1.05], [0, 1.08]]],
    [-1.25, [[0.77, 0.2], [0.83, 0.45], [0.84, 0.74], [0.79, 0.95], [0.68, 1.02], [0, 1.04]]],
    [0, [[0.77, 0.2], [0.83, 0.45], [0.835, 0.72], [0.79, 0.89], [0.71, 0.93], [0, 0.94]]],
    [0.95, [[0.77, 0.2], [0.83, 0.45], [0.83, 0.71], [0.77, 0.88], [0.68, 0.95], [0, 0.99]]],
    [1.5, [[0.76, 0.2], [0.82, 0.44], [0.805, 0.67], [0.73, 0.82], [0.6, 0.9], [0, 0.94]]],
    [1.83, [[0.69, 0.2], [0.76, 0.41], [0.74, 0.61], [0.65, 0.74], [0.51, 0.81], [0, 0.85]]],
    [2.02, [[0.5, 0.23], [0.58, 0.38], [0.57, 0.54], [0.5, 0.65], [0.39, 0.71], [0, 0.74]]],
  ];
  const sup = superficie(cuerpo);
  return armarCarro({
    eje: 2.48, r: 0.315, via: 0.735, rin: 0xc3c6c9, brazos: 9, color: col,
    carroceria(m) {
      m.loft(cuerpo, col);
      cabina(m, col, [-1.52, 1.1], [-0.88, 0.16], 0.745, 0.57, 0.9, 1.42, -0.3, VIDRIO, col);
      lineasPuertas(m, sup, [0.7, -0.3, -1.0], 0.3, 0.88, col, CROMO, 0.8);
      for (const s of [-1, 1]) {
        m.parche(sup.y, -0.85, 0.85, [0.21, 0.3], [0.21, 0.3], tono(col, 0.86), s, 0.03, 4, 2); // faldón
        m.parche(sup.k, 1.86, 2.0, [0.25, 0.95], [0.25, 0.95], 0x17181a, s, 0.01); // hueco del antiniebla
        m.geo(new THREE.IcosahedronGeometry(0.05, 0), 0xe6e8e6, s * 0.6, 0.31, 1.95);
      }
      // Parrilla: marco cromado, barra al medio y corbatín
      m.hexa([2.0, 2.05, 0.37], [1.98, 2.035, 0.43], 0.5, 0.72, CROMO).hexa([2.0, 2.06, 0.335], [1.98, 2.045, 0.395], 0.525, 0.7, NEGRO);
      m.caja(0.78, 0.04, 0.02, 0, 0.615, 2.06, CROMO).caja(0.15, 0.05, 0.025, 0, 0.615, 2.072, 0xd9a92e).caja(0.06, 0.08, 0.025, 0, 0.615, 2.072, 0xd9a92e);
      m.caja(0.86, 0.11, 0.03, 0, 0.31, 2.02, NEGRO).caja(1.02, 0.035, 0.05, 0, 0.225, 2.02, tono(col, 0.8));
      m.caja(0.34, 0.11, 0.012, 0, 0.42, 2.035, 0xe9e4d2);
      m.loft([[-2.0, [[0.6, 1.1], [0.62, 1.125], [0, 1.14]]], [-1.86, [[0.62, 1.1], [0.64, 1.115], [0, 1.13]]]], col); // alerón
      for (const s of [-0.45, 0.45]) m.caja(0.05, 0.08, 0.06, s, 1.08, -1.9, col);
      m.caja(0.42, 0.13, 0.012, 0, 0.72, -1.985, 0xe9e4d2).caja(1.2, 0.05, 0.03, 0, 0.42, -1.985, tono(col, 0.75));
      m.tubo([-0.45, 0.24, -1.8], [-0.45, 0.24, -2.02], 0.03, 0.03, CROMO);
    },
    luces(l) {
      for (const s of [-1, 1]) {
        l.parche(sup.k, 1.4, 2.01, [2.28, 2.96], [1.86, 3.54], 0x2b3036, s, 0.009);
        l.parche(sup.k, 1.45, 2.0, [2.35, 2.9], [1.95, 3.45], 0xd3dde2, s, 0.014);
        l.parche(sup.k, 1.45, 1.66, [2.38, 2.86], [2.25, 3.0], AMBAR, s, 0.018, 3);
        for (const [z, k] of [[1.86, 2.75], [1.75, 2.62]]) { const [x, y] = sup.k(z, k); l.geo(new THREE.IcosahedronGeometry(0.052, 1), 0xffffff, s * x, y, z + 0.004); }
        l.parche(sup.k, -1.975, -1.72, [2.05, 3.5], [2.3, 3.0], ROJO, s, 0.014);
        l.caja(0.2, 0.26, 0.02, s * 0.6, 0.82, -1.985, ROJO).caja(0.12, 0.07, 0.024, s * 0.6, 0.76, -1.987, 0xf4c39a);
        l.parche(sup.y, 0.83, 0.89, [0.66, 0.69], [0.66, 0.69], 0xf6ead2, s, 0.012, 1, 1);
      }
    },
  });
}

/** Corolla: sedán largo y bajo, capó caído, faros rasgados hacia atrás y parrilla de barras. */
export function carroCorolla(col, { vidrio = VIDRIO, rin = 0xd5d8da, extra } = {}) {
  const cuerpo = [
    [-2.2, [[0.66, 0.3], [0.74, 0.45], [0.755, 0.68], [0.7, 0.87], [0.56, 0.945], [0, 0.97]]],
    [-2.0, [[0.76, 0.2], [0.815, 0.42], [0.828, 0.68], [0.775, 0.9], [0.62, 0.98], [0, 1.005]]],
    [-1.3, [[0.79, 0.19], [0.843, 0.42], [0.847, 0.68], [0.795, 0.88], [0.69, 0.95], [0, 0.97]]],
    [0, [[0.79, 0.19], [0.845, 0.42], [0.843, 0.66], [0.8, 0.83], [0.73, 0.87], [0, 0.88]]],
    [0.95, [[0.79, 0.19], [0.843, 0.42], [0.837, 0.66], [0.775, 0.83], [0.69, 0.89], [0, 0.92]]],
    [1.55, [[0.78, 0.19], [0.83, 0.42], [0.812, 0.64], [0.73, 0.77], [0.6, 0.845], [0, 0.875]]],
    [1.95, [[0.7, 0.19], [0.765, 0.4], [0.74, 0.58], [0.64, 0.69], [0.5, 0.755], [0, 0.785]]],
    [2.2, [[0.47, 0.22], [0.56, 0.36], [0.54, 0.51], [0.46, 0.6], [0.35, 0.65], [0, 0.675]]],
  ];
  const sup = superficie(cuerpo);
  return armarCarro({
    eje: 2.55, r: 0.32, via: 0.745, rin, brazos: 5, color: col,
    carroceria(m) {
      m.loft(cuerpo, col);
      cabina(m, col, [-1.56, 1.12], [-0.86, 0.14], 0.765, 0.58, 0.84, 1.385, -0.28, vidrio, extra ? col : CROMO);
      lineasPuertas(m, sup, [0.76, -0.28, -1.04], 0.28, 0.82, col, extra ? tono(col, 0.75) : CROMO, 0.75);
      // Parrilla en V: tres barras cromadas y emblema
      m.hexa([2.18, 2.215, 0.33], [2.14, 2.2, 0.44], 0.47, 0.64, NEGRO);
      for (const [y, w] of [[0.49, 0.66], [0.55, 0.76], [0.61, 0.84]]) m.caja(w, 0.017, 0.02, 0, y, 2.22, CROMO);
      // Emblema de óvalos sobre fondo oscuro
      m.cil(0.062, 0.062, 0.02, 0, 0.55, 2.222, NEGRO, 14, PI / 2);
      for (const [y, a, b] of [[0.55, 1.35, 0.95], [0.55, 0.5, 0.9], [0.573, 0.95, 0.42]]) m.geo(new THREE.TorusGeometry(0.05, 0.009, 4, 14), 0xeef0f2, 0, y, 2.238, 0, 0, 0, a, b, 1);
      m.hexa([2.14, 2.21, 0.36], [2.14, 2.21, 0.42], 0.24, 0.35, NEGRO).caja(0.34, 0.11, 0.012, 0, 0.39, 2.215, 0xe9e4d2);
      for (const s of [-1, 1]) {
        m.parche(sup.k, 1.98, 2.16, [0.25, 0.85], [0.3, 0.85], 0x17181a, s, 0.01);
        m.geo(new THREE.IcosahedronGeometry(0.045, 0), 0xe6e8e6, s * 0.6, 0.3, 2.09);
        m.parche(sup.y, -0.88, 0.88, [0.2, 0.27], [0.2, 0.27], tono(col, 0.86), s, 0.022, 4, 2);
      }
      m.caja(0.42, 0.13, 0.012, 0, 0.62, -2.205, 0xe9e4d2).caja(0.7, 0.03, 0.02, 0, 0.73, -2.21, extra ? tono(col, 0.8) : CROMO).caja(1.2, 0.05, 0.03, 0, 0.4, -2.205, tono(col, 0.75));
      m.tubo([-0.5, 0.23, -2.0], [-0.5, 0.23, -2.24], 0.03, 0.03, CROMO);
      extra?.(m, sup);
    },
    luces(l) {
      for (const s of [-1, 1]) {
        // Faro rasgado: angosto atrás, abierto adelante, con doble pupila y ámbar abajo
        l.parche(sup.k, 1.44, 2.18, [2.48, 2.98], [1.86, 3.6], 0x2b3036, s, 0.009, 10);
        l.parche(sup.k, 1.53, 2.165, [2.56, 2.92], [1.97, 3.46], 0xc4d3dc, s, 0.014, 10);
        l.parche(sup.k, 1.6, 2.02, [2.42, 2.55], [1.98, 2.3], AMBAR, s, 0.018, 6, 1);
        for (const [z, k, r] of [[2.05, 2.85, 0.058], [1.9, 2.78, 0.05]]) { const [x, y] = sup.k(z, k); l.geo(new THREE.IcosahedronGeometry(r, 1), 0xffffff, s * x, y, z + 0.004); }
        l.parche(sup.k, -2.19, -1.86, [2.1, 3.6], [2.4, 3.1], ROJO, s, 0.014);
        l.caja(0.26, 0.2, 0.02, s * 0.56, 0.77, -2.205, ROJO).caja(0.12, 0.08, 0.024, s * 0.5, 0.74, -2.207, 0xf4c39a);
      }
    },
  });
}

// ───────────────────────── Transporte y aseo ─────────────────────────
export const cartel = (texto, w, h, op, x, y, z, ry = 0) => { const t = letrero(texto, w, h, op); t.position.set(x, y, z); t.rotation.y = ry; return t; };

/** Encava de ruta: caja larga con franjas, ventanas corridas y letrero. */
export function autobus(col) {
  const L = 3.95, A = 1.12;
  const p = armarCarro({
    eje: 4.5, r: 0.46, via: 0.98, rin: 0xb9bcc0, brazos: 6, color: tono(col, 0.8),
    carroceria(m) {
      const perfil = (k) => [[A * 0.94, 0.42], [A, 0.6], [A, 1.45], [A * 0.97, 2.45 * k + 0.12], [A * 0.8, 2.72 * k], [0, 2.8 * k]];
      m.loft([[-L, perfil(0.985)], [-L + 0.25, perfil(1)], [L - 0.5, perfil(1)], [L - 0.08, perfil(0.985)], [L, perfil(0.96)]], 0xf3f1ea);
      for (const s of [-1, 1]) {
        m.caja(0.02, 0.3, L * 2 - 0.3, s * (A + 0.008), 0.82, 0, col).caja(0.02, 0.09, L * 2 - 0.3, s * (A + 0.008), 1.06, 0, 0xf0b429).caja(0.02, 0.07, L * 2 - 0.3, s * (A + 0.008), 1.18, 0, col);
        for (let i = 0; i < 6; i++) m.caja(0.03, 0.78, 1.02, s * (A - 0.002), 1.84, -3.1 + i * 1.13, VIDRIO).caja(0.04, 0.04, 1.02, s * A, 1.84, -3.1 + i * 1.13, CROMO);
        m.barra([s * (A + 0.02), 1.9, L - 0.2], [s * (A + 0.3), 2.1, L + 0.1], 0.04, NEGRO).caja(0.07, 0.42, 0.2, s * (A + 0.32), 1.95, L + 0.1, NEGRO);
      }
      m.caja(0.05, 1.75, 0.85, -A, 1.35, L - 0.72, 0x3a4248).caja(0.06, 1.75, 0.05, -A - 0.01, 1.35, L - 0.72, CROMO); // puerta
      m.caja(1.95, 1.0, 0.05, 0, 1.75, L + 0.0, VIDRIO).caja(0.05, 1, 0.06, 0, 1.75, L + 0.01, 0x2a2c30).caja(1.7, 0.7, 0.04, 0, 1.9, -L, VIDRIO);
      m.caja(2.2, 0.24, 0.16, 0, 0.5, L + 0.04, 0x3a3c40).caja(2.2, 0.24, 0.14, 0, 0.5, -L - 0.03, 0x3a3c40).caja(1.1, 0.22, 0.04, 0, 0.86, L + 0.03, NEGRO);
      m.caja(1.5, 0.16, 2.6, 0, 2.84, -0.6, 0xd6d3ca).caja(0.42, 0.13, 0.02, 0, 0.5, L + 0.13, 0xe9e4d2);
    },
    luces(l) {
      for (const s of [-1, 1]) l.cil(0.13, 0.13, 0.05, s * 0.82, 0.84, L + 0.03, 0xe8eef0, 14, PI / 2).caja(0.13, 0.1, 0.04, s * 0.82, 1.04, L + 0.02, AMBAR).caja(0.16, 0.34, 0.04, s * 0.92, 0.9, -L - 0.01, ROJO);
    },
  });
  p.g.add(cartel('SANTA CRUZ - CENTRO', 1.9, 0.3, { fondo: '#14181c', tinta: '#ffb52e' }, 0, 2.48, L + 0.04));
  for (const s of [-1, 1]) p.g.add(cartel('RUTA 7  PUERTO CABELLO', 3, 0.24, { fondo: null, tinta: '#ffffff' }, s * (A + 0.025), 0.83, -0.6, (s * PI) / 2));
  return p;
}

/** Camión compactador del aseo urbano. */
export function camionAseo() {
  const V = 0x2f8f57, p = armarCarro({
    eje: 3.9, r: 0.48, via: 0.98, rin: 0xd8d5cc, brazos: 5, color: 0x24282b,
    carroceria(m) {
      m.caja(1.5, 0.22, 6.6, 0, 0.62, -0.1, 0x2a2c30);
      m.loft([[1.75, [[1.02, 0.62], [1.08, 0.9], [1.08, 1.5], [1.0, 2.2], [0.8, 2.36], [0, 2.4]]], [2.95, [[1.02, 0.62], [1.08, 0.9], [1.06, 1.5], [0.96, 2.2], [0.78, 2.34], [0, 2.38]]], [3.4, [[0.98, 0.62], [1.04, 0.9], [1.0, 1.4], [0.82, 1.5], [0.6, 1.53], [0, 1.55]]]], 0xf1efe8);
      m.hexa([3.02, 3.3, 0.92], [2.9, 2.98, 0.86], 1.52, 2.2, VIDRIO);
      for (const s of [-1, 1]) m.caja(0.03, 0.55, 0.8, s * 1.05, 1.78, 2.4, VIDRIO).caja(0.03, 0.18, 1.5, s * 1.09, 1.1, 2.5, V).barra([s * 1.05, 2, 3], [s * 1.3, 2, 3.1], 0.04, NEGRO).caja(0.06, 0.4, 0.18, s * 1.32, 1.9, 3.1, NEGRO);
      m.loft([[-2.7, [[1.1, 0.75], [1.16, 1], [1.16, 2.3], [1.05, 2.65], [0, 2.75]]], [1.6, [[1.1, 0.75], [1.16, 1], [1.16, 2.3], [1.05, 2.65], [0, 2.75]]]], V);
      for (const z of [-2.2, -1.2, -0.2, 0.8]) for (const s of [-1, 1]) m.caja(0.06, 1.6, 0.1, s * 1.17, 1.65, z, tono(V, 0.8));
      m.loft([[-3.55, [[1.02, 0.7], [1.06, 0.9], [1.06, 1.35], [0.9, 1.4], [0, 1.42]]], [-2.7, [[1.1, 0.7], [1.14, 1], [1.14, 2.3], [1.0, 2.6], [0, 2.68]]]], tono(V, 0.88));
      m.caja(1.8, 0.75, 0.1, 0, 1.55, -3.2, 0x14181a, { rx: -0.55 }).caja(2.1, 0.08, 0.5, 0, 0.5, -3.65, 0xd8a927);
      for (const s of [-1, 1]) m.tubo([s * 0.95, 0.9, -3.6], [s * 0.95, 2.1, -3.2], 0.025, 0.025, 0xd8a927);
      m.caja(2.1, 0.26, 0.16, 0, 0.62, 3.45, 0x3a3c40).caja(1.2, 0.3, 0.04, 0, 1.12, 3.42, NEGRO);
    },
    luces(l) {
      for (const s of [-1, 1]) l.cil(0.12, 0.12, 0.05, s * 0.78, 1.08, 3.42, 0xe8eef0, 14, PI / 2).caja(0.2, 0.12, 0.04, s * 0.9, 0.62, -3.6, ROJO);
      l.cil(0.09, 0.11, 0.14, 0, 2.47, 2.4, AMBAR, 10);
    },
  });
  for (const s of [-1, 1]) p.g.add(cartel('ASEO URBANO', 2.8, 0.42, { fondo: null, tinta: '#ffffff' }, s * 1.21, 1.9, -0.7, (s * PI) / 2));
  return p;
}

/** Bicicleta de paseo. */
export function bicicleta(col) {
  const g = new THREE.Group(), m = new Malla(), r = 0.33, e = 0.52, giro = new THREE.Group(), f = new Malla(), T = (a, b, q = 0.018, c = col) => m.tubo(a, b, q, q, c, 8);
  T([0, 0.3, -0.05], [0, 0.82, -0.2]); T([0, 0.78, -0.18], [0, 0.82, 0.32]); T([0, 0.3, -0.05], [0, 0.76, 0.34], 0.022); T([0, 0.86, 0.31], [0, 0.72, 0.36], 0.024);
  for (const s of [-1, 1]) { T([s * 0.05, r, -e], [s * 0.03, 0.3, -0.05], 0.011); T([s * 0.05, r, -e], [s * 0.02, 0.77, -0.18], 0.01); }
  T([0, 0.8, -0.19], [0, 0.93, -0.23], 0.013, CROMO);
  m.loft([[-0.36, [[0.07, 0.93], [0.085, 0.955], [0, 0.975]]], [-0.2, [[0.05, 0.93], [0.06, 0.955], [0, 0.965]]], [-0.06, [[0.015, 0.92], [0.02, 0.94], [0, 0.95]]]], NEGRO);
  m.cil(0.09, 0.09, 0.012, -0.05, 0.3, -0.05, CROMO, 16, 0, 0, PI / 2);
  for (const s of [-1, 1]) m.barra([s * 0.07, 0.3, -0.05], [s * 0.07, 0.3 + s * 0.15, 0.02], 0.02, CROMO).caja(0.09, 0.025, 0.07, s * 0.12, 0.3 + s * 0.15, 0.02, NEGRO);
  m.caja(0.13, 0.012, 0.36, 0, 0.72, -0.5, CROMO); // parrilla
  for (const s of [-1, 1]) f.tubo([s * 0.05, r, 0], [s * 0.04, 0.72, -0.15], 0.012, 0.014, col, 7);
  f.tubo([0, 0.7, -0.15], [0, 0.98, -0.24], 0.016, 0.014, CROMO).tubo([-0.27, 1.02, -0.3], [0.27, 1.02, -0.3], 0.013, 0.013, CROMO);
  for (const s of [-1, 1]) f.tubo([s * 0.27, 1.02, -0.3], [s * 0.27, 1.01, -0.42], 0.018, 0.018, NEGRO);
  f.caja(0.28, 0.2, 0.2, 0, 0.88, -0.06, 0x8a6a42);
  giro.position.z = e;
  const rf = ruedaMoto(r, 0.042, CROMO, 'rayos'), rr = ruedaMoto(r, 0.042, CROMO, 'rayos');
  rf.position.y = r;
  rr.position.set(0, r, -e);
  giro.add(f.malla(MAT.color, true, 0.6), rf);
  g.add(m.malla(MAT.color, true, 0.6), giro, rr);
  return { g, giros: [giro], ruedas: [[rf, r], [rr, r]], apoyos: [{ o: rf, y: r, x: 0, z: e }, { o: rr, y: r, x: 0, z: -e }] };
}
