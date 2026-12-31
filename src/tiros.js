import { alturaSuelo } from './map.js';

const pared = { tipo: 'pared' };

/**
 * Primera cosa que toca una bala que sale de `o` hacia `d`. Los niños del barrio nunca son blanco.
 * desde: m que no cuentan (la cámara va detrás del que dispara) · salvo: el vehículo en el que va
 */
export function primerBlanco(o, d, alcance, desde, mundo, salvo = null) {
  const { colisiones, vehiculos, npcs, policia, rivales, multi } = mundo;
  let t = alcance * colisiones.rayo(o.x, o.y, o.z, o.x + d.x * alcance, o.y + d.y * alcance, o.z + d.z * alcance), que = t < alcance ? pared : null;
  if (d.y < 0) { const s = (alturaSuelo(o.x, o.z) - o.y) / d.y; if (s < t) { t = s; que = pared; } }
  const plano = Math.hypot(d.x, d.z) || 1e-6;
  const toca = (x, z, r, y0, y1) => {
    const ex = x - o.x, ez = z - o.z, k = (ex * d.x + ez * d.z) / plano;
    if (k < 0 || k > alcance + r) return false;
    const l = Math.abs(ex * d.z - ez * d.x) / plano;
    if (l > r) return false;
    const s = (k - Math.sqrt(r * r - l * l)) / plano, y = o.y + d.y * s;
    if (s <= desde || s >= t || y <= y0 || y >= y1) return false;
    t = s;
    return true;
  };
  const carro = (v) => {
    if (v === salvo) return false;
    const s = Math.sin(v.rumbo), c = Math.cos(v.rumbo), alto = v.pos.y + (v.esp.alto ?? (v.esMoto ? 1.1 : 1.45));
    let si = false;
    for (const q of v.circulos) if (toca(v.pos.x + s * q, v.pos.z + c * q, v.esp.radio, v.pos.y, alto)) si = true;
    return si;
  };
  for (const v of vehiculos.lista) if (carro(v)) que = { tipo: 'vehiculo', v };
  for (const n of npcs.lista) if (n.modo !== 'caido' && toca(n.pos.x, n.pos.z, 0.32, n.pos.y, n.pos.y + 1.8)) que = { tipo: 'gente', n };
  for (const p of policia.patrullas) if (p.aPie) for (const q of p.oficiales) if (q.caido <= 0 && toca(q.pos.x, q.pos.z, 0.34, q.pos.y, q.pos.y + 1.8)) que = { tipo: 'oficial', q, p };
  for (const q of rivales.lista) if (q.vida > 0 && !q.puesto && toca(q.pos.x, q.pos.z, 0.34, q.pos.y, q.pos.y + (q.agachado ? 1.25 : 1.8))) que = { tipo: q.pana ? 'pana' : 'rival', q };
  for (const r of multi.lista) {
    if (!r.visto || r.adentro || r.preso) continue;
    if (r.v) { if (carro(r.v)) que = { tipo: 'jugador', r, v: r.v }; } else if (!r.sentado && toca(r.pos.x, r.pos.z, 0.34, r.pos.y, r.pos.y + (r.agachado ? 1.25 : 1.8))) que = { tipo: 'jugador', r, v: null };
  }
  return { t, que };
}

/**
 * Le tiran a alguien desde (x,y,z): un oficial, un rival o un pana. Correr, rodar rápido y estar lejos salvan.
 * F: { tino, dano, alcance }. Devuelve { pega, bx, by, bz }, siempre el mismo objeto.
 */
const R = { pega: false, bx: 0, by: 0, bz: 0 };
export function balaContra(x, y, z, J, F, { colisiones, efectos }) {
  const d = Math.max(0.5, Math.hypot(J.pos.x - x, J.pos.z - z)), v = J.vehiculo;
  R.pega = Math.random() < (F.tino * (1 - 0.7 * Math.min(1, d / F.alcance))) / (1 + J.rapidez * 0.055) * (J.agachado && !v ? 0.75 : 1);
  const e = R.pega ? 0.12 : 0.55 + d * 0.035, azar = () => (Math.random() - 0.5) * 2 * e;
  let bx = J.pos.x + azar(), by = J.pos.y + (v ? 0.8 : J.agachado ? 0.8 : 1.15) + azar() * 0.5, bz = J.pos.z + azar();
  if (!R.pega) { // la que falla sigue de largo hasta dar con algo
    const l = 1 + 14 / d;
    bx = x + (bx - x) * l; by = Math.max(0.05, y + (by - y) * l); bz = z + (bz - z) * l;
    const t = colisiones.rayo(x, y, z, bx, by, bz);
    bx = x + (bx - x) * t; by = y + (by - y) * t; bz = z + (bz - z) * t;
    if (t < 1 || by < 0.1) efectos.impacto(bx, by, bz);
  }
  R.bx = bx; R.by = by; R.bz = bz;
  efectos.disparo(x, y, z, bx, by, bz);
  return R;
}

/** Una bala me alcanzó. El carro cubre la mayor parte; en la moto vas al descubierto. */
export function meDieron(dano, bx, by, bz, { jugador: J, efectos, audio, camara }) {
  const v = J.vehiculo;
  if (v) {
    if (J.maneja) v.balear(dano * (v.esMoto ? 0.7 : 1));
    efectos.chispas(bx, by, bz, 5);
    audio.impacto(J.pos, 'lata');
  } else audio.impacto(J.pos, 'cuerpo');
  camara.sacudida = Math.max(camara.sacudida, 0.22);
  J.herir(dano * (!v ? 1 : v.esMoto ? 0.75 : 0.3));
}
