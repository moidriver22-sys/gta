/** Desde dónde y hacia dónde mira la cámara, para no gastar en lo que queda a su espalda. */
const ojo = { x: 0, z: 0, fx: 0, fz: 0 };

/** Una vez por cuadro. */
export function mirarDesde(camara) {
  const e = camara.matrixWorld.elements;
  ojo.x = e[12]; ojo.z = e[14];
  ojo.fx = -e[8]; ojo.fz = -e[10];
}

/** ¿Está a más de `margen` metros detrás de la cámara? */
export const detras = (x, z, margen) => (x - ojo.x) * ojo.fx + (z - ojo.z) * ojo.fz < -margen;
