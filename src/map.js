import * as THREE from 'three';
import { Malla, crearAzar, texturaCanvas, tono, clamp } from './utils.js';
import { pisoCancha } from './textures.js';
import { puertoCabello, despejado } from './puerto.js';
import { CALZADAS_SUR, CALLEJONES_SUR, RONDAS_SUR, REDUCTORES_SUR, ABERTURAS, Z_VIEJA, Z_SUR, PARQUE, REDOMA, pisoSur, escalon } from './planosur.js';
import './casassur.js';
import { barrioSur, rellenarHilera } from './sur.js';
import { Obra, MEDIDA, Y0, fila, arbol, arbusto, mata, dracaena, cambur, palmera, tendedero, banderines, bandera, silla } from './obra.js';

// ═════════════════════════ Plano de Santa Cruz (metros) ═════════════════════════
// Norte = -Z (el mar), sur = +Z (el cerro). Sale de las fotos de public/referencias/santa-cruz:
//
//   avenida │  casas de la vereda  │ ladrillo │        CANCHA         │ tierra │ casa de ranuras
//   (laja y │  laja · arcos · teja │ + blanca │ DIXON MENDOZA → aro   │  (T)   │ casa azul
//   balcón) │     bolsa de asfalto con jardines y brocal blanco       │        │
//   ────────┴── calle del auto lavado (C) ────────────────────────────┴────────┘ remata en la casa azul

/** Superficies por donde se rueda. acera: ancho de la acera que las bordea. */
const CALZADAS_BASE = [
  { id: 'avenida', x0: -76.5, x1: -63.5, z0: -122.5, z1: 76.5, tipo: 'asfalto', acera: 3 },
  { id: 'oeste', x0: -126.5, x1: -117.5, z0: -122.5, z1: 76.5, tipo: 'asfalto', acera: 2.2 },
  { id: 'malecon', x0: -126.5, x1: 116.5, z0: -126.5, z1: -113.5, tipo: 'asfalto', acera: 2.3, eje: -118 },
  { id: 'norte', x0: -126.5, x1: 116.5, z0: -76.5, z1: -67.5, tipo: 'asfalto', acera: 2.2 },
  { id: 'lavado', x0: -126.5, x1: 56, z0: 15.5, z1: 24.5, tipo: 'asfalto', acera: 3.1 },
  { id: 'sur', x0: -126.5, x1: 116.5, z0: 67.5, z1: 76.5, tipo: 'asfalto', acera: 2.5 },
  { id: 'media', x0: -8.5, x1: 0.5, z0: -113.5, z1: -76.5, tipo: 'asfalto', acera: 2.2 },
  { id: 'puerto', x0: 57.5, x1: 66.5, z0: -113.5, z1: -76.5, tipo: 'asfalto', acera: 2 },
  { id: 'monte', x0: 107.5, x1: 116.5, z0: -113.5, z1: 67.5, tipo: 'tierra' },
  { id: 'tierra', x0: 52, x1: 68, z0: -42, z1: 67.5, tipo: 'tierra', acera: 1.4 },
  { id: 'paso', x0: 59, x1: 65, z0: -67.5, z1: -42, tipo: 'tierra' },
  { id: 'callejon', x0: 68, x1: 107.5, z0: 41, z1: 51, tipo: 'tierra' },
  { id: 'terreno', x0: 2, x1: 52, z0: -42, z1: -29, tipo: 'tierra', acera: 0.9 },
  { id: 'vereda', x0: -14, x1: 2, z0: -36, z1: -3, tipo: 'tierra' },
  { id: 'bolsa', x0: -14, x1: 52, z0: -3, z1: 15.5, tipo: 'asfalto' },
];
// El extremo oeste de la calle de tierra pega con la cancha: esa franja es más angosta al sur de la bolsa
CALZADAS_BASE.find((c) => c.id === 'tierra').recorte = { x1: 56, z0: 15.5 };
/** Las de siempre y las de la ampliación al sur (planosur.js). */
export const CALZADAS = [...CALZADAS_BASE, ...CALZADAS_SUR];

/** Mundo jugable. */
export const LIMITE = { x0: -143, x1: 126, z0: -161, z1: Z_SUR };
// El malecón, de la calle al mar: paseo de 22 m, murito con bajadas y playa por la que se puede andar
const MAR = 126.5; // el paseo empieza en z = -MAR
const BORDE = MAR + 22; // el murito
const BAJADAS = [-104, -70, -4, 28, 62, 98]; // x de cada rampa a la arena, al frente de las calles
const ANCHO_BAJADA = 9;
const MUELLE = { x: -37, medio: 4.5, z1: -BORDE, z0: -BORDE - 26 }; // mirador de madera sobre el agua
const enMuelle = (x, z) => Math.abs(x - MUELLE.x) < MUELLE.medio && z < MUELLE.z1 && z > MUELLE.z0;
/** La arena baja suave desde el murito hasta el agua. */
const arena = (z) => 0.1 - (-BORDE - z) * 0.062;

export const LUGARES = {
  cancha: { x: 35, z: -15, largo: 34, ancho: 22 },
  fiesta: { x: 31, z: 2.2 },
  malecon: { x: 45, z: -138 },
  licoreria: { x: -84.5, z: -1 },
  autolavado: { x: -40, z: 12.5, ancho: 15.4 },
  restringida: { x: 87, z: -95, mx: 18, mz: 16 },
  inicio: { x: 3, z: 9.5, rumbo: Math.PI / 2 },
};

/** Esquinas de la red de calles y a cuáles se llega desde cada una. */
export const NODOS = Object.fromEntries(Object.entries({
  a: [-122, -118, 'bf'], b: [-70, -118, 'acg'], c: [-4, -118, 'bdh'], d: [62, -118, 'cei'], e: [112, -118, 'dj'],
  f: [-122, -72, 'agk'], g: [-70, -72, 'bfhl'], h: [-4, -72, 'cgi'], i: [62, -72, 'dhjr'], j: [112, -72, 'eiu'],
  k: [-122, 20, 'fln'], l: [-70, 20, 'gkow'], w: [-6, 20, 'lm'], m: [62, 20, 'rtw'], r: [62, -35.5, 'im'], n: [-122, 72, 'ko'], o: [-70, 72, 'lnqA'],
  q: [62, 72, 'ostB'], s: [112, 72, 'qu'], t: [62, 46, 'mqu'], u: [112, 46, 'jst'],
  // Ampliación al sur: calle de tierra (A-B), calle principal (C-D), calle del cerro (E-F) y la redoma
  A: [-70, 103.75, 'oCB'], B: [62, 103.75, 'qDA'], C: [-70, 155.5, 'ADE'], D: [62, 155.5, 'BCFR'], E: [-70, 209.5, 'CF'], F: [62, 209.5, 'DE'],
  R: [78, 155.5, 'DPS'], P: [78, 145.5, 'RQ'], Q: [95, 145.5, 'PT'], T: [95, 165.5, 'QS'], S: [78, 165.5, 'RT'],
}).map(([id, [x, z, v]]) => [id, { id, x, z, vecinos: [...v] }]));
/** Tramos por los que no pasa el tráfico (la policía sí). */
export const ANGOSTOS = new Set(['ir', 'ri', 'rm', 'mr', 'AB', 'BA']);

/** Callejones: centro, sentido y distancia del centro a la calle de cada boca. */
export const CALLEJONES = [
  { x: -4, z: 46, eje: 'z', medio: 26 }, { x: -96, z: -26, eje: 'x', medio: 26 }, { x: -37, z: -95, eje: 'z', medio: 23 }, { x: 29, z: -95, eje: 'z', medio: 23 }, ...CALLEJONES_SUR,
];
const ANCHO_CALLEJON = 3.4;
/** Punto a `l` metros del centro del callejón, sobre su eje. */
export const puntoCallejon = (c, l) => (c.eje === 'x' ? { x: c.x + l, z: c.z } : { x: c.x, z: c.z + l });
/** Callejón en el que está el punto, o undefined. */
export const callejonEn = (x, z) => CALLEJONES.find((c) => {
  const a = Math.abs(x - c.x), b = Math.abs(z - c.z);
  return c.eje === 'x' ? a < c.medio - 5 && b < 1.8 : b < c.medio - 5 && a < 1.8;
});

/** Entradas de la cancha: por ahí pasa el que va a pie entre la calle y adentro. */
export const ENTRADAS_CANCHA = [{ x: 49.3, z: -4 }, { x: 19.9, z: -26 }];
export const enCancha = (x, z) => Math.abs(x - LUGARES.cancha.x) < LUGARES.cancha.largo / 2 && Math.abs(z - LUGARES.cancha.z) < LUGARES.cancha.ancho / 2;

/** Recorridos de los peatones por el medio de las aceras: [x0, x1, z0, z1, cuántos]. */
export const RONDAS = [
  [-61.9, 54.3, 26.1, 66.3, 4], [-116.4, -78, -66.4, 14, 2], [-116.4, -78, 26.1, 66.3, 2], [-116.4, -78, -112.3, -77.6, 1], [-62, -9.6, -112.3, -77.6, 2],
  [1.6, 56.4, -112.3, -77.6, 2], [-112, 24, -145.6, -131.2, 5], [10, 54, -40.5, -30.5, 2], [-12, 49, 9.5, 14.5, 3], ...RONDAS_SUR,
];

// Policías acostados: [x, z, sentido en que se cruzan, medio ancho]
const REDUCTORES_BASE = [[-70, -30, 'z', 6.5], [-70, 48, 'z', 6.5], [-24, 20, 'x', 4.5], [-96, 72, 'x', 4.5], [10, 72, 'x', 4.5], [30, -72, 'x', 4.5], [-122, -30, 'z', 4.5], [-40, -118, 'x', 4.5]];
export const REDUCTORES = [...REDUCTORES_BASE, ...REDUCTORES_SUR];

// ───────────────────────── Colisiones ─────────────────────────
const CELDA = 14;
const clave = (i, j) => i * 4096 + j;

export class Colisiones {
  constructor() {
    this.cajas = [];
    this.rejilla = new Map();
  }

  /** alto: hasta dónde tapa la vista. fino: choca, pero no tapa vista ni cámara. */
  agregar(x0, x1, z0, z1, alto = 3, fino = false) {
    const c = { x0, x1, z0, z1, alto, fino };
    this.cajas.push(c);
    for (let i = Math.floor(x0 / CELDA); i <= Math.floor(x1 / CELDA); i++) {
      for (let j = Math.floor(z0 / CELDA); j <= Math.floor(z1 / CELDA); j++) {
        const k = clave(i + 2048, j + 2048);
        if (!this.rejilla.has(k)) this.rejilla.set(k, []);
        this.rejilla.get(k).push(c);
      }
    }
  }

  /** Devuelve el empuje más profundo {nx,nz,pen,c} de un círculo contra el mundo, o null. pies: lo que sea más bajo no estorba. */
  circulo(x, z, r, pies = 0) {
    let mejor = null;
    const i0 = Math.floor((x - r) / CELDA), i1 = Math.floor((x + r) / CELDA);
    const j0 = Math.floor((z - r) / CELDA), j1 = Math.floor((z + r) / CELDA);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const lista = this.rejilla.get(clave(i + 2048, j + 2048));
        if (!lista) continue;
        for (const c of lista) {
          if (c.alto < pies) continue;
          const dx = x - clamp(x, c.x0, c.x1), dz = z - clamp(z, c.z0, c.z1);
          const d2 = dx * dx + dz * dz;
          if (d2 >= r * r) continue;
          let nx, nz, pen;
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            nx = dx / d; nz = dz / d; pen = r - d;
          } else {
            // centro dentro de la caja: salir por el lado más cercano
            const s = [x - c.x0, c.x1 - x, z - c.z0, c.z1 - z];
            const m = Math.min(...s), k = s.indexOf(m);
            nx = k === 0 ? -1 : k === 1 ? 1 : 0;
            nz = k === 2 ? -1 : k === 3 ? 1 : 0;
            pen = m + r;
          }
          if (!mejor || pen > mejor.pen) mejor = { nx, nz, pen, c };
        }
      }
    }
    return mejor;
  }

  /** Fracción (0..1) del segmento A→B hasta la primera pared; 1 si está despejado. */
  rayo(ax, ay, az, bx, by, bz, margen = 0) {
    let t = 1;
    // Un eje casi quieto se empuja un pelo: así la división nunca da indeterminado
    const dx = Math.abs(bx - ax) < 1e-7 ? 1e-7 : bx - ax, dy = Math.abs(by - ay) < 1e-7 ? 1e-7 : by - ay, dz = Math.abs(bz - az) < 1e-7 ? 1e-7 : bz - az;
    const minX = Math.min(ax, bx) - margen, maxX = Math.max(ax, bx) + margen, minZ = Math.min(az, bz) - margen, maxZ = Math.max(az, bz) + margen;
    const L = this.cajas;
    for (let i = 0; i < L.length; i++) {
      const c = L[i];
      if (c.fino || c.x1 < minX || c.x0 > maxX || c.z1 < minZ || c.z0 > maxZ) continue; // casi todas se descartan aquí
      const x0 = (c.x0 - margen - ax) / dx, x1 = (c.x1 + margen - ax) / dx, z0 = (c.z0 - margen - az) / dz, z1 = (c.z1 + margen - az) / dz, y0 = (-1 - ay) / dy, y1 = (c.alto + margen - ay) / dy;
      const a = Math.max(0, Math.min(x0, x1), Math.min(z0, z1), Math.min(y0, y1)), b = Math.min(t, Math.max(x0, x1), Math.max(z0, z1), Math.max(y0, y1));
      if (a <= b) t = a;
    }
    return t;
  }

  hayVista(ax, az, bx, bz, h = 1.3) { return this.rayo(ax, h, az, bx, h, bz) >= 1; }
}


const enCalzada = (c, x, z) => x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && !(c.recorte && x < c.recorte.x1 && z > c.recorte.z0);
export function calzadaEn(x, z) { // se pregunta por cada persona y carro en cada cuadro: sin crear nada
  for (let i = 0; i < CALZADAS.length; i++) if (enCalzada(CALZADAS[i], x, z)) return CALZADAS[i];
  return undefined;
}
export const enCalle = (x, z) => calzadaEn(x, z) !== undefined;
/** Solo las del mapa original: lo que se reparte con azar allá no debe moverse por la ampliación. */
const calzadaBase = (x, z) => CALZADAS_BASE.find((c) => enCalzada(c, x, z));

/** Qué se pisa: 'asfalto', 'tierra', 'arena', 'pasto' o 'acera'. De esto depende el agarre de los cauchos. */
export function superficieEn(x, z) {
  if (z < -BORDE) return enMuelle(x, z) ? 'acera' : 'arena';
  const c = calzadaEn(x, z);
  return c ? c.tipo : z > Z_VIEJA ? pisoSur(x, z) : z > 79 || (x > 80 && z > -66) ? 'pasto' : 'acera';
}

export function alturaSuelo(x, z) {
  if (z < -BORDE && z > -BORDE - 40) return enMuelle(x, z) ? Y0 : arena(z);
  if (!enCalle(x, z)) return z > Z_VIEJA ? Y0 + escalon(x, z) : Y0;
  for (let i = 0; i < REDUCTORES.length; i++) {
    const q = REDUCTORES[i], ex = x - q[0], ez = z - q[1], aX = q[2] === 'x', a = aX ? ex : ez, l = aX ? ez : ex;
    if (Math.abs(a) < 0.8 && Math.abs(l) < q[3]) return 0.17 * Math.cos((a / 0.8) * (Math.PI / 2));
  }
  return 0;
}

// ───────────────────────── Suelo ─────────────────────────
/** Variación suave de tono según el punto, para que la textura repetida no se note. */
const ruido = (x, z) => 1 + 0.045 * Math.sin(x * 0.13 + z * 0.07) + 0.04 * Math.sin(z * 0.19 - x * 0.05 + 2) + 0.03 * Math.sin(x * 0.31 + z * 0.27);

/** Rectángulo de suelo con la textura anclada al mundo. */
function suelo(o, mat, x0, x1, z0, z1, y, color = 0xffffff) {
  const e = MEDIDA[mat], c = o.capas[mat], nx = Math.max(1, Math.ceil((x1 - x0) / 9)), nz = Math.max(1, Math.ceil((z1 - z0) / 9));
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const a = x0 + ((x1 - x0) * i) / nx, b = x0 + ((x1 - x0) * (i + 1)) / nx, d = z0 + ((z1 - z0) * j) / nz, f = z0 + ((z1 - z0) * (j + 1)) / nz;
      c.quadUV([a, y, f], [b, y, f], [b, y, d], [a, y, d], [[a / e, -f / e], [b / e, -f / e], [b / e, -d / e], [a / e, -d / e]], mat === 'acera' ? color : tono(color, 0.94 * ruido((a + b) / 2, (d + f) / 2)));
    }
  }
}

/** Todo lo que no es calzada queda a la altura de la acera, con brocal y aceras en los bordes. */
function terreno(o, r) {
  const unicos = (a, b) => [...new Set([...CALZADAS_BASE.flatMap((c) => [c[a], c[b]]), 56])].sort((p, q) => p - q);
  const xs = [LIMITE.x0 - 1, ...unicos('x0', 'x1'), LIMITE.x1], zs = [...unicos('z0', 'z1'), Z_VIEJA];
  const celda = (i, j) => (i < 0 || j < 0 || i >= xs.length - 1 || j >= zs.length - 1 ? null : calzadaBase((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2));
  const jardin = (x, z) => x > -21 && x < 57 && z > -44 && z < 16;
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < zs.length - 1; j++) {
      const c = celda(i, j), x0 = xs[i], x1 = xs[i + 1], z0 = zs[j], z1 = zs[j + 1], mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      o.en(mx, mz);
      o.ctx.base.identity();
      if (c) { suelo(o, c.tipo, x0, x1, z0, z1, 0, c.id === 'bolsa' ? 0xf4f0e8 : 0xffffff); continue; }
      const abierta = !!calzadaEn(mx, mz); // aquí pasa ahora una calle nueva: se reparte igual, pero no se construye
      const armar = () => {
        suelo(o, mx > 80 && mz > -66 ? 'pasto' : jardin(mx, mz) ? 'pasto' : 'tierra', x0, x1, z0, z1, Y0 - 0.01);
        // Bordes contra una calzada: brocal y acera
        for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const v = celda(i + di, j + dj);
          if (!v) continue;
          const enX = dj !== 0, L = enX ? x1 - x0 : z1 - z0, q = enX ? (dj < 0 ? z0 : z1) : di < 0 ? x0 : x1, ad = enX ? -dj : -di, a = v.acera ?? 0;
          if (a) {
            const w = Math.min(a, enX ? z1 - z0 : x1 - x0), p = [q, q + ad * w].sort((m, n) => m - n);
            suelo(o, 'acera', ...(enX ? [x0, x1, ...p] : [...p, z0, z1]), Y0);
          }
          const blanco = jardin(mx, mz) && v.id !== 'terreno', tierra = v.tipo === 'tierra' && !blanco, n = Math.max(1, Math.round(L / 2.4));
          for (let k = 0; k < n; k++) {
            const s = (enX ? x0 : z0) + ((k + 0.5) * L) / n, l = L / n - 0.03;
            if (tierra && r.si(0.35)) continue;
            const alto = tierra ? 0.15 : r.entre(0.18, 0.21), t = blanco ? (r.si(0.94) ? 0xf7f5ef : 0xb8b2a4) : r.si(0.12) ? 0xe6e2d8 : tono(0xb2ab9c, r.entre(0.85, 1.05)), g = blanco ? 0.26 : 0.2, h = q + ad * (g / 2);
            o.capas.color.caja(enX ? l : g, alto, enX ? g : l, enX ? s : h, alto / 2, enX ? h : s, t);
            if (r.si(blanco ? 0.2 : 0.3)) mata(o, r, enX ? s : q - ad * 0.12, enX ? q - ad * 0.12 : s, r.entre(0.12, 0.3), 0);
            if (a && r.si(0.16)) mata(o, r, enX ? s : q + ad * r.entre(0.5, a), enX ? q + ad * r.entre(0.5, a) : s, r.entre(0.12, 0.3));
          }
        }
      };
      if (abierta) o.aparte(armar); else armar();
    }
  }
}

/** Marcas, remiendos, tierra arrastrada y basura sobre las calles. */
const plano = (o) => (w, d, x, z, c, ry = 0, y = 0.012) => { o.en(x, z); o.capas.pintura.caja(w, 0.004, d, 0, y, 0, c, { ry }); };
function desgaste(o, r, calzadas) {
  const CALZADAS = calzadas, pinta = plano(o);
  for (const c of CALZADAS) {
    const w = c.x1 - c.x0, d = c.z1 - c.z0, largo = Math.max(w, d), enX = w > d;
    if (c.tipo === 'asfalto') {
      for (let k = 0; k < largo / 13; k++) pinta(r.entre(0.7, 2.2), r.entre(0.7, 2.2), r.entre(c.x0 + 2, c.x1 - 2), r.entre(c.z0 + 2, c.z1 - 2), tono(0x928d83, r.entre(0.9, 1.05)), r.entre(-0.1, 0.1), 0.004);
      if (c.id !== 'bolsa') {
        for (let k = 0; k < largo / 3; k++) { // tierra contra el brocal
          const s = r.de([0, 1]), p = r() * largo, g = r.entre(0.3, 0.9), l = r.entre(2, 7), x = enX ? c.x0 + p : s ? c.x1 - g / 2 : c.x0 + g / 2, z = enX ? (s ? c.z1 - g / 2 : c.z0 + g / 2) : c.z0 + p;
          if (CALZADAS.every((e) => e === c || !enCalzada(e, x + (enX ? 0 : (s ? 1 : -1)), z + (enX ? (s ? 1 : -1) : 0)))) pinta(enX ? l : g, enX ? g : l, x, z, tono(0xb59c76, r.entre(0.9, 1.08)), 0, 0.007);
        }
        for (let p = 6; p < largo - 6; p += 4) { // eje blanco, casi borrado
          const x = enX ? c.x0 + p : (c.x0 + c.x1) / 2, z = enX ? c.eje ?? (c.z0 + c.z1) / 2 : c.z0 + p;
          if (r.si(c.id === 'avenida' ? 0.8 : 0.3) && !CALZADAS.some((e) => e !== c && enCalzada(e, x, z))) pinta(enX ? 2 : 0.13, enX ? 0.13 : 2, x, z, 0xd9d5c9);
        }
      }
    } else for (let k = 0; k < largo / 3; k++) { // huellas de cauchos y grama en la tierra
      const x = r.entre(c.x0 + 1, c.x1 - 1), z = r.entre(c.z0 + 1, c.z1 - 1);
      o.en(x, z);
      if (enCalzada(c, x, z) && r.si(0.5)) for (let q = 0; q < 3; q++) mata(o, r, r.entre(-0.7, 0.7), r.entre(-0.5, 0.5), r.entre(0.08, 0.2), 0);
      else o.capas.color.geo(new THREE.DodecahedronGeometry(r.entre(0.05, 0.13), 0), r.de([0xd6c8ae, 0xa8967a, 0xc9bda6]), 0, 0.03, 0);
    }
  }
}

function detallesCalle(o, r) {
  const plano_ = plano(o);
  desgaste(o, r, CALZADAS_BASE);
  // Rayas blancas de la bolsa: borde del estacionamiento y los rectángulos de las fotos
  for (const [w, d, x, z, ry] of [[0.14, 17, -12.6, 5.6, 0.02], [15, 0.14, -4.8, -2.3, 0], [2.6, 1.1, -11.2, 14, 0], [2.6, 1.1, -11.2, -1.4, 0], [30, 0.12, 30, 13.2, 0], [0.12, 6, 12, 10.2, 0], [0.12, 6, 18, 10.2, 0], [0.12, 6, 24, 10.2, 0]]) plano_(w, d, x, z, 0xf1efe7, ry, 0.016);
  for (const [cx, cz, eje, medio] of [[-60, 20, 'x'], [-70, 27.5, 'z'], [-70, 12.5, 'z'], [50, 20, 'x'], [-70, -64.5, 'z'], [-58, -120, 'x', 6], [-12, -120, 'x', 6], [54, -120, 'x', 6]]) { // pasos peatonales gastados
    const m = medio ?? (eje === 'x' ? 3.8 : 5.6);
    for (let k = -m; k <= m; k += 1.1) if (r.si(0.8)) plano_(eje === 'x' ? 2.2 : 0.5, eje === 'x' ? 0.5 : 2.2, cx + (eje === 'x' ? 0 : k), cz + (eje === 'x' ? k : 0), tono(0xdedacf, r.entre(0.85, 1)));
  }
  for (let k = 0; k < 90; k++) { // papeles y hojas secas en la cuneta
    const [x, z] = r.si(0.5) ? [r.de([-63.9, -76.1]), r.entre(-110, 70)] : [r.entre(-60, 50), r.de([15.9, 24.1])];
    plano_(r.entre(0.1, 0.3), r.entre(0.08, 0.2), x + r.entre(-0.3, 0.3), z, r.de([0xf2f2ee, 0x7a5a38, 0x8a6a42, 0x5fae9a, 0xf2f2ee, 0xc9463a]), r() * 3, 0.02);
  }
  policiasAcostados(o, REDUCTORES_BASE);
}

function policiasAcostados(o, reductores) {
  for (const [x, z, s, m] of reductores) {
    o.en(x, z, s === 'x' ? 0 : Math.PI / 2);
    for (let k = -m + 0.7; k < m; k += 1.4) for (const [q, h] of [[1.5, 0.05], [1.05, 0.1], [0.55, 0.16]]) o.capas.color.caja(q, h, 1.38, 0, h / 2, k, Math.round((k + m) / 1.4) % 2 ? 0xd8a927 : 0x3a3836);
  }
}

// ───────────────────────── Las casas, cuadra por cuadra ─────────────────────────
function casas(o, r) {
  const F = (...a) => fila(o, r, ...a);
  const T = ANCHO_CALLEJON;
  // Calle del auto lavado, acera norte: la esquina de arcos, la casa blanca del portón marrón y el muro del portón negro
  F('S', 12.5, -60.3, -20, [['arcosVino', 12.9, { balcon: false, prof: 2 }], ['autolavado', 15.4, {}], ['muroNegro', 12, { prof: 3 }]], 13);
  // Acera sur, vista desde la calle (de este a oeste): bloque pelado, menta, balaustres, paños de reja y huecos redondos
  F('N', 27.7, 53, -4 + T / 2, [['gris2', 12], ['muroPorton', 8, { color: 0x5a3a2c }], ['ventanitas', 10], ['laja', 13, { segundo: false }], '*'], 17);
  F('N', 27.7, -4 - T / 2, -47.5, [['menta', 10.5], ['balaustres', 11.5], ['losasRejas', 9.8], ['redondos', 10]], 17);
  F('S', 65, -47.5, -4 - T / 2, ['*'], 19);
  F('S', 65, -4 + T / 2, 53, ['*'], 19);

  // Avenida, acera este, de norte a sur: rejas panzonas … blanca de dos pisos, la de marcos naranja y la esquina de arcos y laja
  F('O', -60.5, -65.3, 10.4, [['bodega', 9], ['panzona', 17], '*', ['blanca2', 10], ['naranja', 9.5], ['arcosVino', 13.4]], 13);
  F('O', -60.5, 27.7, 65, ['*'], 13);
  // Acera oeste, de sur a norte: el lote de la licorería, el edificio comercial, el muro amarillento y el portón
  F('E', -79.5, 12.5, -26 + T / 2, [['bodega', 7.2, { nombre: 'LICORERÍA EL MUELLE' }], { hueco: 13 }, ['laja', 9.4], ['porcheVerde', 7.2]], 17.9);
  F('E', -79.5, -26 - T / 2, -65.3, [['comercial', 16], ['porcheVerde', 11], ['muroPorton', 10.6, { color: 0xe9e7e0 }]], 17.9);
  F('E', -79.5, 65, 27.7, ['*'], 17.9);
  F('O', -115.3, -65.3, -26 - T / 2, ['*'], 17.9);
  F('O', -115.3, -26 + T / 2, 12.5, ['*'], 17.9);
  F('O', -115.3, 27.7, 65, ['*'], 17.9);
  F('E', -128.7, 91, -111, ['*'], 14);

  // La vereda: hilera con jardín frente a la bolsa de asfalto, y la casa verde que la cierra
  F('E', -20, 9.5, -36, [['rosada', 10], ['laja', 12.5], ['arcosGrises', 8.5], ['arcosGrises', 7.5, { color: 0xe0bf7a }], ['muroPorton', 7]], 12);
  F('S', -36, -20, -4, [['verdeArcos', 16]], 11);
  F('S', -7, 3, 17, [['rejasRojas', 10], ['puertaBloque', 4]], 3.4);
  F('E', 17, -10.5, -26, [['ladrillo2', 15.5]], 14);
  // El terreno de tierra al norte de la cancha
  F('S', -42, -4, 57, [['sencilla', 11], ['ventanitas', 12], ['rombos', 18], ['sencilla', 20]], 10);
  F('N', -65.3, 57, -47.5, ['*'], 13.2);
  // Frente a la cancha: la pared de tablas, el muro de ranuras verdes y la casa azul
  F('O', 69.5, -42, 40.5, [['ladrillo2', 11], ['tablas', 11], ['ranuras', 23], ['azul', 24], ['azul', 13.5, { azul: 0x2f9be0 }]], 12);
  F('O', 69.5, 51.5, 65, [['piedraClara', 13.5]], 12.4);
  F('S', 65, 82, 106, ['*'], 11);
  F('N', -65.3, 106, 67, ['*'], 12);

  // Cuadras del norte, hacia el malecón
  for (const [a, b, m] of [[-115.3, -79.5, 0], [-60.5, -10.7, -37], [2.7, 55.3, 29]]) {
    for (const [cara, linea] of [['S', -78.7], ['N', -111.2]]) {
      const [i, j] = cara === 'S' ? [a, b] : [b, a], s = Math.sign(j - i);
      if (!m) F(cara, linea, i, j, ['*'], 16.2);
      else { F(cara, linea, i, m - (s * T) / 2, ['*'], 16.2); F(cara, linea, m + (s * T) / 2, j, ['*'], 16.2); }
    }
  }
  // Al sur, la última hilera antes del cerro
  const huecos = fila(o, r, 'N', 79, 118, -128, ['*'], 14, ABERTURAS); // por aquí salen ahora la avenida, el lindero y un callejón

  // Fachadas de los costados que dan a una esquina
  const E = (n, w, mas) => [n, w, { plano: true, ...mas }], G = 0.7;
  F('N', 27.1, -47.6, -60.4, [E('muroPorton', 6.4), E('sencilla', 6.4)], G);
  F('N', 27.1, -79.6, -115.2, [E('losasRejas', 9.2), E('muroPorton', 8.6), E('ventanitas', 8.8), E('muroNegro', 9)], G);
  F('S', 13.1, -115.2, -79.6, [E('ventanitas', 9), E('bodega', 9), E('muroPorton', 9), E('sencilla', 8.6)], G);
  F('N', -65.9, -47.6, -60.4, [E('sencilla', 6.2), E('muroPorton', 6.6)], G);
  F('N', -65.9, -79.6, -115.2, [E('muroPorton', 9), E('losasRejas', 9.6), E('muroNegro', 8), E('ventanitas', 9)], G);
  F('S', 65.6, -60.4, -47.6, [E('ventanitas', 12.8)], G);
  F('S', 65.6, -115.2, -79.6, [E('sencilla', 8), E('muroPorton', 9), E('bodega', 9.6), E('losasRejas', 9)], G);

  // Muros que cierran los patios de adentro
  for (const [x0, x1, z0, z1] of [[-47.5, -32, -52, -0.5], [-32, -20, -65, -36], [-20, -4, -52.2, -47], [-0.5, 3, -26, -7.2], [57, 58.8, -65.3, -42], [65.2, 67, -65.3, -42]]) {
    o.en((x0 + x1) / 2, (z0 + z1) / 2);
    const w = x1 - x0, d = z1 - z0;
    o.p('bloque', w, 2.5, d, 0, Y0 + 1.25, 0);
    o.choque(-w / 2, w / 2, -d / 2, d / 2, 2.6);
  }
  return huecos;
}

/** Detalles puestos a mano, foto por foto. */
function detalles(o, r) {
  const c = () => o.capas.color;
  // Auto lavado: la lámina de zinc pintada a mano, el matero en un pote y el escombro de la acera
  o.en(-29.6, 14.2);
  o.capas.zinc.caja(3.6, 1.35, 0.05, 0, Y0 + 0.68, 0, 0x9fb7bd, { uv: 1.2 });
  for (let i = 0; i < 9; i++) o.capas.pintura.caja(r.entre(0.2, 0.8), r.entre(0.06, 0.3), 0.06, r.entre(-1.4, 1.4), Y0 + r.entre(0.06, 0.35), 0, 0x8a6a4c);
  for (const g of [0, Math.PI]) o.cartel('AUTO\nLAVADO', 3.1, 1.15, 0, Y0 + 0.74, g ? -0.05 : 0.05, { fondo: null, tinta: 'rgba(247,251,250,.86)', fuente: '700 {}px "Segoe Print", "Comic Sans MS", cursive' }, g);
  o.choque(-1.8, 1.8, -0.08, 0.08, 1.3, true);
  c().cil(0.32, 0.24, 0.55, -2.4, Y0 + 0.27, -0.6, 0xf2f1ec, 10);
  o.dentro(-2.4, -0.6, 0, () => { for (let i = 0; i < 6; i++) arbusto(o, r, 0, 0, 0.35 + i * 0.12, 0x8fae4a); });
  arbusto(o, r, -3.9, -0.9, 0.5, 0x7c9a52);
  // Hidrojet, tobos y espuma del autolavado
  c().caja(0.6, 0.5, 0.4, 3, Y0 + 0.25, -0.9, 0xd8a927);
  for (const [x, k] of [[3.8, 0x2f6da8], [4.3, 0xb3261e]]) c().cil(0.2, 0.15, 0.34, x, Y0 + 0.17, -0.8, k, 10);
  for (let i = 0; i < 12; i++) c().geo(new THREE.IcosahedronGeometry(r.entre(0.06, 0.16), 0), 0xf4f8fa, r.entre(-3, 5), 0.03, r.entre(1.8, 3.4), 0, r(), 0, 1.5, 0.35, 1.5);

  // La isla del arbolito de guirnaldas moradas
  o.en(47.5, 10.5);
  c().cil(1.9, 2, 0.18, 0, 0.09, 0, 0xf4f2ec, 20).cil(1.05, 1.1, 0.35, 0, 0.35, 0, 0xf4f2ec, 16).cil(0.05, 0.07, 3.8, 0, 2, 0, 0x4a4f4a, 6);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283, q = (t) => [Math.cos(a) * 1.05 * (1 - t), 0.5 + t * 3.4, Math.sin(a) * 1.05 * (1 - t)];
    c().barra(q(0), q(1), 0.07, i % 2 ? 0x6e3a94 : 0x9560b8);
    for (const t of [0.12, 0.4, 0.68]) c().geo(new THREE.IcosahedronGeometry(0.09, 0), r.de([0xd9a92e, 0xc23b5a, 0xe9e4f2]), ...q(t));
  }
  o.choque(-1.9, 1.9, -1.9, 1.9, 1, true);

  // Jardines de la vereda: brocal de bloquecitos, crotos, dracaenas, trinitaria y los nimes de las fotos
  o.en(-17, 0);
  for (const [x, z, a] of [[1.2, 4.5, 4], [0.6, -8, 3.4]]) arbol(o, r, x, z, { tipo: 'nim', alto: a, copa: 2.7 });
  arbol(o, r, -0.5, -28, { alto: 3.4, copa: 2.6, cargada: true });
  arbusto(o, r, -0.6, -6, 1.1, 0x5f9a35);
  arbusto(o, r, -0.6, -9.8, 1.3, 0xc2453f); arbusto(o, r, -0.8, -9.6, 1, 0x5f9a35);
  arbusto(o, r, 0.6, -15, 1.2, 0xd08a2c); arbusto(o, r, 0.3, -15.6, 0.9, 0x6d8f38);
  dracaena(o, r, 1.6, -13); dracaena(o, r, 1.2, -11.4, 0xb9b84e);
  arbusto(o, r, 1, 0.6, 0.6); c().cil(0.28, 0.28, 0.9, 1.4, Y0 + 0.45, -1.6, 0x5f5b52, 10);
  for (let i = 0; i < 58; i++) if (i % 19 > 2) c().caja(0.24, 0.24, 0.2, 2.45, Y0 + 0.1, 9.5 - i * 0.42, tono(0x8d8a80, r.entre(0.8, 1.1)), { ry: r.entre(-0.1, 0.1) });
  // Los dos árboles grandes que dan sombra a los carros, y el jardín de la casa de rejas rojas
  o.en(0, -20);
  arbol(o, r, -5.5, -11.5, { alto: 3.4, copa: 3.3, cargada: true }); arbol(o, r, 0.7, 6, { alto: 3.8, copa: 3.4, cargada: true }); arbusto(o, r, -7.5, -12.5, 1.1, 0x46702f);
  o.en(8, -4.5);
  for (const [x, w] of [[-3.6, 3.2], [3.2, 4.2]]) {
    o.p('pared', w, 0.62, 0.2, x, Y0 + 0.31, 0.8, 0xffffff);
    o.choque(x - w / 2, x + w / 2, 0.7, 0.9, 0.7, true);
    for (let k = -w / 2 + 0.2; k < w / 2; k += 0.45) c().geo(new THREE.IcosahedronGeometry(0.1, 1), 0xa8977c, x + k, Y0 + 0.74, 0.8).cil(0.05, 0.1, 0.1, x + k, Y0 + 0.65, 0.8, 0xa8977c, 8);
  }
  arbol(o, r, -5, 0, { alto: 2.8, copa: 2.2, cargada: true });

  // Avenida: el paño de cerámica roja frente a la casa naranja y las gradas de la esquina
  o.en(-62, -7.5);
  o.capas.pintura.caja(2.9, 0.012, 10, 0, Y0 + 0.006, 0, 0x9c4a40);
  for (let k = -5; k <= 5; k += 0.8) o.capas.pintura.caja(2.9, 0.014, 0.04, 0, Y0 + 0.008, k, 0xd9c8b8);
  // Botella roja, escombros y tubos de PVC al lado del aro
  o.en(54, -6);
  for (let i = 0; i < 22; i++) c().caja(r.entre(0.2, 0.7), r.entre(0.15, 0.35), r.entre(0.2, 0.5), r.entre(-1.1, 0.7), r.entre(0.05, 0.3), r.entre(-2, 2.5), r.de([0xcdc4b2, 0xb9b09f, 0xc0623d, 0xddd4c2]), { rx: r.entre(-0.3, 0.3), ry: r() * 3, rz: r.entre(-0.3, 0.3) });
  for (const [x, z] of [[0.2, -2.6], [-0.7, 0.6], [0.5, 2.9]]) c().tubo([x, 0, z], [x + 0.35, 1.5, z - 0.1], 0.05, 0.05, 0xf1efe8, 8);

  // El poste rojo y amarillo de la entrada del callejón de tierra, y el tubo verde de enfrente
  o.en(68.8, 52.6);
  c().cil(0.13, 0.13, 3.6, 0, 1.8, 0, 0x9a8a3c, 10).cil(0.12, 0.13, 3.8, 0, 5.5, 0, 0x9c2f2c, 10).cil(0.24, 0.32, 0.7, 0, 0.35, 0, 0xc9d2c4, 8);
  o.choque(-0.2, 0.2, -0.2, 0.2, 5, true);
  c().cil(0.09, 0.09, 1, 0.2, 0.6, -11.6, 0x3f8f88, 8);
  // El árbol grande que cierra el callejón y la maleza de los lados
  o.en(103, 47);
  arbol(o, r, 1.6, -7.5, { alto: 4.4, copa: 3.8, cargada: true });
}

// ───────────────────────── Cancha ─────────────────────────
function cancha(o, r) {
  const { x, z, largo: L, ancho: A } = LUGARES.cancha, l = L / 2, a = A / 2, H = 1.15;
  o.en(x, z);
  const piso = new THREE.Mesh(new THREE.PlaneGeometry(L, A).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: pisoCancha(L, A), color: 0xcabdac, emissive: 0x2a2320 }));
  piso.position.set(x, Y0 + 0.012, z);
  piso.receiveShadow = true;
  o.escena.add(piso);
  const c = o.capas.color;
  /** Tramo de muro bajo de concreto con la malla ciclón encima. */
  const cerca = (x0, z0, x1, z1) => {
    const w = Math.max(0.22, x1 - x0), d = Math.max(0.22, z1 - z0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, enX = x1 - x0 > z1 - z0, n = Math.max(1, Math.round(Math.max(w, d) / 2.8)), alto = 2.7;
    o.p('pared', w, H, d, mx, Y0 + H / 2, mz, 0xe3e4e1).p('acera', w + 0.06, 0.07, d + 0.06, mx, Y0 + H + 0.03, mz, 0xe9e6de);
    o.capas.malla.caja(enX ? w : 0.01, alto, enX ? 0.01 : d, mx, Y0 + H + alto / 2, mz, 0xffffff, { uv: MEDIDA.malla });
    for (let k = 0; k <= n; k++) c.cil(0.045, 0.045, alto + 0.1, x0 + ((x1 - x0) * k) / n, Y0 + H + alto / 2, z0 + ((z1 - z0) * k) / n, 0xa7adb0, 7);
    c.tubo([x0, Y0 + H + alto, z0], [x1, Y0 + H + alto, z1], 0.035, 0.035, 0xa7adb0, 6);
    for (let k = 0; k <= n; k++) if (enX) o.p('pared', 0.24, H, 0.3, x0 + (w * k) / n, Y0 + H / 2, mz, 0xd9dad6); else o.p('pared', 0.3, H, 0.24, mx, Y0 + H / 2, z0 + (d * k) / n, 0xd9dad6);
    o.choque(mx - w / 2, mx + w / 2, mz - d / 2, mz + d / 2, H + 0.1);
    o.choque(mx - w / 2, mx + w / 2, mz - d / 2, mz + d / 2, H + alto, true);
  };
  cerca(-l, -a, -l, a); // oeste: DIXON MENDOZA
  cerca(l, -a, l, a); // este: el aro frente a la casa azul
  cerca(-l + 3.4, -a, l, -a); cerca(-l, -a, -l + 0.3, -a + 0.01); // norte, con salida al terreno
  cerca(-l, a, l - 5, a); cerca(l - 1.4, a, l, a); // sur, con la entrada en la esquina
  const letra = { fondo: null, tinta: 'rgba(62,92,116,.92)', fuente: '900 {}px Stencil, "Arial Black", Impact, sans-serif' };
  o.cartel('D I X O N   M E N D O Z A', 15, 1, -l + 0.17, Y0 + 0.66, 0.6, letra, Math.PI / 2);
  o.cartel('L A   C A V A 1 0', 15, 1.05, 1.5, Y0 + 0.64, -a + 0.17, letra);
  o.cartel('M', 1.3, 1.05, l - 0.17, Y0 + 0.58, -3.4, { ...letra, tinta: '#a3242c', fuente: 'italic 900 {}px "Arial Black", Impact, sans-serif' }, -Math.PI / 2);
  o.cartel('MORAO', 1.5, 0.42, l - 0.17, Y0 + 0.5, -1.9, { ...letra, tinta: '#d8b72c' }, -Math.PI / 2);
  // Aros: el tubo nace afuera del muro y el tablero vuela sobre la cancha
  for (const s of [-1, 1]) {
    const px = s * (l + 0.45), tx = s * (l - 1.55);
    c.cil(0.11, 0.11, 3.9, px, 1.95, 0, 0xb4babd, 12).tubo([px, 3.85, 0], [tx + s * 0.1, 3.85, 0], 0.1, 0.09, 0xb4babd, 10).tubo([px, 3.0, 0], [px - s * 0.9, 3.8, 0], 0.045, 0.045, 0xb4babd, 7);
    c.caja(0.07, 1.15, 1.8, tx, 3.85, 0, 0x3c3f41).caja(0.03, 1.07, 1.72, tx - s * 0.04, 3.85, 0, 0xf6f6f2);
    for (const [h, w, y] of [[0.05, 0.62, 3.98], [0.05, 0.62, 3.53]]) c.caja(0.02, h, w, tx - s * 0.06, y, 0, 0x25282a);
    for (const q of [-1, 1]) c.caja(0.02, 0.5, 0.05, tx - s * 0.06, 3.75, q * 0.29, 0x25282a);
    c.geo(new THREE.TorusGeometry(0.24, 0.02, 6, 18), 0xc64a26, tx - s * 0.34, 3.5, 0, Math.PI / 2);
    o.choque(px - 0.12, px + 0.12, -0.12, 0.12, 4, true);
    // Arquería verde de futbolito, arrimada al muro
    const gx = s * (l - 0.7), V = 0x5fae3c;
    for (const q of [-0.95, 0.95]) c.tubo([gx, Y0, q], [gx, Y0 + 1, q], 0.04, 0.04, V, 7).tubo([gx, Y0 + 1, q], [gx + s * 0.4, Y0, q], 0.03, 0.03, V, 6);
    c.tubo([gx, Y0 + 1, -0.95], [gx, Y0 + 1, 0.95], 0.04, 0.04, V, 7);
  }
  // Torres de luz en las esquinas
  for (const [u, v] of [[-l - 0.35, a + 0.35], [l + 0.4, a + 0.5], [-l - 0.3, -a - 0.4], [l + 0.4, -a - 0.4]]) {
    c.cil(0.06, 0.1, 8.4, u, 4.2, v, 0x9aa0a2, 9);
    const g = Math.atan2(-u, -v);
    c.caja(0.75, 0.5, 0.16, u, 8.4, v, 0x4c4f4e, { ry: g, rx: 0.5 });
    o.capas.noche.caja(0.62, 0.38, 0.05, u + Math.sin(g) * 0.1, 8.36, v + Math.cos(g) * 0.1, 0xfff4d8, { ry: g, rx: 0.5 });
    o.faroles.push([x + u + Math.sin(g) * 5, 8.2, z + v + Math.cos(g) * 5, 11]);
    o.choque(u - 0.12, u + 0.12, v - 0.12, v + 0.12, 8, true);
  }
  // Franja de monte alto pegada al muro norte (foto del terreno) y maleza al este y al sur
  for (let k = 0; k < 210; k++) mata(o, r, r.entre(-l + 4.5, l + 0.5), -a - r.entre(0.9, 2.9), r.entre(0.6, 1.5), Y0, r.de([0xffffff, 0xe6f0c8, 0xfff0d0]));
  for (let k = 0; k < 34; k++) arbusto(o, r, r.entre(-l + 5, l), -a - r.entre(1.1, 2.3), r.entre(0.4, 0.85), r.de([0x7f9150, 0x8a9a5a, 0x6d8442]));
  for (let k = 0; k < 60; k++) mata(o, r, l + r.entre(0.4, 2.2), r.entre(-a - 1, a - 7), r.entre(0.3, 0.8), 0);
  arbol(o, r, -l - 3, -a - 1.6, { alto: 2.6, copa: 2, cargada: true });
}

// ───────────────────────── Tendido eléctrico ─────────────────────────
function postes(o, r, lineas, enCalle) {
  const cable = (a, b, flecha) => {
    let p = null;
    for (let i = 0; i <= 10; i++) {
      const t = i / 10, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - flecha * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
      if (p) o.cables.push(...p, ...q);
      p = q;
    }
  };
  /** Línea de postes; `calle` es hacia dónde queda la calzada. */
  const linea = (puntos, calle, desde = null) => {
    let previo = desde;
    for (const [x, z] of puntos) {
      o.en(x, z);
      const c = o.capas.color, inc = r.entre(-0.012, 0.012), enX = calle[0] === 0, metal = r.si(0.4), h = 8.2;
      if (metal) c.cil(0.09, 0.14, h, 0, h / 2, 0, 0x8a675b, 9, inc, 0, inc); else c.cil(0.1, 0.16, h, 0, h / 2, 0, r.de([0x6b5a4c, 0x75675a]), 8, inc, 0, inc);
      c.cil(0.2, 0.26, 0.6, 0, 0.35, 0, r.de([0xe2ded4, 0xb9b3a6]), 8);
      for (const y of [7.7, 6.9]) c.caja(enX ? 0.1 : 1.9, 0.11, enX ? 1.9 : 0.1, 0, y, 0, 0x5d4e42);
      for (const k of [-0.85, -0.45, 0.45, 0.85]) c.cil(0.04, 0.06, 0.16, enX ? 0 : k, 7.84, enX ? k : 0, 0xcdd3d2, 6);
      o.col.agregar(x - 0.16, x + 0.16, z - 0.16, z + 0.16, 7, true);
      const [dx, dz] = calle;
      c.tubo([0, 6.3, 0], [dx * 1.9, 6.9, dz * 1.9], 0.04, 0.03, 0x8d8f8e, 6).caja(0.5, 0.12, 0.26, dx * 2.1, 6.9, dz * 2.1, 0xb9bcbb, { ry: enX ? Math.PI / 2 : 0 });
      o.capas.noche.caja(0.36, 0.05, 0.2, dx * 2.1, 6.82, dz * 2.1, 0xffe2b0, { ry: enX ? Math.PI / 2 : 0 });
      o.faroles.push([x + dx * 2.1, 6.75, z + dz * 2.1, 7.5]);
      if (r.si(0.35)) c.cil(0.3, 0.3, 0.9, enX ? 0.38 : 0, 6, enX ? 0 : 0.38, 0x8a8d8c, 10); // transformador
      if (r.si(0.5)) c.caja(0.35, 0.45, 0.16, dx * 0.2, 1.9, dz * 0.2, 0xd0d2d0); // caja de medidores
      if (r.si(0.6)) c.geo(new THREE.TorusGeometry(0.28, 0.03, 5, 12), 0x1d1b1b, 0.1, 5.7, 0.1, 0, r() * 3, 0); // rollo de cable
      if (previo) {
        const q = ([a, b], k, y) => (enX ? [a, y, b + k] : [a + k, y, b]);
        for (const k of [-0.85, -0.45, 0.45, 0.85]) cable(q(previo, k, 7.9), q([x, z], k, 7.9), r.entre(0.35, 0.75));
        for (const k of [-0.7, 0, 0.7]) cable(q(previo, k, 6.95), q([x, z], k, 6.95), r.entre(0.4, 0.9));
        cable(q(previo, 0, 6), q([x, z], 0, 6), r.entre(0.7, 1.2));
        cable(q(previo, 0, 5.6), q([x, z], 0, 5.75), r.entre(0.6, 1.4));
      }
      for (let k = 0; k < 4; k++) { // acometidas: a las casas de este lado y cruzando la calle
        const s = k < 2 ? -4 : enX ? 12.5 : 14, d = r.entre(-9, 9);
        const ex = x + dx * s + (enX ? d : 0), ez = z + dz * s + (enX ? 0 : d);
        if (!enCalle(ex, ez) && !enCancha(ex, ez)) cable([x, 6.4, z], [ex, r.entre(3.2, 4.2), ez], r.entre(0.2, 0.5));
      }
      previo = [x, z];
    }
  };
  for (const l of lineas) linea(...l);
}
const pts = (f, a, b, paso, enX) => Array.from({ length: Math.floor((b - a) / paso) + 1 }, (_, i) => (enX ? [a + i * paso, f] : [f, a + i * paso]));
const LINEAS_BASE = [
  [pts(-63, -108, 74, 26, false), [-1, 0]], // avenida
  [pts(25.1, -56, 52, 21.5, true), [0, -1]], // calle del auto lavado
  [pts(-113, -112, 56, 28, true), [0, -1]],
  [pts(-66.9, -112, 100, 29, true), [0, -1]],
  [pts(66.9, -112, 100, 29, true), [0, 1]],
  [pts(-117, -100, 64, 27, false), [-1, 0]],
  [[[58.4, -44.5], [58.4, -72]], [1, 0]],
  [[[-15.4, -33], [-15.4, -2], [-15.4, 13.5]], [1, 0]],
  [[[68.7, -36], [68.7, -8], [68.7, 29.5], [68.7, 52.6]], [-1, 0]],
];

// ───────────────────────── Patio del puerto (zona restringida) ─────────────────────────
function patioPuerto(o, r) {
  const { x, z, mx, mz } = LUGARES.restringida;
  o.en(x, z);
  const { color: c, zinc, pintura } = o.capas;
  suelo(o, 'acera', -mx - 0.5, mx + 0.5, -mz - 0.5, mz + 0.5, Y0 + 0.004, 0xc9c2b4);
  const muro = (w, d, a, b) => {
    o.p('bloque', w, 3, d, a, Y0 + 1.5, b);
    o.choque(a - w / 2, a + w / 2, b - d / 2, b + d / 2, 3.1);
    const largo = Math.max(w, d);
    for (let k = -largo / 2 + 0.3; k < largo / 2; k += 0.75) c.geo(new THREE.TorusGeometry(0.26, 0.018, 3, 7), 0xb9bdbd, a + (w > d ? k : 0), Y0 + 3.2, b + (w > d ? 0 : k), 0, w > d ? 1.2 : 0.4);
  };
  const L = mx + 0.4, M = mz + 0.4;
  muro(L * 2, 0.25, 0, -M); muro(L * 2, 0.25, 0, M); muro(0.25, M * 2, L, 0);
  muro(0.25, M - 4.5, -L, -(M + 4.5) / 2); muro(0.25, M - 4.5, -L, (M + 4.5) / 2); // portón abierto de 9 m al oeste
  c.caja(2.2, 2.5, 2.2, -L + 2, Y0 + 1.25, 6.6, 0xe5dcc6).caja(2.24, 0.9, 1.7, -L + 2, Y0 + 1.6, 6.6, 0x27323a).caja(2.8, 0.15, 2.8, -L + 2, Y0 + 2.6, 6.6, 0x8d8373);
  o.choque(-L + 0.9, -L + 3.1, 5.5, 7.7, 2.6);
  for (let i = 0; i < 7; i++) c.barra([-L + 0.4, 1.1 + i * 0.75, 4.2 - i * 0.18], [-L + 0.4, 1.1 + (i + 1) * 0.75, 4.2 - (i + 1) * 0.18], 0.13, i % 2 ? 0xeae4d5 : 0xb3261e);
  for (const s of [-1, 1]) o.cartel('ZONA RESTRINGIDA\nPROHIBIDO EL PASO', 5, 1.5, -L - 0.16, 2, s * 9.5, { fondo: '#e8c23a', tinta: '#1c1a17', borde: '#b3261e' }, -Math.PI / 2);
  for (let i = 0; i < 9; i++) pintura.caja(0.5, 0.006, 0.55, -L + 0.5, Y0 + 0.012, -4 + i, i % 2 ? 0x24211f : 0xd8a927);
  const cols = [0xb5482f, 0x2e6c8e, 0x3f7a55, 0xd29a35, 0x8a3b32, 0x5d6f7c];
  const cont = (a, b, y, giro) => {
    const [w, d] = giro ? [2.5, 6.2] : [6.2, 2.5], k = r.de(cols);
    zinc.caja(w, 2.5, d, a, Y0 + 1.27 + y * 2.55, b, k, { uv: 2.4 });
    for (const s of [-1, 1]) for (const q of [-1, 1]) c.caja(0.16, 2.54, 0.16, a + (s * w) / 2, Y0 + 1.27 + y * 2.55, b + (q * d) / 2, tono(k, 0.7));
    if (y === 0) o.choque(a - w / 2, a + w / 2, b - d / 2, b + d / 2, 5);
  };
  for (const [a, b, h, g] of [[-7, -13.5, 2, 0], [0, -13.5, 3, 0], [7, -13.5, 2, 0], [15, -9, 2, 1], [15, 0, 3, 1], [15, 8, 1, 1], [3.5, -4.5, 2, 0], [3.5, 3, 1, 0], [-4, 13, 2, 0], [4, 13, 2, 0]]) for (let y = 0; y < h; y++) cont(a, b, y, g);
}

// ───────────────────────── Malecón ─────────────────────────
/** Farol de paseo de dos brazos. `brazos`: hacia dónde alumbra, en z. */
function farol(o, x, z, brazos = [-1, 1]) {
  o.en(x, z);
  const c = o.capas.color, H = 5.6;
  c.cil(0.2, 0.28, 0.5, 0, Y0 + 0.25, 0, 0xe9dfc8, 10).cil(0.06, 0.09, H, 0, Y0 + H / 2, 0, 0x1f5a62, 9).geo(new THREE.IcosahedronGeometry(0.12, 1), 0x1f5a62, 0, Y0 + H + 0.08, 0);
  for (const s of brazos) {
    c.tubo([0, Y0 + H - 0.5, 0], [0, Y0 + H, s * 0.7], 0.035, 0.035, 0x1f5a62, 6).tubo([0, Y0 + H, s * 0.7], [0, Y0 + H - 0.05, s * 1.5], 0.035, 0.03, 0x1f5a62, 6);
    c.cil(0.08, 0.3, 0.16, 0, Y0 + H - 0.05, s * 1.5, 0x1f5a62, 12);
    o.capas.noche.geo(new THREE.SphereGeometry(0.21, 10, 6), 0xffe3ae, 0, Y0 + H - 0.17, s * 1.5);
    o.faroles.push([x, Y0 + H - 0.4, z + s * 1.5, 7.5, false, 0.5]);
  }
  o.choque(-0.16, 0.16, -0.16, 0.16, 5, true);
}

/** Paseo de la costa: ancho, abierto hacia la playa y con luz propia. */
function malecon(o, r) {
  const x0 = LIMITE.x0 - 24, x1 = LIMITE.x1 + 44, ancho = BORDE - MAR;
  // Piso en franjas: borde claro contra la calle, paseo central y camino junto al mar
  for (let x = x0; x < x1; x += 32) {
    const f = Math.min(x1, x + 32);
    o.en((x + f) / 2, -MAR - ancho / 2);
    o.ctx.base.identity();
    for (const [a, b, col] of [[0, 1.2, 0xfff2da], [1.2, 9, 0xf3e2c4], [9, 9.7, 0x9cc4c0], [9.7, 17, 0xf3e2c4], [17, 17.7, 0x9cc4c0], [17.7, ancho, 0xffefd4]]) suelo(o, 'acera', x, f, -MAR - b, -MAR - a, Y0, col);
    suelo(o, 'tierra', x, f, -BORDE - 6, -BORDE, 0.0, 0xfff0cf); // base de la arena, por si una rampa deja ver el borde
  }
  // Playa en declive, con la misma pendiente que usa alturaSuelo
  for (let x = x0; x < x1; x += 16) {
    o.en(x + 8, -BORDE - 14);
    o.ctx.base.identity();
    for (let k = 0; k < 7; k++) {
      const a = -BORDE - k * 4, b = a - 4, ya = arena(a), yb = arena(b), t = tono(k > 1 ? 0xd2b27c : 0xe6cb95, 0.97 + 0.05 * Math.sin(x * 0.4 + k * 1.7));
      o.capas.color.quad([x, ya, a], [x + 16, ya, a], [x + 16, yb, b], [x, yb, b], t);
    }
  }
  // Murito bajo con bajadas a la playa frente a cada calle
  const abierto = [...BAJADAS.map((x) => [x - ANCHO_BAJADA / 2, x + ANCHO_BAJADA / 2]), [MUELLE.x - MUELLE.medio, MUELLE.x + MUELLE.medio]].sort((a, b) => a[0] - b[0]);
  let desde = x0;
  for (const [a, b] of [...abierto, [x1, x1]]) {
    const n = Math.max(1, Math.round((a - desde) / 4)), l = (a - desde) / n;
    for (let k = 0; k < n; k++) {
      o.en(desde + (k + 0.5) * l, -BORDE);
      o.capas.color.caja(l, 0.46, 0.4, 0, Y0 + 0.23, 0, 0xf4ead2).caja(l, 0.08, 0.56, 0, Y0 + 0.5, 0, 0xfffaf0);
      if (k % 2 === 0) o.capas.color.caja(0.5, 0.72, 0.58, -l / 2 + 0.25, Y0 + 0.36, 0, 0x2f9aa0);
    }
    o.col.agregar(desde, a, -BORDE - 0.22, -BORDE + 0.22, 0.65, true);
    if (b > a) { // rampa de concreto
      o.en((a + b) / 2, -BORDE);
      if (b < x1 && a !== MUELLE.x - MUELLE.medio) o.capas.color.quad([-(b - a) / 2, Y0 + 0.01, 0.3], [(b - a) / 2, Y0 + 0.01, 0.3], [(b - a) / 2, arena(-BORDE - 3) + 0.02, -3], [-(b - a) / 2, arena(-BORDE - 3) + 0.02, -3], 0xddd2ba);
    }
    desde = b;
  }
  // Muelle mirador
  const M = MUELLE, L = M.z1 - M.z0;
  o.en(M.x, (M.z0 + M.z1) / 2);
  for (let k = 0; k < L / 0.5; k++) o.capas.color.caja(M.medio * 2, 0.09, 0.46, 0, Y0 - 0.045, -L / 2 + 0.25 + k * 0.5, tono(0xb98d5e, r.entre(0.88, 1.08)));
  for (let k = 0; k <= 6; k++) for (const s of [-1, 1]) o.capas.color.cil(0.13, 0.13, 3.4, s * (M.medio - 0.2), -1.6, -L / 2 + (k * L) / 6, 0x7a5a3c, 8);
  const baranda = (ax, az, bx, bz) => {
    const n = Math.round(Math.hypot(bx - ax, bz - az) / 2);
    for (let k = 0; k <= n; k++) o.capas.color.cil(0.045, 0.045, 1, ax + ((bx - ax) * k) / n, Y0 + 0.5, az + ((bz - az) * k) / n, 0xf4ead2, 7);
    for (const y of [0.5, 1]) o.capas.color.tubo([ax, Y0 + y, az], [bx, Y0 + y, bz], 0.035, 0.035, 0xf4ead2, 6);
    o.choque(Math.min(ax, bx) - 0.08, Math.max(ax, bx) + 0.08, Math.min(az, bz) - 0.08, Math.max(az, bz) + 0.08, 1.15, true);
  };
  baranda(-M.medio, -L / 2, -M.medio, L / 2); baranda(M.medio, -L / 2, M.medio, L / 2); baranda(-M.medio, -L / 2, M.medio, -L / 2);
  for (const s of [-1, 1]) farol(o, M.x + s * (M.medio - 0.35), M.z0 + 0.5, [1]);
  farol(o, M.x - M.medio + 0.35, M.z0 + 13, [1]);

  // Faroles: una hilera alumbra la calle y el paseo; la otra, el camino junto al mar
  for (let x = -136; x <= 122; x += 17.2) { farol(o, x, -MAR - 1.6); farol(o, x + 8.6, -BORDE + 1.6, [1]); }

  // Palmas en jardineras, bancos mirando al mar y papeleras
  const libre = (x) => Math.abs(x - LUGARES.malecon.x) > 11;
  for (let i = -6; i <= 5; i++) {
    const x = i * 21 + 4;
    if (!libre(x)) continue;
    o.en(x, -MAR - 13.3);
    const c = o.capas.color;
    c.cil(1.15, 1.25, 0.42, 0, Y0 + 0.21, 0, 0xf4ead2, 14).cil(1, 1, 0.04, 0, Y0 + 0.43, 0, 0x7a6244, 14);
    palmera(o, r, 0, 0);
    for (let q = 0; q < 4; q++) mata(o, r, r.entre(-0.7, 0.7), r.entre(-0.7, 0.7), r.entre(0.3, 0.5), 0.55);
    o.choque(-1, 1, -1, 1, 0.6, true);
    o.choque(-0.2, 0.2, -0.2, 0.2, 5, true);
    if (libre(x + 8)) {
      c.caja(2.2, 0.1, 0.6, 7, Y0 + 0.46, -5.4, 0xb7694a).caja(2.2, 0.5, 0.09, 7, Y0 + 0.8, -5.08, 0xb7694a);
      for (const q of [-0.8, 0.8]) c.caja(0.16, 0.44, 0.52, 7 + q, Y0 + 0.22, -5.4, 0xe9dfc8);
      c.cil(0.24, 0.2, 0.7, 9, Y0 + 0.35, -5.3, 0x2f9aa0, 10);
      o.choque(5.9, 8.1, -5.75, -5, 0.95, true);
    }
  }
  // Sombrillas y toldos en la arena
  for (const [x, col] of [[-88, 0xd9552c], [-82, 0x2f9aa0], [-55, 0xf0b52c], [-20, 0x2f9aa0], [-15, 0xd9552c], [12, 0xf0b52c], [76, 0xd9552c], [82, 0x2f9aa0]]) {
    const z = -BORDE - 4.5, y = arena(z);
    o.en(x, z);
    const c = o.capas.color;
    c.cil(0.035, 0.035, 2.3, 0, y + 1.15, 0, 0xf4f1e8, 7).cil(0.05, 1.5, 0.45, 0, y + 2.3, 0, col, 10);
    c.caja(0.62, 0.07, 1.7, 1.1, y + 0.3, 0.1, 0xf4f1e8).caja(0.62, 0.07, 0.7, 1.1, y + 0.52, 1.1, 0xf4f1e8, { rx: -0.7 });
    o.choque(-0.1, 0.1, -0.1, 0.1, 2.2, true);
  }
  // Las letras, de cara al paseo, donde la avenida del medio llega al mar
  o.en(12, -BORDE + 3.2);
  o.capas.color.caja(19, 0.4, 1, 0, Y0 + 0.2, 0, 0xf4ead2);
  for (const g of [0, Math.PI]) o.cartel('PUERTO CABELLO', 19, 2.5, 0, Y0 + 1.6, g ? -0.05 : 0.05, { fondo: null, tinta: '#d9552c' }, g);
  o.choque(-9.5, 9.5, -0.5, 0.5, 0.95, true);
}

// ───────────────────────── Malecón, mar, monte y el cerro ─────────────────────────
function alrededores(o, r) {
  // (los que caían en el terreno de La Zulia se mudan al otro lado de la trocha)
  // Monte del este: entre las casas y la trocha, y al otro lado hasta el cerro
  for (let k = 0; k < 62; k++) {
    const este = k > 34, x0 = este ? r.entre(119, 125.5) : r.entre(84, 104), z = este ? r.entre(-60, 88) : r.entre(-50, 38), x = despejado(x0, z) ? 119 + ((x0 * 7) % 6) : x0;
    o.en(x, z);
    if (r.si(0.55)) arbol(o, r, 0, 0, { alto: r.entre(2.6, 4.6), copa: r.entre(2.2, 3.7), tipo: r.si(0.25) ? 'nim' : 'mango' });
    else for (let q = 0; q < 3; q++) arbusto(o, r, r.entre(-1.5, 1.5), r.entre(-1.5, 1.5), r.entre(0.7, 1.6), r.de([0x5f7d38, 0x7a8c48, 0x4f6d30]));
    for (let q = 0; q < 6; q++) mata(o, r, r.entre(-3, 3), r.entre(-3, 3), r.entre(0.4, 1.1));
  }
  // Árboles que asoman por encima de los patios
  for (const [x, z] of [[-40, -20], [-26, -52], [-97, -8], [-97, 46], [-30, 46.5], [22, 46.5], [-88, -95], [-24, -95], [16, -95], [44, -95], [90, 58]]) { o.en(x, z); arbol(o, r, 0, 0, { alto: 5.2, copa: 3.6 }); if (r.si(0.5)) palmera(o, r, 3, 1); }
  o.en(75, -6); palmera(o, r, 0, -2); palmera(o, r, 2.5, 2); // las palmas detrás del muro de ranuras
  malecon(o, r);
  o.en(0, 0);
  const c = o.capas.color;
  // Puerto a lo lejos: muelle, grúas pórtico, barco y castillo
  c.caja(120, 2, 22, 175, 0, -235, 0x8d8579);
  for (const gx of [135, 165, 200]) {
    for (const [a, b] of [[-6, -5], [6, -5], [6, 5], [-6, 5]]) c.barra([gx + a, 0, -235 + b], [gx + a, 26, -235 + b], 0.9, 0xc4512f);
    c.caja(13, 1.2, 11, gx, 26, -235, 0xc4512f).barra([gx, 27, -222], [gx, 27, -272], 1.3, 0xd86a3f).barra([gx, 38, -238], [gx, 27, -268], 0.4, 0xc4512f).barra([gx, 26, -238], [gx, 38, -238], 0.8, 0xc4512f);
  }
  c.hexa([-262, -250, 52, 52], [-264, -248, 58, 58], -1, 6, 0x2d3f52, 60);
  for (let i = 0; i < 13; i++) for (let j = 0; j < 3; j++) if (r.si(0.85)) c.caja(6.4, 2.7, 9, 12 + i * 6.8, 7.4 + j * 2.8, -256, r.de([0xb5482f, 0x2e6c8e, 0x3f7a55, 0xd29a35, 0xc9c2b4]));
  c.caja(8, 13, 10, 106, 12, -256, 0xe9e2d2);
  o.en(-110, -240);
  o.capas.color.cil(26, 29, 9, 0, 3, 0, 0xc2a679, 8).cil(3, 3.4, 9, 0, 11, 0, 0xcdb48a, 8).caja(0.3, 9, 0.3, 0, 19, 0, 0x55504d);
  for (let i = 0; i < 4; i++) o.capas.color.cil(5, 6, 11, Math.cos(i * 1.57 + 0.78) * 25, 4, Math.sin(i * 1.57 + 0.78) * 25, 0xb3966a, 6);
  cerro(o, r);
}

/** El cerro verde que rodea el barrio por el este, el sur y el oeste. */
function cerro(o, r) {
  const N = 150, ANILLOS = [[0, 0], [12, 0.06], [28, 0.17], [48, 0.36], [70, 0.58], [94, 0.79], [120, 0.94], [146, 1], [190, 0.8]], a0 = -0.62, a1 = Math.PI + 0.62;
  const cumbre = (k) => 50 + 15 * Math.sin(k * 0.12) + 8 * Math.sin(k * 0.29 + 1) + 3.5 * Math.sin(k * 0.55);
  const punto = (i, k) => {
    const a = a0 + (i / N) * (a1 - a0), cx = Math.cos(a), cz = Math.sin(a), [d, f] = ANILLOS[k];
    // El pie del cerro bordea el rectángulo del barrio
    const base = Math.min(cx > 0 ? 134 / cx : cx < 0 ? -152 / cx : 1e9, cz > 0.02 ? (LIMITE.z1 + 7) / cz : 1e9, 300), R = base + d + (k ? 5 * Math.sin(i * 0.33 + k * 0.6) : 0);
    const borde = Math.sin(Math.min(1, Math.min(i, N - i) / 22) * (Math.PI / 2)), quebrada = Math.sin(i * 0.5 + k * 0.4) * 4.5 * f * (1 - f * 0.5) + (r() - 0.5) * 1.6 * f;
    const pico = 34 * Math.exp(-(((a - 1.85) / 0.32) ** 2)) + 16 * Math.exp(-(((a - 0.6) / 0.3) ** 2)); // el del fondo de la avenida y el de la casa azul
    return [cx * R, (cumbre(i) * f + quebrada + pico * f) * borde - (k ? 0 : 0.6), cz * R];
  };
  const M = Array.from({ length: N + 1 }, (_, i) => ANILLOS.map((_a, k) => punto(i, k)));
  // Malla propia con normales suaves
  const pos = [], uv = [], col = [], ind = [], K = ANILLOS.length, e = MEDIDA.cerro, tinte = new THREE.Color();
  M.forEach((f, i) => f.forEach(([x, y, z], k) => {
    pos.push(x, y, z); uv.push((x + y * 0.4) / e, (z + y * 0.6) / e);
    tinte.setHex(0xffffff).multiplyScalar(0.92 + 0.1 * Math.sin(i * 0.22 + k * 0.8) + 0.05 * Math.sin(i * 0.7));
    col.push(tinte.r, tinte.g, tinte.b);
    if (i < N && k < K - 1) { const a = i * K + k, b = a + K; ind.push(a, a + 1, b, b, a + 1, b + 1); }
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(ind);
  g.computeVertexNormals();
  o.mats.cerro.side = THREE.DoubleSide;
  o.escena.add(new THREE.Mesh(g, o.mats.cerro));
  const falda = (u, v) => {
    const i = Math.min(N - 1, Math.floor(u)), k = Math.min(K - 2, Math.floor(v)), a = u - i, b = v - k;
    return [0, 1, 2].map((q) => (M[i][k][q] * (1 - a) + M[i + 1][k][q] * a) * (1 - b) + (M[i][k + 1][q] * (1 - a) + M[i + 1][k + 1][q] * a) * b);
  };
  // Terreno plano entre la última hilera y el pie del cerro
  o.en(0, 0);
  o.capas.color.caja(330, 0.1, 130, -10, -0.02, LIMITE.z1 + 66, 0x7a6f45);
  for (const [x, w] of [[LIMITE.x1 + 30, 60], [LIMITE.x0 - 31, 60]]) o.capas.color.caja(w, 0.1, LIMITE.z1 + 140, x, -0.02, (LIMITE.z1 - 128) / 2, 0x7a6f45);
  // Monte tupido: copas redondas de lejos
  for (let i = 0; i < 1500; i++) {
    const [x, y, z] = falda(r.entre(3, N - 3), r() < 0.4 ? r.entre(0.1, 2) : r.entre(1, 7)), t = r.entre(1.4, 3.6);
    o.en(x, z);
    o.capas.color.geo(new THREE.IcosahedronGeometry(1, 0), r.de([0x4f6235, 0x5b6d3c, 0x475c33, 0x6d7443]), 0, y + t * 0.25, 0, 0, r() * 3, 0, t, t * 0.75, t);
  }
  // Torres de alta tensión en las cimas
  for (const u of [58, 76, 108]) {
    const [x, y, z] = falda(u, 6);
    o.en(x, z);
    const c = o.capas.color;
    for (const [a, b] of [[-3, -3], [3, -3], [3, 3], [-3, 3]]) c.barra([a, y - 2, b], [a * 0.12, y + 22, b * 0.12], 0.32, 0x8d9499);
    for (const q of [13, 17, 21]) c.caja(9, 0.35, 0.35, 0, y + q, 0, 0x8d9499);
  }
}

function cielo(escena) {
  const t = texturaCanvas(16, 512, (g, w, h) => {
    const l = g.createLinearGradient(0, 0, 0, h);
    for (const [p, c] of [[0, '#1d4a8f'], [0.28, '#2f66ad'], [0.4, '#5790cb'], [0.47, '#93bbdf'], [0.5, '#c3d9e8'], [1, '#c3d9e8']]) l.addColorStop(p, c);
    g.fillStyle = l;
    g.fillRect(0, 0, w, h);
  });
  const grupo = new THREE.Group();
  const domo = new THREE.Mesh(new THREE.SphereGeometry(560, 24, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false }));
  domo.renderOrder = -10;
  grupo.add(domo);
  const halo = texturaCanvas(256, 256, (g) => {
    const l = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [p, c] of [[0, 'rgba(255,255,255,1)'], [0.12, 'rgba(255,255,248,1)'], [0.2, 'rgba(255,255,240,.4)'], [1, 'rgba(255,255,255,0)']]) l.addColorStop(p, c);
    g.fillStyle = l;
    g.fillRect(0, 0, 256, 256);
  });
  const sol = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, fog: false, depthWrite: false }));
  sol.position.set(250, 400, 262);
  sol.scale.setScalar(130);
  grupo.add(sol);
  // Nubes sueltas de mediodía: borlas suaves pintadas en un lienzo
  const r = crearAzar(77), nubes = new THREE.Group();
  const formas = [0, 1, 2].map(() => texturaCanvas(512, 256, (g) => {
    for (let k = 0; k < 70; k++) {
      const u = r() * 2 - 1, x = 256 + u * 185, y = 150 - r() * 70 * (1 - u * u) + r.entre(-8, 14), q = r.entre(14, 52) * (1.15 - Math.abs(u)), l = g.createRadialGradient(x, y, 0, x, y, q);
      l.addColorStop(0, `rgba(255,255,255,${r.entre(0.12, 0.34)})`);
      l.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = l;
      g.fillRect(0, 0, 512, 256);
    }
  }));
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 6.283 + r(), R = 520, w = r.entre(120, 260);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: formas[i % 3], fog: false, depthWrite: false, opacity: r.entre(0.55, 0.95) }));
    s.position.set(Math.cos(a) * R, r.entre(110, 300), Math.sin(a) * R);
    s.scale.set(w, w * 0.42, 1);
    s.renderOrder = -9;
    nubes.add(s);
  }
  grupo.add(nubes);
  escena.add(grupo);
  return { grupo, nubes, boveda: domo, disco: sol };
}

function crearMar(escena) {
  const g = new THREE.PlaneGeometry(900, 330, 60, 24).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshPhongMaterial({ color: 0x1f8f9c, flatShading: true, shininess: 60, specular: 0x9fb8c0 }));
  m.position.set(0, -0.85, -BORDE - 7 - 165);
  escena.add(m);
  // Las olas las mueve la tarjeta gráfica
  const reloj = { value: 0 };
  m.material.onBeforeCompile = (s) => {
    s.uniforms.reloj = reloj;
    s.vertexShader = `uniform float reloj;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.y += sin(position.x * 0.09 + reloj * 1.1) * 0.28 + sin(position.z * 0.17 + position.x * 0.05 - reloj * 1.4) * 0.25;`);
  };
  return (t) => { reloj.value = t; };
}

// ───────────────────────── Vida de calle y puntos de referencia ─────────────────────────
function vidaDeCalle(o, r) {
  const c = () => o.capas.color;
  // Banderines de la cuadra: sobre la calle del autolavado, la bolsa y la avenida
  for (const [a, b] of [[[-52, 5.4, 14.6], [-46, 5.2, 25.4]], [[-6, 5.3, 14.8], [0, 5.3, 25.4]], [[24, 5.2, 14.8], [30, 5.2, 25.4]], [[-77.6, 5.8, 2], [-62.4, 5.8, 8]], [[-77.6, 5.8, 34], [-62.4, 5.8, 28]]]) { o.en((a[0] + b[0]) / 2, (a[2] + b[2]) / 2); o.ctx.base.identity(); banderines(o, a, b); }
  // Ropa tendida en los patios de adelante de la vereda y la calle de tierra
  for (const [x, z, giro, w] of [[-18.6, -11, Math.PI / 2, 4], [69.6, 27, Math.PI / 2, 4.5], [69.6, 36, Math.PI / 2, 3.6], [-60.4, -52, Math.PI / 2, 4]]) {
    o.en(x, z, giro);
    for (const s of [-1, 1]) c().cil(0.035, 0.04, 2.1, (s * w) / 2, Y0 + 1.05, 0, 0x8f8069, 7);
    tendedero(o, r, [-w / 2, Y0 + 2, 0], [w / 2, Y0 + 2, 0], Math.round(w * 1.4));
  }
  // Pozos que dejó la lluvia en la tierra: barro alrededor y agua que refleja el cielo
  for (const [x, z, t] of [[58, -8, 1.2], [63, 33, 1.6], [16, -36, 1.4], [41, -33, 1.1], [-5, -24, 1], [90, 46, 1.5], [111, -20, 1.4], [109.5, 22, 1.2]]) {
    o.en(x, z, r() * 3);
    o.capas.pintura.geo(new THREE.CircleGeometry(t, 14), 0x8f7850, 0, 0.012, 0, -Math.PI / 2, 0, 0, 1.25, 0.8, 1).geo(new THREE.CircleGeometry(t * 0.72, 14), 0x9fb6c2, 0.05, 0.016, 0, -Math.PI / 2, 0, 0, 1.2, 0.72, 1);
  }
  // Pisé pintado con tiza en la bolsa, y las piedras de la caimanera
  o.en(-9, 8.6);
  for (const [a, b] of [[0, 0], [0, 0.55], [-0.28, 1.1], [0.28, 1.1], [0, 1.65], [-0.28, 2.2], [0.28, 2.2]]) for (const [w, d, u, v] of [[0.5, 0.04, 0, -0.25], [0.5, 0.04, 0, 0.25], [0.04, 0.5, -0.25, 0], [0.04, 0.5, 0.25, 0]]) o.capas.pintura.caja(w, 0.004, d, a + u, 0.018, b + v, 0xf2f0e6);
  // Bodega con su nevera, cajas de verdura y el aviso de hielo
  o.en(-61.3, -30.5, -Math.PI / 2);
  c().caja(0.75, 1.75, 0.62, -1.2, Y0 + 0.88, 0, 0xc7362c).caja(0.62, 1.15, 0.03, -1.2, Y0 + 1.05, 0.32, 0x24343c).caja(0.7, 0.2, 0.03, -1.2, Y0 + 1.64, 0.32, 0xf4f1e8);
  for (const [a, k] of [[-0.35, 0xe8b93a], [0.25, 0x5f8f3a], [0.85, 0xc2502e]]) { c().caja(0.52, 0.26, 0.4, a, Y0 + 0.13, 0.05, 0x9a7a4c); for (let q = 0; q < 8; q++) c().geo(new THREE.IcosahedronGeometry(0.075, 0), k, a + r.entre(-0.18, 0.18), Y0 + 0.29, 0.05 + r.entre(-0.12, 0.12)); }
  o.cartel('BODEGA LA ESQUINA', 2.4, 0.42, 0, Y0 + 2.45, 0.05, { fondo: '#f0c21f', tinta: '#7a1f18' });
  o.cartel('HIELO', 0.7, 0.3, -1.2, Y0 + 1.35, 0.35, { fondo: '#ffffff', tinta: '#1f5fae' });
  o.choque(-1.6, 1.15, -0.32, 0.36, 1.2, true);
  // Barbería de acera: silla, espejo y el poste de rayas
  o.en(-78.4, -20, Math.PI / 2);
  c().cil(0.22, 0.26, 0.1, 0, Y0 + 0.05, 0.1, 0x9aa0a2, 14).cil(0.05, 0.05, 0.4, 0, Y0 + 0.28, 0.1, 0xb9bec0, 8).caja(0.55, 0.12, 0.5, 0, Y0 + 0.5, 0.1, 0x8f1f1f).caja(0.55, 0.6, 0.1, 0, Y0 + 0.85, 0.36, 0x8f1f1f).caja(0.7, 0.9, 0.04, 0, Y0 + 1.5, -0.72, 0x5b3f24).caja(0.6, 0.8, 0.05, 0, Y0 + 1.5, -0.71, 0xa9c4cc);
  for (let i = 0; i < 6; i++) c().cil(0.09, 0.09, 0.13, 0.75, Y0 + 1.1 + i * 0.13, -0.6, [0xb3261e, 0xf4f1e8, 0x1f4fa4][i % 3], 12);
  o.cartel('BARBERÍA EL FLOW', 1.9, 0.4, 0, Y0 + 2.3, -0.68, { fondo: '#16283f', tinta: '#ffffff', borde: '#b3261e' });
  // Dominó bajo la mata: mesa, sillas y las piedras
  o.en(-15.4, -7.6);
  c().caja(0.85, 0.04, 0.85, 0, Y0 + 0.72, 0, 0x7a5a38);
  for (const a of [-1, 1]) for (const b of [-1, 1]) c().caja(0.05, 0.7, 0.05, a * 0.36, Y0 + 0.35, b * 0.36, 0x5b3f24);
  for (let i = 0; i < 9; i++) c().caja(0.05, 0.012, 0.1, -0.28 + i * 0.07, Y0 + 0.75, Math.sin(i * 0.9) * 0.12, 0xf6f3ea, { ry: i % 3 ? 0 : 1.57 });
  [[0, -0.8, 0], [0.8, 0, -Math.PI / 2], [0, 0.8, Math.PI], [-0.8, 0, Math.PI / 2]].forEach(([a, b, g], i) => silla(c(), a, Y0, b, g, i % 2 ? 0x2f6da8 : 0xf2f1ec));
  o.choque(-0.45, 0.45, -0.45, 0.45, 0.8, true);
  // Neveritas, cauchos y materos que la gente saca al frente
  for (const [x, z] of [[-60.6, 40], [-78.6, 30], [25, 26.6], [-30, 27.4], [70, 20], [48, 27]]) { o.en(x, z, r() * 3); for (let q = 0; q < 2; q++) c().geo(new THREE.TorusGeometry(0.24, 0.09, 6, 14), 0x232326, 0, Y0 + 0.09 + q * 0.18, 0, Math.PI / 2); mata(o, r, 0, 0, 0.7, Y0 + 0.2); }

  // Plaza del Águila: la columna con el águila, en el malecón
  o.en(-88, -139);
  c().cil(3.4, 3.6, 0.18, 0, Y0 + 0.09, 0, 0xefe6d2, 8).cil(2.4, 2.6, 0.2, 0, Y0 + 0.28, 0, 0xe2d6bd, 8).caja(1.5, 1.3, 1.5, 0, Y0 + 1.0, 0, 0xf4ead2).caja(1.75, 0.16, 1.75, 0, Y0 + 1.7, 0, 0xd8c9aa).cil(0.42, 0.5, 4.4, 0, Y0 + 3.95, 0, 0xf1e8d4, 12).caja(1.15, 0.24, 1.15, 0, Y0 + 6.25, 0, 0xd8c9aa);
  const B = 0x6b5a34, A = 0; // el águila de bronce con las alas abiertas
  o.en(-88, -139, 0);
  o.ctx.base.multiply(new THREE.Matrix4().makeTranslation(0, Y0 + 6.4, 0).scale(new THREE.Vector3(1.7, 1.7, 1.7)));
  c().geo(new THREE.IcosahedronGeometry(0.3, 1), B, 0, A + 0.42, 0, 0.3, 0, 0, 0.8, 1.35, 0.9).geo(new THREE.IcosahedronGeometry(0.15, 1), B, 0, A + 0.92, 0.12).geo(new THREE.ConeGeometry(0.05, 0.16, 5), 0xc9a24a, 0, A + 0.9, 0.3, Math.PI / 2);
  for (const s of [-1, 1]) for (const [u, v, w, h] of [[0.2, 0.75, 0.75, 1.15], [0.75, 1.15, 1.4, 1.35]]) for (const q of [0, 1]) { const p = [[s * u, A + v, 0], [s * w, A + h, -0.05], [s * w * 0.97, A + h - 0.62, -0.12], [s * u, A + v - 0.5, -0.05]]; c().quad(...(q ? p : [...p].reverse()), B); }
  o.en(-88, -139);
  o.cartel('PLAZA EL ÁGUILA', 1.3, 0.3, 0, Y0 + 1.05, 0.77, { fondo: '#8a6a2c', tinta: '#fff4d8' });
  o.choque(-0.9, 0.9, -0.9, 0.9, 5, true);
  for (const s of [-1, 1]) bandera(o, s * 5, Y0, 1.2, 6.5);
  // Peñeros varados en la arena, con sus redes
  for (const [x, z, g, k, nombre] of [[-62, -156, 0.5, 0x2f7fae, 'LA NEGRA'], [-24, -157, -0.4, 0xd9552c, 'MI TESORO'], [52, -156.5, 0.25, 0x3f9a6a, 'PORTEÑO I'], [92, -157, -0.6, 0xf0b52c, 'DOÑA ROSA']]) {
    const y = arena(z);
    o.en(x, z, g);
    c().hexa([-2.3, 1.6, 0.55, 0.5], [-2.4, 2.7, 0.85, 0.16], y - 0.05, [y + 0.62, y + 0.95], k).hexa([-2.0, 1.4, 0.45, 0.42], [-2.25, 2.3, 0.72, 0.14], y + 0.35, [y + 0.64, y + 0.955], 0x6b4f30);
    for (const b of [-1.2, 0.2]) c().caja(1.35, 0.05, 0.28, 0, y + 0.66, b, 0xd8c39a);
    c().caja(0.34, 0.5, 0.3, 0, y + 0.85, -2.45, 0x2a2c30).geo(new THREE.IcosahedronGeometry(0.5, 1), 0x7d8f86, 2, y + 0.1, -0.6, 0, 0, 0, 1.4, 0.35, 1);
    for (const s of [-1, 1]) o.cartel(nombre, 1.4, 0.24, s * 0.74, y + 0.42, -0.6, { fondo: null, tinta: '#ffffff' }, s * Math.PI / 2 + s * 0.02);
    o.choque(-0.8, 0.8, -1.9, 1.9, 0.9, true);
  }
  // Fortín Solano en su loma, vigilando la bahía
  const F = [-46, 26, LIMITE.z1 + 60];
  o.en(F[0], F[2]);
  const P = 0xc7ae84;
  c().geo(new THREE.CylinderGeometry(13, 22, 22, 9), 0x6f7a45, 0, F[1] - 12.4, 0, 0, 0.3); // la loma donde se apoya
  c().caja(22, 9, 16, 0, F[1] + 3, 0, P).caja(23, 0.8, 17, 0, F[1] + 7.6, 0, 0xb3966a).caja(8, 4.5, 7, 2, F[1] + 10, 0, 0xd4be96);
  for (const [a, b] of [[-11, -8], [11, -8], [11, 8], [-11, 8]]) c().cil(2.1, 2.6, 11, a, F[1] + 3.5, b, P, 8).cil(1, 1.1, 2.6, a, F[1] + 10, b, 0xd4be96, 8).cil(0, 1.25, 1, a, F[1] + 11.8, b, 0x9c7a52, 8);
  for (let k = -9; k <= 9; k += 2.2) c().caja(1.1, 1, 0.7, k, F[1] + 8.4, -8.2, P);
  bandera(o, 2, F[1] + 12, 0, 9);
}

// ───────────────────────── Entrada del módulo ─────────────────────────
export function crearMapa(escena) {
  const colisiones = new Colisiones();
  const o = new Obra(escena, colisiones);
  const r = crearAzar(1811);

  terreno(o, r);
  detallesCalle(o, r);
  const huecos = casas(o, r);
  detalles(o, r);
  cancha(o, r);
  patioPuerto(o, r);
  postes(o, r, LINEAS_BASE, (x, z) => !!calzadaBase(x, z));
  alrededores(o, r);
  vidaDeCalle(o, crearAzar(2027)); // azar aparte: lo de antes queda donde estaba
  puertoCabello(o);
  // La ampliación, con su propio azar
  const s = crearAzar(1230);
  rellenarHilera(o, s, huecos);
  desgaste(o, s, CALZADAS_SUR);
  policiasAcostados(o, REDUCTORES_SUR);
  barrioSur(o, s, { suelo, enCalle, postes: (l) => postes(o, s, l, enCalle), limite: LIMITE });
  o.terminar();

  // Límites del mundo
  const { x0, x1, z0, z1 } = LIMITE, F = 40;
  colisiones.agregar(x0 - F, x0, z0 - F, z1 + F, 6);
  colisiones.agregar(x1, x1 + F, z0 - F, z1 + F, 6);
  colisiones.agregar(x0 - F, x1 + F, z1, z1 + F, 6);
  // El agua: se llega hasta la orilla, salvo por el muelle
  colisiones.agregar(x0 - F, MUELLE.x - MUELLE.medio, z0 - F, z0, 0.5);
  colisiones.agregar(MUELLE.x + MUELLE.medio, x1 + F, z0 - F, z0, 0.5);
  colisiones.agregar(MUELLE.x - MUELLE.medio, MUELLE.x + MUELLE.medio, z0 - F, MUELLE.z0, 0.5);

  // Sol de media mañana en diciembre: viene del sureste, como en las fotos
  const { grupo: domo, nubes, boveda, disco } = cielo(escena), dir = new THREE.Vector3(58, 92, 61);
  escena.fog = new THREE.Fog(0xb9d0e2, 170, 820);
  const hemi = new THREE.HemisphereLight(0xd6e6fa, 0xb7a386, 1.75);
  const sol = new THREE.DirectionalLight(0xfff1da, 3.2);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -58, right: 58, top: 58, bottom: -58, near: 10, far: 260 });
  sol.shadow.bias = -0.0006;
  sol.shadow.normalBias = 0.05;
  escena.add(hemi, sol, sol.target);
  const moverMar = crearMar(escena);

  return {
    colisiones, faroles: o.faroles, puertas: o.puertas, mangos: o.mangos, brisa: o.brisa, mats: o.mats,
    /** Lo que ciclo.js mueve con la hora. */
    luz: { hemi, sol, dir, domo, boveda, nubes, disco, noche: o.mats.noche },
    /** Mueve el mar, el cielo y la ventana de sombras alrededor del jugador. */
    actualizar(t, foco) {
      moverMar(t);
      nubes.rotation.y = t * 0.002;
      domo.position.set(foco.x, 0, foco.z);
      // Pasos de 2 m para que las sombras no tiemblen
      const x = Math.round(foco.x / 2) * 2, z = Math.round(foco.z / 2) * 2;
      sol.target.position.set(x, 0, z);
      sol.position.set(x + dir.x, dir.y, z + dir.z);
    },
    /** Dibuja el plano estático para el minimapa (vista desde arriba, norte arriba). */
    dibujarPlano(g, escala, medio) {
      const p = (v) => (v + medio) * escala;
      const rect = (a, b, c, d, color) => { g.fillStyle = color; g.fillRect(p(a), p(c), (b - a) * escala, (d - c) * escala); };
      rect(-medio, medio, -medio, z1 + 40, '#5f6a3e');
      rect(-medio, medio, -medio, LIMITE.z0, '#2b8c98');
      rect(-medio, medio, LIMITE.z0, -BORDE, '#e2c890');
      rect(-medio, medio, -BORDE, -MAR, '#d8c3a0');
      rect(MUELLE.x - MUELLE.medio, MUELLE.x + MUELLE.medio, -medio, -BORDE, '#a87f55');
      rect(x0, x1, -MAR, z1, '#8f8268');
      for (const c of colisiones.cajas) if (!c.fino && c.alto > 1.5 && c.alto !== 6) rect(Math.max(c.x0, x0), Math.min(c.x1, x1), c.z0, Math.min(c.z1, z1), '#57493c');
      for (const c of CALZADAS) rect(c.recorte ? 56 : c.x0, c.x1, c.z0, c.z1, c.tipo === 'tierra' ? '#cdb083' : '#e8dcc0');
      rect(52, 56.2, -42, 15.5, '#cdb083');
      const K = LUGARES.cancha, Z = LUGARES.restringida;
      rect(K.x - K.largo / 2, K.x + K.largo / 2, K.z - K.ancho / 2, K.z + K.ancho / 2, '#3d8fc0');
      rect(K.x - 2, K.x + 2, K.z - 2, K.z + 2, '#8e4a49');
      rect(Z.x - Z.mx, Z.x + Z.mx, Z.z - Z.mz, Z.z + Z.mz, '#8c3028');
      rect(PARQUE.x0, PARQUE.x1, PARQUE.z0, PARQUE.z1, '#6f9a4a');
      rect(-56, -14, 167.5, 187.5, '#3f8f4a');
      rect(24, 54.5, 164.8, 190, '#2f6da8');
      rect(REDOMA.x - REDOMA.r, REDOMA.x + REDOMA.r, REDOMA.z - REDOMA.r, REDOMA.z + REDOMA.r, '#8a5fb0');
    },
  };
}
