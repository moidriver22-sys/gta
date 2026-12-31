/**
 * El banco de sonidos: tiros, recargas, impactos, sirenas y alarma se calculan una sola vez al prender el sonido
 * y después solo se reproducen. Un tiro que antes eran quince nodos ahora es una fuente y un volumen: en el
 * teléfono es la diferencia entre una balacera y un chasquido.
 */
const TAU = Math.PI * 2;
const azarDe = (s) => () => { s = (s * 16807) % 2147483647; return (s / 2147483647) * 2 - 1; };

/**
 * chas: onda seca del principio · corte: brillo del cuerpo (Hz) · cuerpo, cola: s que duran · golpe: [Hz, Hz, s, fuerza] el empujón grave
 * eco: rebotes [s, fuerza] · piezas: ruidos del mecanismo [s, Hz, fuerza]
 */
const TIROS = {
  glock: { dura: 0.6, chas: 1, corte: 5200, cuerpo: 0.05, cola: 0.13, colaV: 0.2, golpe: [235, 62, 0.05, 0.9], piezas: [[0.036, 3900, 0.16], [0.072, 2900, 0.2]], eco: [[0.09, 0.12], [0.19, 0.07]] },
  revolver: { dura: 0.85, chas: 1.1, corte: 3600, cuerpo: 0.085, cola: 0.22, colaV: 0.3, golpe: [180, 44, 0.09, 1.25], piezas: [], eco: [[0.11, 0.2], [0.23, 0.12]] },
  uzi: { dura: 0.36, chas: 0.8, corte: 6400, cuerpo: 0.03, cola: 0.08, colaV: 0.16, golpe: [270, 90, 0.035, 0.6], piezas: [[0.03, 2300, 0.26], [0.055, 1700, 0.2]], eco: [[0.08, 0.08]] },
  escopeta: { dura: 1.15, chas: 0.9, corte: 2500, cuerpo: 0.13, cola: 0.34, colaV: 0.42, golpe: [130, 34, 0.14, 1.6], piezas: [[0.4, 1500, 0.2], [0.44, 2300, 0.16], [0.6, 1800, 0.24], [0.63, 2700, 0.18]], eco: [[0.12, 0.22], [0.27, 0.14]] },
  fusil: { dura: 0.8, chas: 1.35, corte: 4300, cuerpo: 0.07, cola: 0.26, colaV: 0.34, golpe: [205, 48, 0.07, 1.1], piezas: [[0.045, 2600, 0.14], [0.085, 1900, 0.14]], eco: [[0.1, 0.24], [0.21, 0.16], [0.34, 0.08]] },
};
/** Recargas: el cargador que sale, el que entra y el cierre. [s, Hz, fuerza] */
const RECARGAS = {
  glock: [[0.08, 2100, 0.5], [0.55, 1500, 0.7], [0.88, 2700, 0.6], [0.97, 3600, 0.7]],
  revolver: [[0.1, 1900, 0.5], [0.3, 4200, 0.3], [0.36, 3800, 0.3], [0.41, 4500, 0.25], [0.8, 2900, 0.3], [1, 3000, 0.3], [1.2, 2800, 0.3], [1.65, 1600, 0.8]],
  uzi: [[0.1, 1800, 0.6], [0.7, 1300, 0.8], [1.15, 2200, 0.6], [1.25, 1700, 0.7]],
  escopeta: [[0.2, 1400, 0.5], [0.55, 1500, 0.5], [0.9, 1400, 0.5], [1.25, 1500, 0.5], [1.8, 1700, 0.8], [1.98, 2300, 0.8]],
  fusil: [[0.12, 1400, 0.7], [0.85, 1000, 0.9], [1.35, 1900, 0.7], [1.5, 2500, 0.8]],
};

/** Una pieza de metal que suena: ruido corto más un timbre. */
function pieza(d, sr, t, f, v, azar) {
  const i0 = Math.round(t * sr), n = Math.min(d.length - i0, Math.round(0.045 * sr));
  for (let i = 0; i < n; i++) { const s = i / sr, e = Math.exp(-s * 130); d[i0 + i] += v * e * (azar() * 0.7 + Math.sin(TAU * f * s) * 0.5 + Math.sin(TAU * f * 1.53 * s) * 0.3); }
}

function tiro(sr, p, semilla) {
  const n = Math.round(p.dura * sr), d = new Float32Array(n), azar = azarDe(semilla), k = 1 + azar() * 0.05;
  let lp = 0, lc = 0, fase = 0;
  const [f0, f1, dg, vg] = p.golpe;
  for (let i = 0; i < n; i++) {
    const t = i / sr, r = azar(), a = 1 - Math.exp((-TAU * p.corte * k * Math.exp(-t / (p.cuerpo * 2.2)) - TAU * 260) / sr), b = 1 - Math.exp((-TAU * 900 * Math.exp(-t * 3)) / sr);
    lp += (r - lp) * a;
    lc += (r - lc) * b;
    fase += (TAU * (f1 + (f0 - f1) * Math.exp(-t / (dg * 0.5))) * k) / sr;
    d[i] = (r - lp) * p.chas * 1.5 * Math.exp(-t / 0.006) + lp * 2.1 * Math.exp(-t / p.cuerpo) + Math.sin(fase) * vg * Math.exp(-t / dg) + lc * p.colaV * 3 * Math.exp(-t / p.cola) * Math.min(1, t * 60);
  }
  for (const [t, v] of p.eco) { const o = Math.round(t * sr * k); for (let i = n - 1; i >= o; i--) d[i] += d[i - o] * v * 0.6; }
  for (const [t, f, v] of p.piezas) pieza(d, sr, t, f, v, azar);
  return pulir(d, 1.7);
}

/** Satura como lo hace el oído con algo muy duro, nivela y evita el clic del final. */
function pulir(d, fuerza = 1) {
  let m = 1e-6;
  const n = d.length, z = Math.min(n, 700);
  for (let i = 0; i < n; i++) { d[i] = Math.tanh(d[i] * fuerza); if (Math.abs(d[i]) > m) m = Math.abs(d[i]); }
  for (let i = 0; i < n; i++) d[i] = (d[i] / m) * (i > n - z ? (n - i) / z : 1);
  return d;
}

/** El mismo tiro oído a dos cuadras: sin brillo, con más cola. */
function lejano(sr, d) {
  const n = Math.round(d.length + sr * 0.35), o = new Float32Array(n);
  let a = 0, b = 0;
  const k = 1 - Math.exp((-TAU * 620) / sr), e1 = Math.round(0.13 * sr), e2 = Math.round(0.29 * sr);
  for (let i = 0; i < n; i++) { a += ((d[i] ?? 0) - a) * k; b += (a - b) * k; o[i] = b + (i > e1 ? o[i - e1] * 0.28 : 0) + (i > e2 ? o[i - e2] * 0.16 : 0); }
  return pulir(o);
}

function suelto(sr, dura, f) { const n = Math.round(dura * sr), d = new Float32Array(n), azar = azarDe(4211 + n); for (let i = 0; i < n; i++) d[i] = f(i / sr, azar(), i); return pulir(d); }

/** Sirena electrónica: `f(t)` es el tono en cada momento; una bocina la deja sin graves y algo rota. */
function sirena(sr, dura, f) {
  const n = Math.round(dura * sr), d = new Float32Array(n);
  let q = 0, total = 0, prev = 0, hp = 0;
  for (let i = 0; i < n; i++) total += f(i / sr) / sr;
  const ajuste = Math.round(total) / total; // cierra en ciclos enteros: el lazo no chasquea
  for (let i = 0; i < n; i++) {
    q += (f(i / sr) * ajuste) / sr;
    const s = Math.tanh((Math.sin(TAU * q) + 0.5 * Math.sin(TAU * 2 * q + 0.4) + 0.33 * Math.sin(TAU * 3 * q)) * 1.8);
    hp = 0.93 * (hp + s - prev); prev = s;
    d[i] = hp * 0.6 + s * 0.3;
  }
  return d;
}

/** Arma el banco por partes, para no trancar el cuadro en que se prende el sonido. `listo(nombre, buffers)` por cada uno. */
export function fabricar(ctx, listo) {
  const sr = ctx.sampleRate, buf = (d) => { const b = ctx.createBuffer(1, d.length, sr); b.copyToChannel(d, 0); return b; };
  const tareas = [
    ...Object.entries(TIROS).map(([k, p]) => () => { const a = tiro(sr, p, 7919), b = tiro(sr, p, 104729); listo(k, [buf(a), buf(b)]); listo(`${k}_lejos`, [buf(lejano(sr, a))]); }),
    () => { for (const [k, l] of Object.entries(RECARGAS)) { const d = new Float32Array(Math.round((l.at(-1)[0] + 0.1) * sr)), azar = azarDe(31); for (const [t, f, v] of l) pieza(d, sr, t, f, v, azar); listo(`recarga_${k}`, [buf(d)]); } },
    () => {
      const lata = (f) => suelto(sr, 0.28, (t, r) => r * Math.exp(-t * 90) + 0.6 * Math.exp(-t * 22) * (Math.sin(TAU * f * t) + 0.6 * Math.sin(TAU * f * 2.31 * t) + 0.4 * Math.sin(TAU * f * 3.7 * t)));
      listo('lata', [buf(lata(720)), buf(lata(910)), buf(lata(610))]);
      let q = 0;
      const pared = (c) => { q = 0; return suelto(sr, 0.22, (t, r) => { q += (r - q) * c; return q * Math.exp(-t * 34) * 2 + (r - q) * Math.exp(-t * 160) + (r > 0.985 ? r * 0.5 * Math.exp(-t * 12) : 0); }); };
      listo('pared', [buf(pared(0.35)), buf(pared(0.22))]);
      q = 0;
      listo('cuerpo', [buf(suelto(sr, 0.16, (t, r) => { q += (r - q) * 0.12; return q * Math.exp(-t * 40) * 3 + Math.sin(TAU * 95 * t * (1 - t)) * Math.exp(-t * 30); }))]);
      // La bala que pasa: un silbido que cae
      let z = 0, y = 0;
      listo('silbido', [buf(suelto(sr, 0.2, (t, r) => { const g = 1 - Math.exp((-TAU * (3800 - t * 13000)) / sr); z += (r - z) * g; y += (z - y) * g * 0.4; return (z - y) * Math.exp(-(((t - 0.05) / 0.05) ** 2)); }))]);
      const cas = new Float32Array(Math.round(0.35 * sr)), azar = azarDe(77);
      for (const [t, f, v] of [[0.02, 5200, 0.7], [0.12, 6100, 0.5], [0.18, 5700, 0.3], [0.22, 6300, 0.2]]) pieza(cas, sr, t, f, v, azar);
      listo('casquillo', [buf(cas)]);
      const mano = (l) => { const d = new Float32Array(Math.round(0.35 * sr)), a = azarDe(19); for (const [t, f, v] of l) pieza(d, sr, t, f, v, a); return buf(d); };
      listo('seco', [mano([[0.005, 3400, 0.7]])]);
      listo('sacar', [mano([[0.02, 900, 0.2], [0.14, 2600, 0.6], [0.21, 3500, 0.7]])]);
      listo('guardar', [mano([[0.02, 800, 0.35], [0.09, 700, 0.25]])]);
    },
    () => listo('sirena_larga', [buf(sirena(sr, 4, (t) => 620 + 780 * (t < 1.7 ? Math.sin((t / 1.7) * Math.PI * 0.5) : 0.5 + 0.5 * Math.cos(((t - 1.7) / 2.3) * Math.PI))))]),
    () => listo('sirena_corta', [buf(sirena(sr, 0.36, (t) => 700 + 700 * (0.5 - 0.5 * Math.cos((t / 0.36) * TAU))))]),
    () => { // la alarma de los locales: timbre de campana golpeada rapidito, con su corneta electrónica debajo
      const n = Math.round(0.5 * sr), d = new Float32Array(n);
      for (let i = 0; i < n; i++) { const t = i / sr, g = t % (1 / 14); d[i] = Math.exp(-g * 26) * (Math.sin(TAU * 2140 * t) + 0.7 * Math.sin(TAU * 3310 * t) + 0.5 * Math.sin(TAU * 4870 * t)) * 0.4 + Math.tanh(Math.sin(TAU * (t < 0.25 ? 1180 : 900) * t) * 3) * 0.28; }
      listo('alarma', [buf(pulir(d))]);
    },
  ];
  const sigue = () => { const f = tareas.shift(); if (!f) return; f(); setTimeout(sigue, 12); };
  sigue();
}
