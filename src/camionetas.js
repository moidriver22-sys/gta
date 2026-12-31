import { tono } from './utils.js';
import { armarCarro, cabina, cartel, NEGRO } from './modelos.js';

// Las camionetas de la calle. Todo sale en dos mallas por vehículo (carrocería y luces), igual que los carros.
const PI = Math.PI, CROMO = 0xc9ccd0, VIDRIO = 0x1b262d, AMBAR = 0xf0912c, ROJO = 0xc41f1a, GRIS = 0x3a3c40;

/** Pick-up doble cabina con la batea abierta. `extra(m)` agrega piezas (tubos, coctelera…). */
export function pickup(col, { extra, vidrio = VIDRIO, rin = CROMO } = {}) {
  const lado = [[0.84, 0.44], [0.91, 0.62], [0.92, 0.98]];
  const capo = (k, y) => [[0.84 * k, 0.44], [0.91 * k, 0.62], [0.92 * k, 0.95], [0.86 * k, y - 0.05], [0.6 * k, y], [0, y + 0.02]];
  return armarCarro({
    eje: 3.15, r: 0.39, via: 0.77, rin, brazos: 6, color: tono(col, 0.82),
    carroceria(m) {
      m.loft([[-0.82, capo(1, 1.12)], [1.0, capo(1, 1.12)], [1.35, capo(1, 1.12)], [2.2, capo(0.985, 1.05)], [2.48, capo(0.94, 0.98)]], col);
      const batea = [...lado, [0.9, 1.12], [0.82, 1.12], [0.82, 0.74], [0, 0.74]];
      m.loft([[-2.5, batea], [-0.8, batea]], col);
      m.caja(1.66, 0.4, 0.07, 0, 0.93, -2.47, col).caja(0.5, 0.05, 0.03, 0, 0.98, -2.52, NEGRO); // compuerta
      m.caja(1.6, 0.02, 1.62, 0, 0.752, -1.65, 0x26282b); // piso de la batea
      cabina(m, col, [-0.8, 1.12], [-0.62, 0.42], 0.86, 0.71, 1.12, 1.66, 0.14, vidrio, col);
      m.caja(1.72, 0.2, 0.14, 0, 0.5, 2.5, GRIS).caja(1.66, 0.14, 0.12, 0, 0.52, -2.56, CROMO);
      m.caja(1.06, 0.24, 0.05, 0, 0.8, 2.47, NEGRO).caja(1.1, 0.05, 0.06, 0, 0.82, 2.48, CROMO);
      for (const s of [-1, 1]) m.caja(0.1, 0.05, 1.7, s * 0.88, 0.36, 0.1, NEGRO); // estribos
      extra?.(m);
    },
    luces(l) {
      for (const s of [-1, 1]) l.caja(0.24, 0.19, 0.05, s * 0.68, 0.81, 2.45, 0xe8eef0).caja(0.08, 0.17, 0.05, s * 0.83, 0.81, 2.4, AMBAR).caja(0.1, 0.3, 0.05, s * 0.86, 0.94, -2.5, ROJO);
    },
  });
}

/** Buseta por puesto: corta, cuadrada y con su cartel de ruta. */
export function buseta(col) {
  const L = 2.65, A = 0.95, blanco = 0xf1efe8;
  const p = armarCarro({
    eje: 3, r: 0.36, via: 0.8, rin: 0xb9bcc0, brazos: 5, color: tono(col, 0.8),
    carroceria(m) {
      const q = (k, y) => [[A * 0.92 * k, 0.36], [A * k, 0.55], [A * k, 1.15], [A * 0.9 * k, y - 0.18], [A * 0.72 * k, y], [0, y + 0.05]];
      m.loft([[-L, q(0.97, 2.12)], [-L + 0.2, q(1, 2.2)], [1.45, q(1, 2.2)], [1.95, q(0.98, 2.05)]], blanco);
      m.loft([[1.9, [[A * 0.92, 0.36], [A, 0.55], [A * 0.99, 1.1], [A * 0.85, 1.2], [A * 0.5, 1.22], [0, 1.23]]], [L - 0.05, [[A * 0.86, 0.38], [A * 0.93, 0.55], [A * 0.9, 0.9], [A * 0.8, 1], [A * 0.5, 1.02], [0, 1.03]]]], blanco);
      m.hexa([1.86, 2.36, 0.84], [1.8, 1.96, 0.72], 1.12, 2.0, VIDRIO); // parabrisas
      for (const s of [-1, 1]) {
        m.caja(0.02, 0.26, L * 2 - 0.5, s * (A + 0.004), 0.78, -0.12, col).caja(0.02, 0.06, L * 2 - 0.5, s * (A + 0.004), 1.0, -0.12, 0xf0b429);
        for (let i = 0; i < 4; i++) m.caja(0.06, 0.56, 0.92, s * (A * 0.945), 1.52, -2.0 + i * 1.02, VIDRIO, { rz: s * 0.1 });
        m.caja(0.05, 0.28, 0.14, s * (A + 0.12), 1.4, 1.95, NEGRO);
      }
      m.caja(1.45, 0.55, 0.05, 0, 1.6, -L + 0.0, VIDRIO).caja(1.8, 0.18, 0.12, 0, 0.44, L - 0.02, GRIS).caja(1.8, 0.18, 0.12, 0, 0.44, -L, GRIS).caja(0.9, 0.17, 0.04, 0, 0.78, L - 0.03, NEGRO);
      m.caja(1.3, 0.08, 2.4, 0, 2.29, -0.7, 0xb9bcc0); // parrilla del techo
    },
    luces(l) { for (const s of [-1, 1]) l.caja(0.26, 0.17, 0.05, s * 0.68, 0.78, L - 0.04, 0xe8eef0).caja(0.12, 0.34, 0.05, s * 0.8, 0.95, -L, ROJO); },
  });
  p.g.add(cartel('MALECÓN - RANCHO GRANDE', 1.25, 0.16, { fondo: '#14181c', tinta: '#ffb52e' }, 0, 2.13, 1.93));
  return p;
}

/** Camión 350 de reparto con cava. La distribuidora es inventada. */
export function camionReparto(col) {
  const p = armarCarro({
    eje: 3.5, r: 0.42, via: 0.86, rin: 0xd8d5cc, brazos: 5, color: 0x24282b,
    carroceria(m) {
      m.caja(1.1, 0.18, 5.8, 0, 0.58, -0.2, 0x2a2c30);
      m.loft([[1.0, [[0.9, 0.5], [0.96, 0.75], [0.96, 1.25], [0.86, 1.85], [0.7, 1.98], [0, 2.02]]], [1.9, [[0.9, 0.5], [0.96, 0.75], [0.95, 1.25], [0.83, 1.85], [0.68, 1.96], [0, 2.0]]], [2.25, [[0.89, 0.5], [0.95, 0.75], [0.93, 1.16], [0.8, 1.24], [0.5, 1.27], [0, 1.28]]], [2.95, [[0.82, 0.5], [0.88, 0.75], [0.86, 1.0], [0.76, 1.08], [0.5, 1.1], [0, 1.11]]]], col);
      m.hexa([1.95, 2.28, 0.82], [1.85, 1.94, 0.74], 1.24, 1.88, VIDRIO);
      for (const s of [-1, 1]) m.caja(0.05, 0.48, 0.72, s * 0.9, 1.52, 1.5, VIDRIO, { rz: s * 0.14 }).caja(0.05, 0.32, 0.15, s * 1.12, 1.55, 1.95, NEGRO).barra([s * 0.9, 1.6, 1.9], [s * 1.1, 1.62, 1.95], 0.03, NEGRO);
      m.caja(2.06, 1.95, 3.85, 0, 1.68, -1.12, 0xf3f1ea).caja(2.1, 0.1, 3.89, 0, 0.72, -1.12, col).caja(2.1, 0.08, 3.89, 0, 2.66, -1.12, 0xb9bcc0);
      m.caja(0.03, 1.8, 0.03, 0, 1.65, -3.06, GRIS).caja(2.0, 0.16, 0.1, 0, 0.5, -3.1, GRIS).caja(1.8, 0.2, 0.12, 0, 0.55, 2.95, GRIS).caja(1, 0.2, 0.04, 0, 0.85, 2.92, NEGRO);
    },
    luces(l) { for (const s of [-1, 1]) l.cil(0.1, 0.1, 0.05, s * 0.66, 0.86, 2.92, 0xe8eef0, 12, PI / 2).caja(0.18, 0.12, 0.05, s * 0.85, 0.62, -3.08, ROJO); },
  });
  for (const s of [-1, 1]) p.g.add(cartel('DISTRIBUIDORA EL PUERTO', 3.1, 0.42, { fondo: null, tinta: '#1f4fa8' }, s * 1.04, 1.85, -1.12, (s * PI) / 2));
  return p;
}

/** Camioneta cerrada (SUV): alta, con parrilla de techo y el caucho de repuesto atrás. */
export function suv(col) {
  const q = (k, y) => [[0.8 * k, 0.4], [0.87 * k, 0.58], [0.88 * k, 0.9], [0.82 * k, y - 0.05], [0.6 * k, y], [0, y + 0.02]];
  return armarCarro({
    eje: 2.6, r: 0.36, via: 0.74, rin: CROMO, brazos: 5, color: tono(col, 0.75),
    carroceria(m) {
      m.loft([[-2.05, q(0.95, 1.04)], [-1.9, q(1, 1.08)], [0.9, q(1, 1.08)], [1.75, q(0.98, 1.02)], [2.05, q(0.9, 0.94)]], col);
      cabina(m, col, [-1.95, 1.0], [-1.72, 0.32], 0.82, 0.68, 1.07, 1.66, -0.35, VIDRIO, col);
      for (const s of [-1, 1]) {
        m.barra([s * 0.56, 1.78, -1.55], [s * 0.56, 1.78, 0.15], 0.045, GRIS).caja(0.03, 0.16, 3.7, s * 0.875, 0.48, 0, GRIS); // rieles y faldón
        m.barra([s * 0.8, 1.08, -0.95], [s * 0.69, 1.66, -0.93], 0.07, col);
        for (const z of [0.85, -0.25, -1.1]) m.caja(0.012, 0.42, 0.014, s * 0.882, 0.82, z, tono(col, 0.45));
      }
      for (const z of [-1.3, -0.1]) m.barra([-0.56, 1.8, z], [0.56, 1.8, z], 0.035, GRIS);
      m.cil(0.33, 0.33, 0.2, 0.1, 0.98, -2.12, 0x18171a, 14, PI / 2).cil(0.2, 0.2, 0.22, 0.1, 0.98, -2.13, col, 12, PI / 2); // repuesto
      m.caja(1.6, 0.2, 0.14, 0, 0.48, 2.06, GRIS).caja(1.6, 0.18, 0.12, 0, 0.5, -2.06, GRIS).caja(0.82, 0.18, 0.05, 0, 0.78, 2.03, NEGRO).caja(0.86, 0.035, 0.06, 0, 0.8, 2.04, CROMO).caja(0.34, 0.11, 0.02, 0, 0.5, 2.14, 0xe9e4d2);
    },
    luces(l) { for (const s of [-1, 1]) l.caja(0.28, 0.17, 0.06, s * 0.6, 0.79, 2.02, 0xe8eef0).caja(0.07, 0.15, 0.06, s * 0.77, 0.79, 1.97, AMBAR).caja(0.11, 0.42, 0.05, s * 0.76, 1.0, -2.05, ROJO); },
  });
}

/** Van de carga y pasajeros, de trompa corta. */
export function van(col) {
  const q = (k, y) => [[0.8 * k, 0.32], [0.87 * k, 0.5], [0.88 * k, 1.05], [0.8 * k, y - 0.16], [0.62 * k, y], [0, y + 0.05]];
  return armarCarro({
    eje: 2.75, r: 0.34, via: 0.74, rin: 0xb9bcc0, brazos: 6, color: tono(col, 0.8),
    carroceria(m) {
      m.loft([[-2.35, q(0.97, 1.92)], [-2.2, q(1, 1.98)], [1.1, q(1, 1.98)], [1.45, q(0.98, 1.88)]], col);
      m.loft([[1.4, [[0.79, 0.32], [0.86, 0.5], [0.86, 1.02], [0.76, 1.14], [0.5, 1.17], [0, 1.18]]], [2.3, [[0.72, 0.34], [0.8, 0.5], [0.78, 0.84], [0.68, 0.95], [0.45, 0.98], [0, 0.99]]]], col);
      m.hexa([1.4, 2.0, 0.76], [1.3, 1.44, 0.64], 1.08, 1.84, VIDRIO); // parabrisas
      for (const s of [-1, 1]) {
        for (const [z, w] of [[0.85, 0.85], [-0.3, 1.2], [-1.6, 1.15]]) m.caja(0.05, 0.5, w, s * 0.83, 1.42, z, VIDRIO, { rz: s * 0.13 });
        m.caja(0.014, 0.03, 2.5, s * 0.885, 1.02, -0.9, GRIS).caja(0.05, 0.22, 0.13, s * 0.98, 1.28, 1.45, NEGRO); // riel de la puerta y retrovisor
      }
      m.caja(1.25, 0.5, 0.05, 0, 1.45, -2.35, VIDRIO).caja(1.62, 0.2, 0.12, 0, 0.44, 2.3, GRIS).caja(1.62, 0.18, 0.1, 0, 0.44, -2.36, GRIS).caja(0.8, 0.12, 0.05, 0, 0.72, 2.31, NEGRO).caja(0.34, 0.11, 0.02, 0, 0.48, 2.37, 0xe9e4d2);
    },
    luces(l) { for (const s of [-1, 1]) l.caja(0.3, 0.17, 0.06, s * 0.57, 0.76, 2.29, 0xe8eef0).caja(0.1, 0.4, 0.05, s * 0.76, 0.98, -2.34, ROJO); },
  });
}

/** Carro viejo cuadrado: sedán, o de dos volúmenes con `cola` corta. */
export function carroViejo(col, corto = false) {
  const zb = corto ? -1.72 : -2.08, q = (k, y) => [[0.74 * k, 0.24], [0.81 * k, 0.42], [0.82 * k, 0.72], [0.76 * k, y - 0.05], [0.6 * k, y], [0, y + 0.02]];
  return armarCarro({
    eje: 2.42, r: 0.3, via: 0.7, rin: 0xaeb2b5, brazos: 7, color: col,
    carroceria(m) {
      m.loft([[zb, q(0.95, 0.9)], [zb + 0.15, q(1, 0.95)], [0.85, q(1, 0.92)], [1.65, q(0.97, 0.84)], [2.0, q(0.88, 0.74)]], col);
      cabina(m, col, corto ? [-1.62, 0.95] : [-1.4, 0.95], corto ? [-1.3, 0.15] : [-0.92, 0.15], 0.75, 0.58, 0.91, 1.4, -0.3, VIDRIO, NEGRO);
      for (const s of [-1, 1]) { m.caja(0.02, 0.07, 3.1, s * 0.822, 0.56, 0, GRIS); for (const z of [0.72, -0.3, -1.05]) m.caja(0.012, 0.4, 0.014, s * 0.822, 0.66, z, tono(col, 0.45)); }
      m.caja(1.5, 0.17, 0.12, 0, 0.4, 2.0, GRIS).caja(1.5, 0.17, 0.12, 0, 0.42, zb - 0.02, GRIS).caja(0.72, 0.12, 0.05, 0, 0.62, 2.0, NEGRO);
      for (const z of [2.07, zb - 0.09]) m.caja(0.34, 0.11, 0.015, 0, 0.42, z, 0xe9e4d2);
    },
    luces(l) { for (const s of [-1, 1]) l.caja(0.28, 0.13, 0.05, s * 0.54, 0.62, 1.99, 0xe8eef0).caja(0.24, 0.17, 0.05, s * 0.57, 0.72, zb, ROJO); },
  });
}
