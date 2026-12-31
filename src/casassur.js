import * as THREE from 'three';
import { tono } from './utils.js';
import { CASAS, RELLENOS, Y0, puerta, vent, serie } from './obra.js';

// Las casas de los videos de diciembre. Se suman al diccionario de obra.js, pero no salen en el relleno al azar del mapa viejo.
const B = 0xf6f3ec, NEGRO = 0x1f2224;

/** Aro plano mirando al frente: con pocos triángulos arma las rejas de círculos y volutas. */
function aro(c, x, y, z, r, g, color, n = 10, a0 = 0, a1 = 6.2832) {
  for (let i = 0; i < n; i++) {
    const a = a0 + ((a1 - a0) * i) / n, b = a0 + ((a1 - a0) * (i + 1)) / n, p = (t, q) => [x + Math.cos(t) * q, y + Math.sin(t) * q, z];
    c.quad(p(a, r - g), p(a, r), p(b, r), p(b, r - g), color);
  }
}
const marco = (o, h, y, z, color, g = 0.05) => {
  const c = o.capas.color, m = y + (h.b + h.t) / 2;
  for (const q of [h.b + g / 2, h.t - g / 2]) c.caja(h.w, g, 0.04, h.x, y + q, z, color);
  for (const s of [-1, 1]) c.caja(g, h.t - h.b, 0.04, h.x + s * (h.w / 2 - g / 2), m, z, color);
};
/** ¿A qué altura toca el borde del hueco un rayo que sale de (0, 0)? Devuelve la fracción del rayo. */
const hasta = (dx, dy, w0, w1, H) => Math.min(dx > 0 ? w1 / dx : dx < 0 ? w0 / dx : 9e9, dy > 0 ? H / dy : 9e9);

Object.assign(RELLENOS, {
  /** Reja de sol: rayos que salen de una esquina de abajo. */
  sol(o, h, y, z, color = B) {
    const H = h.t - h.b, ox = h.x - h.w * 0.12, w0 = h.x - h.w / 2 - ox, w1 = h.x + h.w / 2 - ox;
    for (let i = 1; i < 18; i++) { const a = (i * Math.PI) / 18, dx = Math.cos(a), dy = Math.sin(a), k = hasta(dx, dy, w0, w1, H); o.capas.color.barra([ox, y + h.b, z], [ox + dx * k, y + h.b + dy * k, z], 0.026, color); }
    for (const q of [0.35, 0.8]) aro(o.capas.color, ox, y + h.b, z + 0.015, q * Math.min(H, -w0), 0.028, color, 10, 0, Math.PI);
    marco(o, h, y, z, color);
  },
  /** Reja blanca de círculos entrelazados (la del callejón). */
  circulos(o, h, y, z, color = B) {
    const H = h.t - h.b, p = 0.46, nx = Math.max(1, Math.round(h.w / p)), ny = Math.max(1, Math.round(H / p)), a = h.w / nx, b = H / ny;
    for (let i = 0; i <= nx; i++) o.capas.color.caja(0.022, H, 0.022, h.x - h.w / 2 + i * a, y + h.b + H / 2, z, color);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) aro(o.capas.color, h.x - h.w / 2 + (i + 0.5) * a, y + h.b + (j + 0.5) * b, z + 0.014, Math.min(a, b) * 0.56, 0.03, color, 9);
    marco(o, h, y, z, color);
  },
  /** Barras con una voluta en el medio. */
  voluta(o, h, y, z, color = B) {
    RELLENOS.barras(o, h, y, z, color);
    const m = y + (h.b + h.t) / 2;
    for (const s of [-1, 1]) for (const q of [-1, 1]) aro(o.capas.color, h.x + s * 0.13, m + q * 0.24, z + 0.02, 0.13, 0.025, color, 9);
  },
  /** Listones negros horizontales (la casa larga del escombro). */
  lamas(o, h, y, z, color = NEGRO) {
    const H = h.t - h.b, n = Math.round(H / 0.2);
    for (let i = 0; i < n; i++) o.capas.color.caja(h.w, 0.085, 0.035, h.x, y + h.b + ((i + 0.5) * H) / n, z, color);
    for (const s of [-1, 0, 1]) o.capas.color.caja(0.05, H, 0.05, h.x + s * (h.w / 2 - 0.03), y + h.b + H / 2, z - 0.03, color);
  },
  /** Puerta negra con celosía blanca al medio. */
  negraBlanca(o, h, y, z) {
    const c = o.capas.color, H = h.t - h.b;
    c.caja(h.w, H, 0.06, h.x, y + h.b + H / 2, z - 0.1, 0x2b2d30);
    for (let i = 0; i < 9; i++) c.caja(h.w * 0.34, 0.09, 0.03, h.x, y + h.b + 0.3 + (i * (H - 0.55)) / 8, z - 0.05, B);
    for (const s of [-1, 1]) c.caja(0.07, H - 0.4, 0.04, h.x + s * h.w * 0.22, y + h.b + H / 2, z - 0.05, B);
  },
  /** Portón de lámina oxidada con costillas. */
  oxido(o, h, y, z, color = 0x7d2f28) {
    const c = o.capas.color, H = h.t - h.b, r = o.azar;
    o.p('zinc', h.w, H, 0.05, h.x, y + h.b + H / 2, z - 0.1, color);
    for (const q of [0.06, 0.5, 0.94]) c.caja(h.w, 0.09, 0.09, h.x, y + h.b + H * q, z - 0.07, tono(color, 0.8));
    for (const q of [-1, 0, 1]) c.caja(0.09, H, 0.1, h.x + q * (h.w / 2 - 0.05), y + h.b + H / 2, z - 0.07, tono(color, 0.75));
    for (let i = 0; i < 9; i++) mancha(o, r, h.x + r.entre(-0.42, 0.42) * h.w, y + h.b + r() * H * 0.9 + 0.1, z - 0.02, r.entre(0.1, 0.3), 0x3f2a24);
  },
});

/** Lamparón irregular pegado a la pared (friso caído, humedad, óxido). */
export function mancha(o, r, x, y, z, t, color) {
  const n = 7, c = o.capas.pintura, P = Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283, q = t * r.entre(0.6, 1.15); return [x + Math.cos(a) * q * 1.35, y + Math.sin(a) * q, z]; });
  for (let i = 1; i < n - 1; i++) c.quad(P[0], P[i], P[i + 1], P[i + 1], color);
}
/** Pared vieja: friso caído abajo y chorreras negras arriba, respetando los huecos. */
const vieja = (n, colores, negro = 0) => (o, y, z, w, H, r, huecos = []) => {
  const libre = (x, v, t) => huecos.every((h) => Math.abs(h.x - x) > h.w / 2 + t * 1.3 || v > h.t + t || v < h.b - t) && Math.abs(x) < w / 2 - t * 1.4;
  for (let i = 0; i < n; i++) { const bajo = r() < 0.7, t = r.entre(0.08, bajo ? 0.24 : 0.36), x = r.entre(-w / 2, w / 2), v = bajo ? t * 0.7 + r() * 0.22 : r.entre(0.6, H - t); if (libre(x, v, t)) mancha(o, r, x, y + v, z + 0.012, t, tono(r.de(colores), r.entre(0.9, 1.08))); }
  for (let i = 0; i < negro; i++) { const l = r.entre(0.3, 1.1), x = r.entre(-w / 2 + 0.3, w / 2 - 0.3); if (libre(x, H - l / 2, 0.2)) o.capas.pintura.caja(r.entre(0.15, 0.7), l, 0.004, x, y + H - l / 2, z + 0.008, tono(0x6b6760, r.entre(0.8, 1.35))); }
};
/** Le agrega a un piso el acabado de pared vieja sabiendo dónde están sus huecos. */
const envejecer = (p, ...a) => { const f = vieja(...a), antes = p.extra; p.extra = (o, y, z, w, H, r) => { antes?.(o, y, z, w, H, r); f(o, y, z, w, H, r, p.huecos); }; return p; };

/** Cerca bajita: murete, tubos blancos y pilares. */
export function cercaBaja(o, x0, x1, z, { muro = 0xb9bdc2, tubo = B, alto = 0.45 } = {}) {
  const w = x1 - x0, c = o.capas.color, n = Math.round(w / 0.2);
  o.p('friso', w, alto, 0.16, (x0 + x1) / 2, Y0 + alto / 2, z, muro);
  for (let i = 0; i <= n; i++) c.caja(0.026, 0.72, 0.026, x0 + (i * w) / n, Y0 + alto + 0.36, z, tubo);
  for (const q of [0.12, 0.58]) c.caja(w, 0.03, 0.03, (x0 + x1) / 2, Y0 + alto + q, z, tubo);
  for (let k = 0, m = Math.max(1, Math.round(w / 2.6)); k <= m; k++) o.p('friso', 0.22, 1.25, 0.22, x0 + (k * w) / m, Y0 + 0.62, z, B);
  o.choque(x0, x1, z - 0.1, z + 0.1, 1.2, true);
}

/** Fachada de arcos con reja: la forma más repetida de los videos. `pn`: cuál de los vanos es la puerta. */
const arcos = (r, w, { color, reja = B, base = color, baseMat = 'pared', hBase = 0.95, n = Math.max(3, Math.round(w / 2.9)), pn = 1, relleno = 'barras', fl = 0.5, forma = 'arco', mat = 'friso', techo = { t: 'teja', vuelo: 0.4 }, colPuerta = reja, porche = 1.5 }) => ({
  pisos: [{ alto: 2.85, mat, color, porche, zoc: { h: hBase, mat: baseMat, color: base }, lado: [mat, color],
    huecos: serie(-w / 2, w / 2, n, 0.45, (x, a, i) => (i === pn ? puerta(x, 'puertaReja', colPuerta, Math.min(1.15, a), 2.5, { forma, fl: Math.min(fl, 0.4) }) : vent(x, a, hBase, 2.55, relleno, reja, { forma, fl }))) }],
  techo,
});
const lisa = (color, huecos, { alto = 2.8, mat = 'friso', techo = { pretil: 0.2 }, zoc, porche = 0, extra, marco: m, lado, losa } = {}) => ({ pisos: [{ alto, mat, color, zoc, huecos, porche, extra, marco: m, lado: lado ?? [mat, color], losa }], techo });

Object.assign(CASAS, {
  // ── El callejón de las rejas (video 2) ──
  muroHumedo: (r, w, { color = 0xf3f1ec, mat = 'friso' } = {}) => ({ pisos: [envejecer({ alto: 2.9, mat, color, huecos: [] }, 12, [0xd9d6cf, 0xb0aaa0, 0x9b958a], 15)], techo: { pretil: 0.1 } }),
  verdeVivo: (r, w) => lisa(0x7ccf9e, [puerta(-w * 0.24, 'puerta', 0xaab0b0, 1, 2.2), vent(w * 0.2, w * 0.36, 1.15, 2.35, 'circulos')], { mat: 'pared', techo: { t: 'zinc', color: 0x6fae8c, vuelo: 0.4 } }),
  olivaCirculos: (r, w) => ({
    pisos: [{ alto: 2.85, mat: 'pared', color: B, porche: 1.2, zoc: { h: 1.05, color: 0x6d9a58 }, marco: { color: B, xs: serie(-w / 2, w / 2, 3, 0, (x, a) => x - a / 2).concat(w / 2 - 0.12), w: 0.24, viga: 0.22 }, lado: ['pared', 0x6d9a58],
      huecos: [vent(-w / 3, w / 3 - 0.5, 1.05, 2.5, 'circulos'), puerta(0, 'puerta', B, 1.5, 2.45), vent(w / 3, w / 3 - 0.5, 1.05, 2.5, 'circulos')] }], techo: { t: 'zinc', color: 0x7fa06a, vuelo: 0.45 } }),
  limon: (r, w) => lisa(0xcdf0a4, [puerta(-w * 0.28, 'puertaReja', B), vent(w * 0.14, w * 0.42, 1, 2.3, 'barras', B)], { mat: 'pared', zoc: { h: 0.9, color: 0x9bd672 }, techo: { t: 'zinc', color: 0xb7c98f, vuelo: 0.35 } }),
  magenta: (r, w) => lisa(0xdc84b6, serie(-w / 2, w / 2, Math.max(3, Math.round(w / 3)), 0, (x, a, i) => (i === 1 ? puerta(x, 'puerta', B) : vent(x, 1.3, 1.15, 2.05, 'ventana', B))), { mat: 'friso', techo: { t: 'zinc', color: 0x9a7a72, vuelo: 0.45 } }),
  // ── La calle de tierra (video 3) ──
  azulCrema: (r, w) => CASAS.azul(r, w, { azul: 0x2b8cc9 }),
  lajaOcre: (r, w) => ({
    pisos: [{ alto: 2.75, mat: 'piedra', color: 0xffe2b4, marco: { mat: 'ladrillo', color: 0xffd08c, xs: [-w / 2 + 0.25, -w * 0.12, w / 2 - 0.25], w: 0.5, viga: 0.26 }, huecos: [puerta(-w * 0.26, 'puerta', 0xe9e3d3), vent(w * 0.18, w * 0.34, 0.7, 2.3, 'voluta', B)] }], techo: { t: 'teja', vuelo: 0.5 } }),
  dosPuertas: (r, w) => lisa(0xf3efe6, [puerta(-w * 0.2, 'puerta', 0xd9d2c6, 0.85, 2), puerta(w * 0.2, 'puerta', 0xd9d2c6, 0.85, 2)], { mat: 'pared', techo: { t: 'teja', vuelo: 0.3 } }),
  peladaBlanca: (r, w) => ({ pisos: [envejecer({ alto: 2.7, mat: 'bloque', color: 0xf4f2ec, huecos: [] }, 16, [0xb9b2a5, 0xc9b8a8, 0xd8b9b0], 5)], techo: { t: 'zinc', color: 0x8d8378, vuelo: 0.2 } }),
  puertaMorada: (r, w) => lisa(0x3fbfae, [puerta(0, 'puerta', 0x5a2348, 0.95, 2.1)], { mat: 'pared', techo: { t: 'zinc', color: 0x7a8f88 } }),
  azulViejo: (r, w) => ({ pisos: [envejecer({ alto: 2.7, mat: 'friso', color: 0x86aecf, huecos: [vent(-w * 0.28, 1.5, 1, 2.1, 'ventana', B), puerta(0, 'puerta', 0xdfe4e6), vent(w * 0.28, 1.5, 1, 2.1, 'ventana', B)] }, 14, [0xd9dcd6, 0xb0b8bc, 0xe6e2d6], 3)], techo: { t: 'zinc', color: 0x8a7f74, vuelo: 0.35 } }),
  // ── Los escalones y el terreno de los mangos (videos 5, 6 y 7) ──
  grisRustica: (r, w) => ({ pisos: [envejecer({ alto: 2.6, mat: 'friso', color: 0xb5ada0, huecos: [vent(-w * 0.2, 1.6, 1.1, 2, 'ventana', 0xb98a7a), vent(w * 0.12, 0.45, 1, 2, 'ventana', NEGRO)] }, 8, [0xd6d0c4, 0x948c7f], 4)], techo: { t: 'zinc', color: 0x6f6a62 } }),
  morada: (r, w) => lisa(0xcb9bd6, [vent(-w * 0.3, 1.5, 1, 2.1, 'barras', NEGRO), puerta(-w * 0.02, 'puertaReja', NEGRO), vent(w * 0.28, 1.5, 1, 2.1, 'barras', NEGRO)], { mat: 'pared', lado: ['bloque', 0xffffff], techo: { t: 'teja', vuelo: 0.4 } }),
  turquesa: (r, w) => lisa(0x6cc3c0, serie(-w / 2, w / 2, Math.max(3, Math.round(w / 2.8)), 0, (x, a, i) => (i % 3 === 1 ? puerta(x, 'puerta', B) : vent(x, 1.35, 0.95, 2.05, 'ventana', B))), { mat: 'pared', zoc: { h: 0.3, color: 0x2b9fa6 }, techo: { pretil: 0.18, color: 0x2fa9ac } }),
  grisCerca: (r, w) => ({ ...lisa(0xc3c8ce, [vent(-w * 0.28, 1.3, 1, 2.1, 'ventana', B), puerta(0, 'puerta', B), vent(w * 0.28, 1.3, 1, 2.1, 'ventana', B)], { mat: 'pared', techo: { pretil: 0.15, color: 0xd9dcdf } }), alrededor: (o) => { cercaBaja(o, -w / 2 + 0.1, -0.7, 2.4); cercaBaja(o, 0.7, w / 2 - 0.1, 2.4); } }),
  rosaArcos: (r, w) => arcos(r, w, { color: 0xe7a0a4, hBase: 0.9, base: 0xd98088, techo: { t: 'zinc', color: 0xa8685a, vuelo: 0.4 } }),
  naranjaRosa: (r, w) => arcos(r, w, { color: 0xf08a50, base: 0xe05f78, hBase: 0.85, forma: undefined, fl: 0, techo: { t: 'zinc', color: 0xb0603f, vuelo: 0.45 } }),
  /** Dos pisos de laja clara, columnas de ladrillo, ventanas en escalera y balcón de balaustres. */
  lajaBalcon: (r, w) => {
    const xs = Array.from({ length: 4 }, (_, i) => -w / 2 + 0.2 + (i * (w - 0.4)) / 3), L = 0xa8402f;
    return { pisos: [
      { alto: 3, mat: 'piedra', color: 0xfff3dd, vuelo: 0.9, zoc: { h: 0.22, mat: 'ladrillo', color: L }, marco: { mat: 'ladrillo', color: 0xd8604a, xs, w: 0.4, viga: 0.18 }, teja: 0.4,
        huecos: [vent(-w * 0.36, w * 0.18, 0.75, 2.3, 'ventana', B), puerta(-w * 0.08, 'puertaReja', B, 1, 2.3), ...[0, 1, 2, 3].map((i) => vent(w * 0.08 + i * 0.42, 0.34, 1.95 - i * 0.3, 2.35, 'ventana', B)), vent(w * 0.37, w * 0.18, 0.75, 2.3, 'barras', B)] },
      { alto: 2.6, mat: 'pared', color: 0xf1eee6, retiro: 1.3, baranda: ['balaustrada', 0xf6f4ee], postes: xs, colPoste: 0xa8483a, huecos: serie(-w / 2, w / 2, 3, 1.1, (x, a) => vent(x, a, 0.8, 2.1, 'ventana', 0x6b7276)) },
    ], techo: { t: 'teja', vuelo: 0.5 } };
  },
  ocreRejas: (r, w) => ({ pisos: [{ alto: 2.7, mat: 'pared', color: 0xf4f0e6, porche: 1.8, zoc: { h: 0.75, color: 0xf4f0e6 }, lado: ['pared', 0xdd9a34], marco: { color: 0xdd9a34, xs: serie(-w / 2, w / 2, 3, 0, (x, a) => x - a / 2).concat(w / 2 - 0.15), w: 0.3, viga: 0.3 }, huecos: serie(-w / 2, w / 2, 3, 0.35, (x, a, i) => (i === 1 ? puerta(x, 'puertaReja', B, 1.2, 2.4) : vent(x, a, 0.75, 2.4, 'barras', B))) }], techo: { t: 'teja', vuelo: 0.6 } }),
  blancaLarga: (r, w) => lisa(0xf4f3ee, [vent(-w * 0.3, 1.2, 1, 2, 'ventana', 0x8d9296), puerta(-w * 0.05, 'puerta', 0xe2ded4), vent(w * 0.25, 1.2, 1, 2, 'ventana', 0x8d9296)], { techo: { t: 'zinc', color: 0x9aa0a2, vuelo: 0.35 } }),
  // ── El escombro (video 8) ──
  lamasNegras: (r, w) => { const n = Math.round(w / 3); return { pisos: [{ alto: 2.6, mat: 'acera', color: 0xe6dfd2, porche: 0.9, zoc: { h: 0.75, mat: 'acera', color: 0xefe9dc }, huecos: serie(-w / 2, w / 2, n, 0.36, (x, a, i) => (i === 1 ? vent(x, Math.min(a, 1.2), 0.04, 2.3, 'lamas') : vent(x, a, 0.75, 2.3, 'lamas'))) }], techo: { t: 'zinc', color: 0xa85f42, vuelo: 0.45 } }; },
  naranjaArcos: (r, w) => arcos(r, w, { color: 0xec9a66, reja: 0x5a4438, base: 0xe2895a, techo: { t: 'zinc', color: 0xa05a40, vuelo: 0.4 }, porche: 0.9 }),
  murallaBlanca: (r, w) => ({ pisos: [envejecer({ alto: 3.2, mat: 'friso', color: 0xf6f5f1, huecos: [] }, 5, [0xd8d4ca], 2)], techo: { t: 'teja', vuelo: 0.25 } }),
  salmon: (r, w) => ({ pisos: [envejecer({ alto: 2.5, mat: 'friso', color: 0xe08a78, huecos: [puerta(-w * 0.32, 'puerta', 0xe9e2d4), vent(w * 0.3, 1.7, 0.95, 2.1, 'barras', NEGRO, { forma: 'arco', fl: 0.7 })] }, 26, [0xe9c9a0, 0xf0d9b8, 0xc97464, 0xd9b48c], 3)], techo: { t: 'zinc', color: 0x7a6a5c, vuelo: 0.35 } }),
  // ── La calle principal (videos 10, 12 y 13) ──
  erreluz: (r, w) => ({
    pisos: [{ alto: 4.1, mat: 'pared', color: 0xf6d31c, huecos: [vent(-w * 0.34, w * 0.2, 0.05, 2.35, 'santamaria', 0x2a2c2e), vent(-w * 0.02, w * 0.2, 0.05, 2.35, 'santamaria', 0x2a2c2e), vent(w * 0.31, w * 0.22, 0.05, 2.35, 'santamaria', 0x2a2c2e)],
      extra: (o, y, z, a) => {
        const c = o.capas.color;
        c.caja(a + 0.1, 0.16, 0.8, 0, y + 2.62, z + 0.35, 0xf6d31c).caja(a + 0.1, 1.25, 0.14, 0, y + 3.4, z + 0.1, 0x17181a);
        o.cartel('ERRELUZ C.A.', a * 0.62, 0.95, a * 0.13, y + 3.42, z + 0.18, { fondo: null, tinta: '#f6d31c' });
        o.cartel('MATERIALES DE\nCONSTRUCCIÓN', a * 0.2, 0.62, -a * 0.36, y + 3.42, z + 0.18, { fondo: null, tinta: '#e9e2c4' });
        [['PIEDRA', -0.34], ['ARENA', -0.02], ['BLOQUES', 0.31]].forEach(([t, u]) => o.cartel(t, 1.5, 0.3, u * a, y + 2.05, z - 0.03, { fondo: null, tinta: '#e8a83a' }));
        for (const u of [-0.42, -0.14, 0.14, 0.42]) { c.barra([u * a, y + 4.05, z + 0.1], [u * a, y + 4.55, z + 0.55], 0.04, 0x3a3c40).caja(0.34, 0.2, 0.12, u * a, y + 4.55, z + 0.62, 0x2a2c2e, { rx: 0.5 }); o.capas.noche.caja(0.28, 0.15, 0.03, u * a, y + 4.5, z + 0.69, 0xfff0c8, { rx: 0.5 }); }
      } }], techo: { pretil: 0.35, color: 0xefe8d0 } }),
  localCeleste: (r, w) => ({
    pisos: [{ alto: 3, mat: 'pared', color: 0xf4f3ee, zoc: { h: 1.1, color: 0x5fb4dc }, marco: { color: 0x5fb4dc, xs: [-w / 2 + 0.12, 0, w / 2 - 0.12], w: 0.24, viga: 0.34 }, huecos: [vent(-w * 0.25, w * 0.32, 0.05, 2.4, 'santamaria', 0xb9c4ca), puerta(w * 0.14, 'puertaReja', B), vent(w * 0.35, w * 0.18, 1.1, 2.2, 'barras', B)],
      extra: (o, y, z, a) => o.cartel('BODEGÓN LA PRINCIPAL', a * 0.7, 0.42, 0, y + 2.82, z + 0.12, { fondo: '#1f6fa8', tinta: '#ffffff' }) }], techo: { pretil: 0.3, color: 0x5fb4dc } }),
  azulTerraza: (r, w) => ({
    pisos: [envejecer({ alto: 2.8, mat: 'pared', color: 0x4a86b0, huecos: [vent(-w * 0.37, w * 0.2, 0.03, 2.3, 'porton', 0x3d86b0), puerta(-w * 0.12, 'puerta', B), vent(w * 0.09, 1.7, 1.2, 2.1, 'ventana', B), vent(w * 0.36, 0.95, 1.2, 2.1, 'ventana', B)] }, 12, [0xd9dcd6, 0xb9c4c8])], techo: { pretil: 0.25, color: 0x2a74a8 }, azotea: ['galpon'] }),
  mentaMuro: (r, w) => ({ pisos: [envejecer({ alto: 3, mat: 'friso', color: 0xd6ead6, huecos: [] }, 4, [0xb9c4b4])], techo: { pretil: 0.2 } }),
  naranjaCochera: (r, w) => ({
    pisos: [{ alto: 2.75, mat: 'pared', color: 0xeba84a, zoc: { h: 0.22, color: B }, marco: { color: B, xs: [-w / 2 + 0.12, -w * 0.16, w / 2 - 0.12], w: 0.24, viga: 0.22 },
      huecos: [vent(-w * 0.36, 0.95, 1.05, 2.2, 'balaustres', B), vent(-w * 0.23, 0.95, 1.05, 2.2, 'balaustres', B), puerta(-w * 0.02, 'puertaReja', B), vent(w * 0.27, w * 0.3, 0.05, 2.3, 'porton', 0xe9e4d8)],
      extra: (o, y, z, a) => { // la cochera de lámina frente a la casa
        for (const x of [a * 0.06, a * 0.46]) for (const q of [2.4, 4.6]) o.capas.color.cil(0.045, 0.045, 2.5, x, Y0 + 1.25, z + q, 0x232527, 7);
        o.capas.zinc.caja(a * 0.46, 0.05, 5.2, a * 0.26, Y0 + 2.65, z + 2.6, 0x6a6460, { uv: 1.2, rx: 0.05 });
        for (const x of [a * 0.06, a * 0.46]) o.choque(x - 0.06, x + 0.06, z + 4.54, z + 4.66, 2.5, true);
      } }], techo: { t: 'teja', vuelo: 0.4 } }),
  ladrilloArcos: (r, w) => ({
    pisos: [{ alto: 2.9, mat: 'bloque', color: 0xffb868, porche: 1.4, zoc: { h: 0.8, mat: 'piedra', color: 0xffd9a0 }, lado: ['bloque', 0xffb868],
      huecos: [vent(-w * 0.36, w * 0.2, 0.04, 2.5, 'negraBlanca'), ...[-0.11, 0.35].map((u) => vent(u * w, w * 0.2, 0.8, 2.5, 'barras', 0x4a3a2c, { forma: 'ochavo', fl: 0.35 })), puerta(w * 0.12, 'puertaReja', 0x4a3a2c, 1.1, 2.5, { forma: 'ochavo', fl: 0.3 })],
      extra: (o, y, z, a) => { for (const u of [-0.24, 0.02, 0.23]) o.capas.noche.cil(0.07, 0.07, 0.05, u * a, y + 2.62, z + 0.1, 0xffe2a8, 8, Math.PI / 2); } }], techo: { t: 'teja', vuelo: 0.6 } }),
  /** La cauchera: local negro con toldo, exhibidor rojo de rines y banderines. */
  toldoNegro: (r, w) => ({
    pisos: [{ alto: 3, mat: 'pared', color: 0x2a2c30, lado: ['ladrillo', 0xffffff], huecos: [vent(0, w * 0.6, 0.04, 2.4, 'nada')],
      extra: (o, y, z, a) => {
        const c = o.capas.color;
        o.capas.zinc.caja(a + 1.6, 0.05, 4, 0.4, y + 2.75, z + 2, 0x3c3e42, { uv: 1.2, rx: 0.07 });
        for (const x of [-a / 2, a / 2 + 1]) { c.cil(0.04, 0.04, 2.6, x, Y0 + 1.3, z + 3.8, 0x232527, 7); o.choque(x - 0.05, x + 0.05, z + 3.75, z + 3.85, 2.5, true); }
        const R = 0xc8242c, rx = a / 2 + 0.2; // el exhibidor
        for (const u of [-0.8, 0.8]) for (const q of [2.1, 2.7]) c.barra([rx + u, Y0, z + q], [rx + u, Y0 + 1.25, z + q], 0.05, R);
        for (const v of [0.35, 1.25]) for (const q of [2.1, 2.7]) c.barra([rx - 0.8, Y0 + v, z + q], [rx + 0.8, Y0 + v, z + q], 0.05, R);
        for (const [u, v] of [[-0.45, 0.72], [0.4, 0.72], [-0.3, 1.62]]) for (const q of [2.25, 2.4, 2.55]) c.geo(new THREE.TorusGeometry(0.31, 0.035, 5, 14), q === 2.4 ? 0xd8dade : 0x26282b, rx + u, Y0 + v, z + q, 0.15);
        o.choque(rx - 0.9, rx + 0.9, z + 2, z + 2.8, 1.5, true);
        for (let i = 0; i < 9; i++) o.capas.tela.quadUV([-a / 2 + i * 0.7, y + 2.6, z + 3.95], [-a / 2 + i * 0.7 + 0.5, y + 2.6, z + 3.95], [-a / 2 + i * 0.7 + 0.25, y + 2.25, z + 3.95], [-a / 2 + i * 0.7 + 0.25, y + 2.25, z + 3.95], [[0, 0], [0, 0], [0.6, 0], [0.6, 0]], [0xc8242c, 0xf4f1e8, 0x2f5fae][i % 3]);
        o.cartel('CAUCHERA Y RINES', a * 0.9, 0.36, 0, y + 2.62, z + 0.05, { fondo: null, tinta: '#f2f2ee' });
      } }], techo: { pretil: 0.9, pretilMat: 'ladrillo', color: 0xffffff } }),
  arcosBlancos: (r, w) => arcos(r, w, { color: 0xf6f4ef, reja: 0x2b2d30, base: 0xe9e4da, hBase: 0.8, forma: 'ochavo', fl: 0.4 }),
  blancaRustica: (r, w) => lisa(0xf5f3ee, [vent(-w * 0.3, 1.3, 1, 2.1, 'barras', B), puerta(-w * 0.05, 'puertaReja', NEGRO), vent(w * 0.26, 1.3, 1, 2.1, 'barras', B)], { zoc: { h: 0.18, color: 0x9a3f34 }, techo: { t: 'teja', vuelo: 0.6 } }),
  // ── Calles laterales (videos 15, 16 y 17) ──
  beigeMagenta: (r, w) => ({
    pisos: [{ alto: 2.8, mat: 'friso', color: 0xe6d5b8, porche: 1.2, huecos: [vent(-w * 0.33, w * 0.22, 0.9, 2.4, 'barras', B, { forma: 'arco', fl: 0.4 }), puerta(-w * 0.06, 'puertaReja', 0x3a2430), vent(w * 0.13, w * 0.18, 0.7, 2.35, 'barras', 0xe0287c), vent(w * 0.38, 0.9, 1.5, 2, 'calado')], vuelo: 0.3 },
      { alto: 2.6, mat: 'friso', color: 0xe9dac0, retiro: 1, lado: ['ladrillo', 0xffffff], huecos: [vent(-w * 0.2, 1.2, 0.9, 2, 'ventana', 0x8a3f34), vent(w * 0.22, 1.2, 0.9, 2, 'ventana', 0x8a3f34)] }], techo: { t: 'teja', vuelo: 0.4 } }),
  lajaOrnada: (r, w) => ({ pisos: [{ alto: 2.8, mat: 'pared', color: 0xd3d3d0, porche: 1.6, zoc: { h: 0.9, mat: 'piedra', color: 0xd8d8dc }, marco: { mat: 'piedra', color: 0xd8d8dc, xs: [-w / 2 + 0.2, -0.8, 0.8, w / 2 - 0.2], w: 0.4, viga: 0.24 }, huecos: [vent(-w / 4 - 0.25, w / 2 - 1.7, 0.9, 2.4, 'circulos', B), puerta(0, 'puertaReja', B, 1.1, 2.4), vent(w / 4 + 0.25, w / 2 - 1.7, 0.9, 2.4, 'circulos', B)] }], techo: { pretil: 0.3, color: 0xe6e4de } }),
  celesteBajo: (r, w) => lisa(0x68b4d8, [vent(-w * 0.28, 1.4, 1, 2.1, 'barras', B), puerta(0, 'puerta', B), vent(w * 0.28, 1.4, 1, 2.1, 'barras', B)], { mat: 'pared', techo: { pretil: 0.2, color: 0x2f98cc } }),
  amarillaAzul: (r, w) => lisa(0xf5cf2c, [vent(-w * 0.34, 0.9, 1.1, 2, 'ventana', B), puerta(-w * 0.12, 'puerta', 0x2a5fae), vent(w * 0.1, 0.9, 1.1, 2, 'ventana', B), vent(w * 0.33, 1.6, 0.05, 2.3, 'porton', 0x33383a)], { mat: 'pared', zoc: { h: 0.5, mat: 'piedra', color: 0xe8e2d4 }, techo: { pretil: 0.3, color: 0xf5cf2c } }),
  terrazaDos: (r, w) => ({
    pisos: [{ alto: 2.9, mat: 'pared', color: 0xefe7d6, zoc: { h: 0.6, mat: 'piedra' }, vuelo: 1, huecos: serie(-w / 2, w / 2, 3, 1, (x, a, i) => (i === 1 ? puerta(x, 'puertaReja', NEGRO, 1.2, 2.3) : vent(x, a, 0.7, 2.3, 'barras', NEGRO))) },
      { alto: 2.7, mat: 'pared', color: 0xf0e9da, retiro: 1.2, baranda: ['balaustrada', B], postes: [-w / 2 + 0.2, -w / 6, w / 6, w / 2 - 0.2], colPoste: B, huecos: [vent(-w * 0.28, 1.3, 0.9, 2.1, 'ventana'), puerta(0, 'puerta', 0x6b4a34), vent(w * 0.28, 1.3, 0.9, 2.1, 'ventana')] }], techo: { pretil: 0.7, color: 0xefe7d6 }, azotea: ['galpon', 'tanque'] }),
  cremaRustica: (r, w) => ({ pisos: [envejecer({ alto: 2.5, mat: 'friso', color: 0xeadfc6, huecos: [vent(-w * 0.2, 1.2, 0.9, 1.9, 'rombos', 0x5a4a3c), puerta(w * 0.18, 'puerta', 0xe3dcc8, 0.95, 2.05)] }, 9, [0xb9ab92, 0xd8ccb2], 2)], techo: { t: 'zinc', color: 0x8a4f3f, vuelo: 0.45 } }),
  verdeAgua: (r, w) => lisa(0x62b39a, [vent(-w * 0.32, 1.4, 1, 2.1, 'ventana', B), puerta(-w * 0.05, 'puerta', 0x24483f), vent(w * 0.25, 1.4, 1, 2.1, 'ventana', B)], { mat: 'pared', techo: { t: 'zinc', color: 0x4f8f7f, vuelo: 0.5 } }),
  ladrilloAlto: (r, w) => ({
    pisos: [{ alto: 2.9, mat: 'pared', color: 0xf0c3b4, zoc: { h: 0.9, color: 0xd98a7a }, vuelo: 0.6, huecos: serie(-w / 2, w / 2, 3, 0.9, (x, a, i) => (i === 1 ? puerta(x, 'puertaReja', NEGRO, 1.1, 2.4, { forma: 'arco', fl: 0.4 }) : vent(x, Math.min(a, 1.8), 0.9, 2.4, 'barras', NEGRO, { forma: 'arco', fl: 0.5 }))) },
      { alto: 2.7, mat: 'ladrillo', baranda: ['balaustrada', B], retiro: 1, huecos: [vent(-w * 0.25, 1.3, 0.9, 2.1, 'ventana'), vent(w * 0.25, 1.3, 0.9, 2.1, 'ventana')] }], techo: { t: 'zinc', color: 0x77706a, vuelo: 0.5 }, azotea: [] }),
  muroMelocoton: (r, w, { porton = 0.36 } = {}) => ({ pisos: [envejecer({ alto: 3, mat: 'friso', color: 0xf3dccb, huecos: [vent(w * porton, Math.min(3.4, w * 0.24), 0.04, 2.6, 'listones', 0x25272a)] }, 6, [0xe2c6b2, 0xfaf0e6])], techo: { pretil: 0.12, color: 0xe6cbb8 } }),
  muroOxido: (r, w) => ({ pisos: [envejecer({ alto: 2.5, mat: 'bloque', color: 0xf2eadb, huecos: [vent(-w / 2 + 1.9, 3.2, 0.04, 2.35, 'oxido')] }, 12, [0xd9b98a, 0xc4b8a4, 0xe8dcc6], 5)], techo: { pretil: 0.1 } }),
  kiosco: (r, w) => lisa(0xf2f3ee, [vent(-w * 0.1, w * 0.4, 0.95, 2.1, 'ventana', 0x8a4a5a), puerta(w * 0.32, 'puerta', 0x2fa9a4)], { alto: 2.4, mat: 'pared', zoc: { h: 0.7, color: 0x46c4b8 }, techo: { t: 'zinc', color: 0xb9bcbd, vuelo: 0.5 } }),
  // ── Los patios de tierra del fondo (videos 18 y 19) ──
  solCeleste: (r, w) => ({ pisos: [{ alto: 2.8, mat: 'pared', color: 0x76bcd4, porche: 1.3, zoc: { h: 0.75, color: 0x49aed2 }, lado: ['pared', 0x76bcd4], huecos: [vent(-w * 0.17, w * 0.5, 0.75, 2.5, 'sol', B, { forma: 'ochavo', fl: 0.4 }), puerta(w * 0.24, 'puertaReja', B, 1, 2.3, { forma: 'arco', fl: 0.4 }), vent(w * 0.41, 0.8, 1.1, 2.1, 'calado')] }], techo: { pretil: 0.15, color: 0x49aed2 } }),
  mentaArcos: (r, w) => arcos(r, w, { color: 0x7cc696, base: 0x57bd7e, techo: { pretil: 0.15, color: 0x57bd7e } }),
  limaArcos: (r, w) => ({ ...arcos(r, w, { color: 0xa3d467, base: 0x9a9ea2, baseMat: 'friso', relleno: 'voluta', forma: 'ochavo', fl: 0.35, techo: { pretil: 0.15, color: 0x8fd03f } }) }),
  portonOcre: (r, w) => lisa(0x9acb6c, [vent(-w * 0.12, w * 0.55, 0.04, 2.4, 'porton', 0xd08a2a), vent(w * 0.33, w * 0.2, 1, 2.2, 'barras', B)], { mat: 'pared', techo: { pretil: 0.15, color: 0x9acb6c } }),
  ocreArco: (r, w) => arcos(r, w, { color: 0xcf9436, base: 0xc88b2c, n: 3, fl: 0.6, relleno: 'voluta', techo: { pretil: 0.2, color: 0xb8822c } }),
  arcosClaros: (r, w) => arcos(r, w, { color: 0xeef1f4, base: 0xb4b9c0, baseMat: 'friso', hBase: 0.7, fl: 0.6 }),
  ladrilloPelado: (r, w) => ({ pisos: [envejecer({ alto: 2.6, mat: 'ladrillo', color: 0xffcfc0, huecos: [puerta(w * 0.2, 'puerta', 0x6b4a3a)] }, 12, [0xe9b8a4, 0xd8d0c4, 0xb9a89a], 5)], techo: { t: 'zinc', color: 0x5f5650, vuelo: 0.3 } }),
  /** El edificio blanco de tres pisos con ladrillo arriba que asoma detrás. */
  edificio3: (r, w) => ({
    pisos: [{ alto: 2.9, mat: 'friso', color: 0xf6f5f0, huecos: [vent(-w * 0.28, w * 0.28, 0.04, 2.4, 'santamaria', 0xf1efe8), puerta(w * 0.02, 'puertaReja', B), vent(w * 0.3, 1.6, 1, 2.1, 'barras', B)] },
      { alto: 2.8, mat: 'friso', color: 0xf6f5f0, huecos: serie(-w / 2, w / 2, 3, 0, (x) => vent(x, 1.3, 0.9, 2.1, 'ventana')) },
      { alto: 2.6, mat: 'ladrillo', huecos: serie(-w / 2, w / 2, 4, 0, (x) => vent(x, 0.9, 1.2, 2, 'nada')), marco: { mat: 'bloque', color: 0xf0eee8, xs: [-w / 2 + 0.15, 0, w / 2 - 0.15], w: 0.3, viga: 0.2 } }], techo: { t: 'zinc', color: 0x6f6a64, vuelo: 0.5 } }),
  muroSimple: (r) => ({ pisos: [{ alto: r.entre(2.4, 2.9), mat: 'bloque', color: r.de([0xffffff, 0xf0e6d6, 0xdfe6e8]), huecos: [] }], techo: { pretil: 0.08 } }),
});
