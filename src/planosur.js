/**
 * Plano de la ampliación al sur (metros): sale de los videos de diciembre. Solo datos: lo construye sur.js.
 *
 *   z  72 ── calle Rancho Grande (la de siempre) ─────────────────────────────
 *   z  88      │ casas │ callejón de las rejas │ casas │
 *   z 104 ── calle de tierra ──────────────────────────────
 *   z 118      │ casas │ callejón de los escalones │ LOS MANGOS │ callejón y escombros │
 *   z 140      ERRELUZ · casa azul · naranja · ladrillo · cauchera · arcos
 *   z 155 ── calle principal ───────────────────────────────────────── (REDOMA)
 *   z 177      │ parque recreativo y campo │ portón azul │ HIDROCENTRO │
 *   z 209 ── calle del cerro ──────────────────────────────
 */
export const CALZADAS_SUR = [
  { id: 'avSur', x0: -76.5, x1: -63.5, z0: 76.5, z1: 214, tipo: 'asfalto', acera: 3, brocal: 'amarillo' },
  { id: 'lindero', x0: 57.5, x1: 66.5, z0: 76.5, z1: 214, tipo: 'asfalto', acera: 3 },
  { id: 'terrero', x0: -63.5, x1: 57.5, z0: 99.5, z1: 108, tipo: 'tierra', acera: 1.6 },
  { id: 'mangos', x0: -20, x1: 24, z0: 108, z1: 126.5, tipo: 'tierra', acera: 1.6 },
  { id: 'hidro', x0: -63.5, x1: 57.5, z0: 150, z1: 161, tipo: 'asfalto', acera: 3.4, brocal: 'amarillo' },
  { id: 'redoma', x0: 66.5, x1: 101, z0: 140.5, z1: 170.5, tipo: 'asfalto', acera: 2.6 },
  { id: 'cerro', x0: -76.5, x1: 66.5, z0: 205, z1: 214, tipo: 'asfalto', acera: 2.6 },
];
export const Z_VIEJA = 94; // hasta aquí llega el suelo del mapa original
export const Z_SUR = 238; // nuevo límite
/** Tramos de la última hilera vieja (z = 79) que se abren para dejar pasar las calles: [x0, x1]. */
export const ABERTURAS = [[-79.5, -60.5], [-12.7, 4.7], [54.5, 69.5]];

export const PARQUE = { x0: -60.2, x1: 24, z0: 164.8, z1: 190 };
export const REDOMA = { x: 86.5, z: 155.5, r: 3.6 };
/** Donde se pisa tierra aunque no sea calle. */
const TERREROS = [[39.7, 54.5, 108, 128], [-20, 30, 216, 226]];

/** Callejones nuevos; `medio` llega hasta el centro de la calle de cada boca. */
export const CALLEJONES_SUR = [{ x: -4, z: 88, eje: 'z', medio: 16 }, { x: -30, z: 129.75, eje: 'z', medio: 25.75 }, { x: 38, z: 129.75, eje: 'z', medio: 25.75 }];
/** Escalones de concreto de los callejones: suben a un descanso y vuelven a bajar. [x, medio ancho, z0, z1, alto] */
export const ESCALONES = [[-30, 1.7, 114, 126, 0.54], [38, 1.7, 117, 124, 0.36]];
export const HUELLA = 0.55; // m que avanza cada escalón
const CONTRA = 0.18; // m que sube cada uno

/** Cuánto levanta el piso una escalera en ese punto. */
export function escalon(x, z) {
  for (let i = 0; i < ESCALONES.length; i++) {
    const e = ESCALONES[i];
    if (Math.abs(x - e[0]) > e[1] || z < e[2] || z > e[3]) continue;
    return Math.min(e[4], (Math.min(z - e[2], e[3] - z) / HUELLA) * CONTRA);
  }
  return 0;
}
/** Qué se pisa fuera de las calles nuevas. */
export function pisoSur(x, z) {
  if (x > PARQUE.x0 && x < PARQUE.x1 && z > PARQUE.z0 && z < PARQUE.z1) return 'pasto';
  for (let i = 0; i < TERREROS.length; i++) { const t = TERREROS[i]; if (x > t[0] && x < t[1] && z > t[2] && z < t[3]) return 'tierra'; }
  return x < -97 || x > 116 ? 'pasto' : 'acera';
}

export const RONDAS_SUR = [[-61.9, 55.9, 162.9, 203.6, 4], [-61.9, 55.9, 109.3, 147.2, 3], [-18, 22, 109.6, 125.6, 3]];
export const REDUCTORES_SUR = [[-70, 128, 'z', 6.5], [-70, 184, 'z', 6.5], [62, 128, 'z', 4.5], [62, 186, 'z', 4.5], [-18, 155.5, 'x', 5.5], [-6, 209.5, 'x', 4.5]];
