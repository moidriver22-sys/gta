/** Nombres de Puerto Cabello repartidos por el barrio. El plano es una versión compacta: los nombres son reales, las distancias no. */
const SITIOS = [ // [nombre, x0, x1, z0, z1]; gana el primero que contiene el punto
  ['Muelle Pesquero', -48, -26, -180, -146],
  ['Playa Quizandal', 60, 130, -165, -126.5],
  ['El Malecón', -170, 60, -165, -112],
  ['Patio del puerto', 67, 107, -113, -77],
  ['Av. Bartolomé Salom', -79.6, -60.4, -112, 93],
  ['Calle Los Lanceros', -130, 118, -79, -65.3],
  ['La Zulia', 84, 107, -36, -2],
  ['La cancha', 17, 53, -27, 14],
  ['Rancho Grande', -143, 56, 27, 93],
  ['El monte', 82, 130, -66, 93],
];
/** Cómo se llama donde está el punto. */
export const zonaDe = (x, z) => SITIOS.find(([, x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1)?.[0] ?? 'Santa Cruz';

/** El retén: patio cerrado, puerta por la que se sale y puesto de las patrullas. */
export const ZULIA = {
  patio: { x0: 94.2, x1: 103.6, z0: -31, z1: -20.4 }, celda: { x: 98, z: -26, rumbo: Math.PI / 2 }, salida: { x: 105.9, z: -17.2, rumbo: Math.PI / 2 },
  guardia: { x: 95.4, z: -14, rumbo: Math.PI / 2 }, patrullas: [['patrullon', 101, -14.2], ['patrulla', 101, -9.8], ['motopoli', 97.5, -6.4]],
};
