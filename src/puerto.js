import { Y0, bandera } from './obra.js';
import { ZULIA } from './lugares.js';

// Referencias de Puerto Cabello y los sitios grandes del Rob & Run. Va después de lo demás y sin azar: no mueve ninguna casa.
const E = Math.PI / 2;

/** Lo que sigue va en coordenadas del mundo, en el trozo de mapa de ese punto. */
function sitio(o, x, z) { o.en(x, z); o.ctx.base.identity(); }

/** Letrero de calle: poste y placa por las dos caras. */
function placa(o, x, z, texto, giro, ancho = 2.3) {
  o.en(x, z, giro);
  o.capas.color.cil(0.045, 0.055, 2.9, 0, Y0 + 1.45, 0, 0x8d9296, 7).caja(ancho, 0.42, 0.04, 0, Y0 + 2.72, 0, 0x14532f);
  for (const s of [0, Math.PI]) o.cartel(texto, ancho - 0.1, 0.34, 0, Y0 + 2.72, s ? -0.026 : 0.026, { fondo: '#14532f', tinta: '#ffffff' }, s);
  o.choque(-0.08, 0.08, -0.08, 0.08, 3, true);
}

/** Fachada nueva delante de una casa que ya estaba: tapa el frente completo. */
function frente(o, w, alto, color, zocalo) {
  o.capas.color.caja(w, alto, 0.5, 0, Y0 + alto / 2, 0.25, color).caja(w + 0.1, 0.5, 0.56, 0, Y0 + 0.25, 0.27, zocalo).caja(w + 0.3, 0.22, 0.75, 0, Y0 + alto, 0.3, zocalo);
  o.choque(-w / 2, w / 2, 0, 0.55, alto);
}

function banco(o) {
  o.en(-79.5, -35.7, E);
  const c = o.capas.color, R = 0xb3202a;
  frente(o, 16, 7.4, 0xf1efe9, 0x6d7276);
  c.caja(16.05, 1.5, 0.12, 0, Y0 + 4.5, 0.53, R).caja(16.05, 0.12, 0.14, 0, Y0 + 3.7, 0.53, 0xf0b429).caja(16.05, 0.12, 0.14, 0, Y0 + 5.32, 0.53, 0xf0b429);
  o.cartel('BANCO DE VENEZUELA', 11.5, 1.05, 0, Y0 + 4.5, 0.61, { fondo: null, tinta: '#ffffff' });
  for (const x of [-6, -3.9, 3.9, 6]) c.caja(1.7, 2.3, 0.06, x, Y0 + 1.75, 0.52, 0x24343c).caja(1.8, 0.08, 0.1, x, Y0 + 2.94, 0.52, 0xc9ccd0).caja(0.05, 2.3, 0.09, x, Y0 + 1.75, 0.53, 0xc9ccd0); // vitrales
  c.caja(3, 2.7, 0.06, 0, Y0 + 1.35, 0.52, 0x31454f).caja(0.07, 2.7, 0.1, 0, Y0 + 1.35, 0.53, 0xc9ccd0).caja(3.3, 0.14, 0.9, 0, Y0 + 2.86, 0.8, 0xc9ccd0); // puerta doble y marquesina
  for (const x of [-1.62, 1.62]) c.caja(0.14, 2.8, 0.12, x, Y0 + 1.4, 0.54, 0xc9ccd0);
  for (const x of [-5.6, -1.9, 1.9, 5.6]) c.caja(2.2, 1.1, 0.06, x, Y0 + 6.3, 0.52, 0x24343c);
  c.caja(0.85, 1.6, 0.35, 2.35, Y0 + 0.8, 0.68, 0x3a3f44).caja(0.6, 0.42, 0.03, 2.35, Y0 + 1.2, 0.87, 0x6fd0e0).caja(0.62, 0.16, 0.04, 2.35, Y0 + 1.5, 0.87, R); // cajero
  c.caja(0.5, 0.42, 0.22, -7.3, Y0 + 3.2, 0.62, 0xe9b52c); // la caja de la alarma
}

function catania(o) {
  o.en(-60.5, 53, -E);
  const c = o.capas.color, V = 0x1d7a45, R = 0xc8322a;
  frente(o, 18, 6.6, 0xf4efe2, 0x8a8478);
  c.caja(18.05, 1.7, 0.14, 0, Y0 + 4.4, 0.54, V).caja(18.05, 0.16, 0.16, 0, Y0 + 3.5, 0.54, 0xffffff).caja(18.05, 0.16, 0.16, 0, Y0 + 3.36, 0.54, R);
  o.cartel('SUPERMERCADO CATANIA', 13.5, 1.15, 0, Y0 + 4.42, 0.63, { fondo: null, tinta: '#ffffff' });
  for (const x of [-7.1, -4.6, 4.6, 7.1]) c.caja(2.2, 2.1, 0.06, x, Y0 + 1.7, 0.52, 0x2a3b40).caja(2.3, 0.09, 0.1, x, Y0 + 2.8, 0.53, 0xd8d5cc);
  c.caja(4.6, 2.75, 0.06, 0, Y0 + 1.38, 0.52, 0x35474c).caja(0.08, 2.75, 0.1, 0, Y0 + 1.38, 0.53, 0xd8d5cc);
  for (let i = 0; i < 9; i++) c.caja(2, 0.07, 1.15, -8 + i * 2, Y0 + 3.05, 1.05, i % 2 ? 0xffffff : V, { rx: 0.2 }); // toldo
  for (const [x, k] of [[-7.6, 0xe8892c], [-6.9, 0x5f8f3a], [-6.2, 0xe8c93a], [6.3, 0xc2402e], [7, 0x8fae3a]]) { c.caja(0.62, 0.5, 0.42, x, Y0 + 0.25, 0.86, 0x9a7a4c); for (let q = 0; q < 6; q++) c.cil(0.08, 0.08, 0.12, x - 0.2 + (q % 3) * 0.2, Y0 + 0.55, 0.77 + Math.floor(q / 3) * 0.18, k, 6); }
  o.choque(-8, -5.8, 0.5, 1.1, 0.8, true); o.choque(5.9, 7.4, 0.5, 1.1, 0.8, true);
  for (let i = 0; i < 3; i++) { const x = 3 + i * 0.42; c.caja(0.4, 0.42, 0.6, x, Y0 + 0.62, 0.95, 0xb4babd).caja(0.42, 0.04, 0.05, x, Y0 + 0.95, 1.28, R); } // carritos
}

function laZulia(o) {
  sitio(o, 95, -18);
  const c = o.capas.color, B = 0x1a2747, K = 0xe9e4d6, { patio: P } = ZULIA;
  o.p('acera', 20.4, 0.12, 30, 95.4, Y0 - 0.055, -18, 0xcfc8ba);
  // El edificio: comando al sur, celdas al norte
  o.p('friso', 7, 5.2, 28, 90, Y0 + 2.6, -18, K);
  c.caja(7.1, 1.1, 28.1, 90, Y0 + 0.55, -18, B).caja(7.5, 0.35, 28.5, 90, Y0 + 5.3, -18, B).caja(0.1, 0.16, 28.1, 93.56, Y0 + 1.2, -18, 0xe0ad2c);
  o.choque(86.5, 93.5, -32, -4, 5.4);
  for (const z of [-30, -27.6, -25.2, -22.8]) { c.caja(0.08, 0.8, 1.3, 93.52, Y0 + 3.1, z, 0x14181c); for (let k = -2; k <= 2; k++) c.cil(0.025, 0.025, 0.85, 93.6, Y0 + 3.1, z + k * 0.24, 0x9aa0a2, 5); }
  c.caja(0.1, 2.5, 1.7, 93.52, Y0 + 1.25, -14, 0x24343c).caja(1.3, 0.14, 2.6, 94.1, Y0 + 2.7, -14, B); // puerta del comando
  for (const z of [-17, -10.6, -7.6]) c.caja(0.08, 1.2, 1.7, 93.52, Y0 + 2.1, z, 0x24343c);
  // Los rótulos miran al este, a la calle
  o.en(93.62, -14, E);
  o.cartel('LA ZULIA', 5.4, 1.15, 0, Y0 + 4.35, 0, { fondo: null, tinta: '#1a2747' });
  o.cartel('POLICARABOBO · COMANDO', 5, 0.42, 0, Y0 + 3.45, 0, { fondo: '#1a2747', tinta: '#ffd76a' });
  // Patio de los presos: muro atrás y a los lados, rejas al frente para que se vea desde la calle
  sitio(o, 95, -26);
  const muro = (x0, x1, z0, z1) => { o.p('bloque', x1 - x0, 3.4, z1 - z0, (x0 + x1) / 2, Y0 + 1.7, (z0 + z1) / 2); o.choque(x0, x1, z0, z1, 4); };
  muro(93.5, P.x1 + 1, P.z0 - 0.9, P.z0 - 0.6); muro(93.5, P.x1 + 1, P.z1 + 0.6, P.z1 + 0.9);
  const x = P.x1 + 0.85, a = P.z0 - 0.6, b = P.z1 + 0.6;
  for (let z = a; z <= b; z += 0.3) c.cil(0.028, 0.028, 3.4, x, Y0 + 1.7, z, 0x55595d, 5);
  for (const y of [0.15, 1.7, 3.35]) c.caja(0.07, 0.07, b - a, x, Y0 + y, (a + b) / 2, 0x55595d);
  o.choque(x - 0.12, x + 0.12, a, b, 4, true);
  c.caja(0.5, 0.45, 3.4, 94.1, Y0 + 0.23, -26, 0x8d8373); // banco de cemento
  o.choque(93.8, 94.4, -27.7, -24.3, 0.6, true);
  o.en(x + 0.06, -26, E);
  o.cartel('RETÉN LA ZULIA', 3.2, 0.5, 0, Y0 + 2.6, 0, { fondo: '#f1efe8', tinta: '#8f1f1f', borde: '#1a2747' });
  sitio(o, 95, -8);
  bandera(o, 105, Y0, -5, 7);
  o.faroles.push([96, Y0 + 3.6, -14, 8]);
}

function muellePesquero(o) {
  sitio(o, -37, -150);
  const c = o.capas.color, X = -37, Z = -148.5;
  for (const s of [-1, 1]) { c.caja(0.4, 4.2, 0.4, X + s * 5.1, Y0 + 2.1, Z + 1.1, 0x2f9aa0); o.choque(X + s * 5.1 - 0.2, X + s * 5.1 + 0.2, Z + 0.9, Z + 1.3, 5, true); }
  c.caja(10.8, 0.85, 0.2, X, Y0 + 4, Z + 1.1, 0x2f9aa0);
  o.en(X, Z + 1.1);
  for (const g of [0, Math.PI]) o.cartel('MUELLE PESQUERO', 8.6, 0.68, 0, Y0 + 4, g ? -0.12 : 0.12, { fondo: null, tinta: '#ffffff' }, g);
  // Cavas de pescado, cestas y redes contra las barandas
  sitio(o, -37, -162);
  for (const [z, s, k] of [[-153, -1, 0xf1efe8], [-154.4, -1, 0x2f6da8], [-158, 1, 0xf1efe8], [-163.5, -1, 0xd9552c], [-168, 1, 0x2f6da8]]) {
    const x = X + s * 3.7;
    c.caja(0.8, 0.62, 1.15, x, Y0 + 0.31, z, k).caja(0.86, 0.1, 1.2, x, Y0 + 0.67, z, 0xd8d5cc);
    o.choque(x - 0.4, x + 0.4, z - 0.6, z + 0.6, 0.8, true);
  }
  for (const [z, s] of [[-155.8, 1], [-161, -1], [-165.6, 1]]) for (let q = 0; q < 3; q++) c.cil(0.5 - q * 0.12, 0.62 - q * 0.12, 0.16, X + s * 3.6, Y0 + 0.08 + q * 0.15, z, q % 2 ? 0x5f7f86 : 0x7d8f86, 9);
  // Peñeros amarrados a los lados
  for (const [x, z, k, n] of [[X - 6.6, -166, 0xd9552c, 'EL PESCADOR'], [X + 6.6, -162, 0x2f7fae, 'BRISA PORTEÑA']]) {
    o.en(x, z);
    c.hexa([-2.6, 1.8, 0.62, 0.58], [-2.7, 3, 0.95, 0.18], -1.25, [-0.5, -0.15], k).hexa([-2.3, 1.6, 0.5, 0.48], [-2.5, 2.6, 0.8, 0.15], -0.8, [-0.47, -0.13], 0x6b4f30);
    for (const b of [-1.3, 0.2]) c.caja(1.5, 0.05, 0.3, 0, -0.45, b, 0xd8c39a);
    c.caja(0.34, 0.5, 0.3, 0, -0.25, -2.7, 0x2a2c30);
    for (const s of [-1, 1]) o.cartel(n, 1.6, 0.26, s * 0.84, -0.8, -0.6, { fondo: null, tinta: '#ffffff' }, s * E);
  }
}

export function puertoCabello(o) {
  banco(o);
  catania(o);
  laZulia(o);
  muellePesquero(o);
  // Las placas van en las esquinas, sobre el borde de la acera
  placa(o, -62.4, -66.2, 'AV. BARTOLOMÉ SALOM', E, 2.7); placa(o, -77.2, 13.8, 'AV. BARTOLOMÉ SALOM', E, 2.7);
  placa(o, -11.4, -66.4, 'CALLE LOS LANCEROS', 0, 2.6); placa(o, 56, -77.6, 'CALLE LOS LANCEROS', 0, 2.6);
  placa(o, -61.6, 25.8, 'RANCHO GRANDE', 0); placa(o, 100, -127.6, 'PLAYA QUIZANDAL', 0); placa(o, -8, -127.6, 'EL MALECÓN', 0);
  // Bienvenida de Quizandal, de cara al paseo
  o.en(88, -146.2);
  o.capas.color.caja(9, 0.35, 0.8, 0, Y0 + 0.18, 0, 0xf4ead2);
  for (const g of [0, Math.PI]) o.cartel('QUIZANDAL', 8.6, 1.7, 0, Y0 + 1.2, g ? -0.05 : 0.05, { fondo: null, tinta: '#1f8a8f' }, g);
  o.choque(-4.4, 4.4, -0.4, 0.4, 0.9, true);
}
/** Terreno que ocupa La Zulia: ahí no crece monte. */
export const despejado = (x, z) => x > 83 && x < 107.4 && z > -36 && z < -1;
