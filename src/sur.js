import * as THREE from 'three';
import { tono } from './utils.js';
import { Y0, fila, arbol, arbusto, mata, dracaena, cambur, palmera, tendedero, silla } from './obra.js';
import { mancha } from './casassur.js';
import { CALZADAS_SUR, ABERTURAS, ESCALONES, HUELLA, PARQUE, REDOMA, Z_VIEJA } from './planosur.js';

// La ampliación al sur, copiada de los videos: callejones, terreno de los mangos, escombros, calle principal, parque y redoma.
const T = 3.4, AMARILLO = 0xe8ae2c, B = 0xf6f3ec;

/** Llena lo que quedó suelto en la última hilera del mapa viejo al abrir paso a las calles. */
export function rellenarHilera(o, r, quitadas) {
  const juntas = [];
  for (const [a, b] of [...quitadas].sort((p, q) => p[0] - q[0])) { const u = juntas.at(-1); if (u && a < u[1] + 0.05) u[1] = Math.max(u[1], b); else juntas.push([a, b]); }
  for (const [a, b] of juntas) {
    let x = a;
    for (const [p, q] of [...ABERTURAS.filter(([p, q]) => q > a && p < b), [b, b]]) {
      const w = Math.min(p, b) - x;
      if (w > 0.4) fila(o, r, 'N', 79, x + w, x, [w > 16 ? '*' : [w < 5 ? 'muroSimple' : w < 8 ? 'sencilla' : r.de(['losasRejas', 'arcosClaros', 'cremaRustica']), w]], 14);
      x = Math.max(x, q);
    }
  }
}

export function barrioSur(o, r, { suelo, enCalle, postes, limite }) {
  const c = () => o.capas.color;
  const mundo = (x, z) => { o.en(x, z); o.ctx.base.identity(); };
  const F = (...a) => fila(o, r, ...a);
  /** Letras pintadas en el piso. */
  const pintado = (texto, w, h, x, z, giro, tinta) => {
    o.en(x, z, giro);
    o.ctx.base.multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)); // el plano queda acostado
    o.cartel(texto, w, h, 0, 0, 0, { fondo: null, tinta, fuente: '700 {}px "Segoe Print", "Comic Sans MS", cursive' });
  };
  const curva = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
  const losa = (x0, x1, z0, z1, y, color = 0xffffff) => { mundo((x0 + x1) / 2, (z0 + z1) / 2); suelo(o, 'acera', x0, x1, z0, z1, y, color); };
  const raya = (w, d, x, z, color = 0xe6e2d6, y = 0.014) => { mundo(x, z); o.capas.pintura.caja(w, 0.004, d, x, y, z, color); };

  // ───────── Suelo, brocales y aceras ─────────
  const unicos = (a, b, ...mas) => [...new Set([...CALZADAS_SUR.flatMap((k) => [k[a], k[b]]), ...mas])].sort((p, q) => p - q);
  const xs = unicos('x0', 'x1', limite.x0 - 1, limite.x1, -97, 24, 54.5), zs = unicos('z0', 'z1', Z_VIEJA, 164.8, 190, limite.z1 + 1).filter((z) => z >= 76.5);
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const x0 = xs[i], x1 = xs[i + 1], z0 = zs[j], z1 = zs[j + 1], x = (x0 + x1) / 2, z = (z0 + z1) / 2, k = CALZADAS_SUR.find((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1);
    if (!k && z < Z_VIEJA) continue; // ese pedazo ya lo puso el mapa viejo
    mundo(x, z);
    if (k) suelo(o, k.tipo, x0, x1, z0, z1, 0);
    else suelo(o, x < -97 || x > 101 || (x > PARQUE.x0 && x < PARQUE.x1 && z > PARQUE.z0 && z < PARQUE.z1) ? 'pasto' : 'tierra', x0, x1, z0, z1, Y0 - 0.01);
  }
  for (const k of CALZADAS_SUR) for (const [enX, fijo, ad, a, b] of [[true, k.z0, -1, k.x0, k.x1], [true, k.z1, 1, k.x0, k.x1], [false, k.x0, -1, k.z0, k.z1], [false, k.x1, 1, k.z0, k.z1]]) {
    const n = Math.round((b - a) / 2.2), l = (b - a) / n, tierra = k.tipo === 'tierra';
    let desde = null;
    for (let i = 0; i <= n; i++) {
      const s = a + (i + 0.5) * l, libre = i < n && !enCalle(enX ? s : fijo + ad * 0.5, enX ? fijo + ad * 0.5 : s);
      if (libre && desde === null) desde = a + i * l;
      if (!libre && desde !== null) { // tramo corrido de acera
        const fin = a + i * l, p = [fijo, fijo + ad * k.acera].sort((u, v) => u - v);
        mundo(enX ? (desde + fin) / 2 : fijo, enX ? fijo : (desde + fin) / 2);
        suelo(o, 'acera', ...(enX ? [desde, fin, ...p] : [...p, desde, fin]), Y0);
        desde = null;
      }
      if (!libre || (tierra && r.si(0.3))) continue;
      const h = fijo + ad * 0.1, alto = tierra ? 0.155 : 0.19, color = k.brocal === 'amarillo' && !(k.id === 'avSur' && ad > 0 && enX) ? tono(r.si(0.12) ? 0xc4b48a : AMARILLO, r.entre(0.86, 1.04)) : r.si(0.15) ? 0xe6e2d8 : tono(0xb2ab9c, r.entre(0.85, 1.05));
      mundo(enX ? s : h, enX ? h : s);
      c().caja(enX ? l - 0.03 : 0.2, alto, enX ? 0.2 : l - 0.03, enX ? s : h, alto / 2, enX ? h : s, color);
      if (r.si(0.22)) mata(o, r, enX ? s : fijo - ad * 0.12, enX ? fijo - ad * 0.12 : s, r.entre(0.12, 0.28), 0);
      if (r.si(0.12)) mata(o, r, enX ? s : fijo + ad * r.entre(0.6, k.acera), enX ? fijo + ad * r.entre(0.6, k.acera) : s, r.entre(0.12, 0.3));
    }
  }

  // ───────── Hileras de casas ─────────
  const P = 7;
  // Callejón de las rejas: bloque húmedo a la entrada, después las verdes de círculos
  F('E', -4 - T / 2, 97.4, 79, [['verdeVivo', 9.4], ['muroHumedo', 9]], P);
  F('O', -4 + T / 2, 79, 97.4, [['muroHumedo', 8, { color: 0xd8d2c6, mat: 'bloque' }], ['olivaCirculos', 10.4]], P);
  // Calle de tierra, acera norte
  F('S', 97.6, -60.4, -12.8, [['azulCrema', 13], ['ranuras', 15.6], ['lajaOcre', 9], ['dosPuertas', 10]], 4.2);
  F('S', 97.6, 4.8, 54.4, [['magenta', 13], ['limon', 8], ['azulViejo', 11], ['peladaBlanca', 8.6], ['puertaMorada', 9]], 4.2);
  // Acera sur: los dos lados del callejón de los escalones
  F('N', 110.2, -31.7, -57.6, [['morada', 9.4], ['turquesa', 16.5]], 15);
  F('E', -21.8, 126.6, 110.2, [['turquesa', 9], ['grisRustica', 7.4]], 6.4);
  F('N', 110.2, -21.8, -28.2, [['muroHumedo', 6.4]], 0.6);
  // Alrededor del terreno de los mangos
  F('N', 129.2, 34.4, -28.2, [['ocreRejas', 11], ['lajaBalcon', 12], ['grisCerca', 12], ['turquesa', 15.6], ['blancaLarga', 12]], 2.8);
  F('O', 26, 110.2, 126.4, [['naranjaRosa', 9], ['rosaArcos', 7.2]], 7);
  // Callejón del escombro: la casa larga de listones negros
  F('E', 36.3, 139, 111, [['naranjaArcos', 10], ['lamasNegras', 18]], 1.8);
  F('E', 54.5, 139.8, 110.6, [['muroMelocoton', 12], ['kiosco', 6.2], ['muroOxido', 11]], 3);
  F('S', 118, 47, 54, [['murallaBlanca', 4.4]], 7.8);
  // Calle principal, acera norte, con su explanada de concreto adelante
  F('S', 140, -57.4, -31.7, [['erreluz', 15], ['localCeleste', 10.7]], 7.8);
  F('S', 140, -28.3, 34.6, [['beigeMagenta', 9.9], ['azulTerraza', 11.4], ['mentaMuro', 4.6], ['naranjaCochera', 14], ['ladrilloArcos', 10.4], ['toldoNegro', 4.6], ['arcosBlancos', 8]], 7.8);
  F('S', 140, 39.7, 54.4, [['blancaRustica', 14.7]], 7.8);
  // Avenida
  F('O', -60.5, 111, 139.6, [['muroOxido', 10], ['celesteBajo', 9.6], ['peladaBlanca', 9]], 2.9);
  F('E', -79.5, 231, 95, [['terrazaDos', 12], ['amarillaAzul', 11], ['muroMelocoton', 17], ['kiosco', 6], ['ladrilloAlto', 11], ['cremaRustica', 9], ['lajaOrnada', 11], ['verdeAgua', 10], ['celesteBajo', 9], ['gris2', 10], ['arcosClaros', 11], ['beigeMagenta', 10], ['blancaRustica', 9]], 14);
  // Calle del cerro
  F('S', 202.4, -57.4, 54.4, [['celesteBajo', 9], ['blancaRustica', 9], ['cremaRustica', 10], ['lajaOrnada', 12], ['beigeMagenta', 11], ['muroMelocoton', 15, { porton: 0.3 }], ['muroOxido', 11], ['kiosco', 6], ['ladrilloAlto', 10.8], ['arcosBlancos', 9], ['verdeAgua', 9]], 11);
  F('O', -60.5, 191, 202.2, [['cremaRustica', 11.2]], 2.9);
  F('E', 57.5 - 3, 202.2, 191, [['muroOxido', 11.2]], 2.6);
  F('N', 217, 70, 30, [['edificio3', 13], ['amarillaAzul', 10], ['terrazaDos', 11], ['muroSimple', 6]], 14);
  F('N', 226, 30, -20, [['solCeleste', 9.6], ['mentaArcos', 10], ['portonOcre', 6.4], ['limaArcos', 12], ['ladrilloPelado', 5], ['ocreArco', 7]], 9);
  F('N', 217, -20, -79.4, [['arcosClaros', 10], ['lajaOrnada', 11], ['verdeAgua', 9.4], ['ladrilloAlto', 10], ['cremaRustica', 9], ['limon', 10]], 14);
  for (const x of [-20, 30]) { mundo(x, 221.5); o.p('bloque', 0.24, 2.4, 9, x, Y0 + 1.2, 221.5); o.col.agregar(x - 0.12, x + 0.12, 217, 226, 2.5); }
  // Lindero, acera este, y lo que rodea la redoma
  F('O', 69.5, 95, 137.6, [['lajaOrnada', 11], ['cremaRustica', 9.6], ['ladrilloAlto', 11], ['celesteBajo', 11]], 12);
  F('S', 137.6, 81.6, 103.6, [['amarillaAzul', 11], ['arcosClaros', 11]], 11);
  F('O', 103.7, 137.6, 173.4, [['rosaArcos', 12], ['terrazaDos', 12], ['verdeAgua', 11.8]], 12);
  F('N', 173.4, 103.6, 81.6, [['gris2', 11], ['azulCrema', 11]], 11);
  F('O', 69.5, 173.4, 231, [['muroMelocoton', 15], ['beigeMagenta', 11], ['kiosco', 7], ['blancaRustica', 12.6], ['ladrilloAlto', 12]], 12);

  callejones(); terrenoMangos(); escombros(); principal(); hidrocentro(); parque(); redoma(); patiosFondo(); veredas();

  // ───────── Callejones: concreto con canaletas a los lados, cables y monte ─────────
  function callejones() {
    for (const [x, z0, z1] of [[-4, 76.5, 99.4], [-30, 108, 140], [38, 108, 140]]) {
      losa(x - T / 2, x + T / 2, z0 + 0.02, z1, Y0 + 0.006, 0xe2ddd2);
      for (const s of [-1, 1]) {
        raya(0.24, z1 - z0, x + s * 1.02, (z0 + z1) / 2, 0x6f6a60, Y0 + 0.012); // canaleta
        mundo(x, (z0 + z1) / 2);
        const e = ESCALONES.find((q) => q[0] === x);
        for (let z = z0; z < z1; z += 2.3) { // la acerita pegada a la pared, partida en losas; donde hay escalones se corta
          if (e && z + 2.3 > e[2] && z < e[3]) continue;
          c().caja(0.5, 0.1, 2.24, x + s * 1.44, Y0 + 0.05, z + 1.15, tono(0xc9c3b6, r.entre(0.85, 1.05)));
        }
        c().tubo([x + s * 0.86, Y0 + 0.05, z0 + 1], [x + s * 0.82, Y0 + 0.05, z1 - 1], 0.022, 0.022, s > 0 ? 0x1c1c1e : 0x2f5f8a, 5); // manguera y cable a ras de suelo
      }
      for (let i = 0; i < 26; i++) mata(o, r, x + r.de([-1, 1]) * r.entre(1.05, 1.55), r.entre(z0 + 1, z1 - 1), r.entre(0.1, 0.34));
      for (let i = 0; i < 3; i++) { mundo(x, (z0 + z1) / 2); o.capas.pintura.geo(new THREE.CircleGeometry(r.entre(0.3, 0.6), 10), 0x8fa0a8, x + r.entre(-0.4, 0.4), Y0 + 0.016, r.entre(z0 + 3, z1 - 3), -Math.PI / 2, 0, 0, 1, 1.7, 1); }
    }
    for (const [x, , z0, z1, alto] of ESCALONES) { // suben, descanso y bajan
      const n = Math.round(alto / 0.18);
      mundo(x, (z0 + z1) / 2);
      for (let k = 0; k < n; k++) {
        const a = z0 + (k + 0.5) * HUELLA, b = z1 - (k + 0.5) * HUELLA, y = Y0 + k * 0.18;
        o.p('acera', T, 0.18, b - a, x, y + 0.09, (a + b) / 2, 0xe9e4d8);
        for (const z of [a, b]) c().caja(T, 0.04, 0.06, x, y + 0.165, z, 0x9a9488);
      }
    }
    // El tubo del poste con la caja de medidores, a la salida de los escalones, y una escalerita suelta como la del video
    mundo(-32, 109);
    for (let k = 0; k < 3; k++) o.p('acera', 1.5, 0.18 * (k + 1), 0.4, -21.0, Y0 + 0.09 * (k + 1), 127.6 + k * 0.4, 0xd8d2c4);
    // Jardín tupido de la casa morada
    for (let i = 0; i < 9; i++) { const x = r.entre(-40.8, -33); mundo(x, 109.2); arbusto(o, r, x, 109.3 + r.entre(-0.2, 0.3), r.entre(0.6, 1.2), r.de([0x5f8f3a, 0x4f7d34, 0x7a9a3c])); if (r.si(0.6)) c().geo(new THREE.IcosahedronGeometry(0.09, 0), 0xc8242c, x + 0.2, Y0 + r.entre(0.6, 1.2), 108.8); }
    dracaena(o, r, -40.5, 109.1, 0x6f9a45);
    // Arena y columnas frente a la casa magenta, y el banco de mosaico
    monton(9, 98.9, 1.9, 0x9a948c); monton(13.5, 98.9, 1.1, 0xb9b2a4);
    mundo(7, 99);
    for (const x of [6, 16.2]) { o.p('bloque', 0.26, 1.7, 0.26, x, Y0 + 0.85, 99.1, 0xc9c4ba); o.col.agregar(x - 0.15, x + 0.15, 98.95, 99.25, 1.8, true); }
    mundo(-24, 98.8);
    c().caja(2.8, 0.42, 0.9, -24, Y0 + 0.21, 98.8, 0x9a9488);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) c().caja(0.34, 0.03, 0.29, -25.22 + i * 0.35, Y0 + 0.435, 98.5 + j * 0.3, r.de([0xe9e4d8, 0x3f5f8a, 0xc9a27a, 0xf4f1e8, 0x8a5a44]));
    o.col.agregar(-25.4, -22.6, 98.35, 99.25, 0.5, true);
    for (let x = -46.8; x < -32; x += 0.62) for (let j = 0; j < 2; j++) raya(0.58, 0.58, x, 97.95 + j * 0.62, tono(0x9c4338, r.entre(0.85, 1.1)), Y0 + 0.014); // la acera de losetas rojas
  }

  function monton(x, z, t, color) { // arena o granzón
    mundo(x, z);
    c().geo(new THREE.ConeGeometry(1, 1, 11, 2), color, x, Y0 + t * 0.24, z, 0, r() * 3, 0, t, t * 0.5, t * 0.8);
    for (let i = 0; i < 14; i++) c().geo(new THREE.IcosahedronGeometry(r.entre(0.05, 0.12), 0), tono(color, r.entre(0.85, 1.15)), x + r.entre(-1.2, 1.2) * t, Y0 + 0.03, z + r.entre(-0.95, 0.95) * t);
    o.col.agregar(x - t * 0.6, x + t * 0.6, z - t * 0.45, z + t * 0.45, 0.6, true);
  }
  function piedras(pts, t = 0.34) { // borde de piedras grandes
    for (const [x, z] of pts) { mundo(x, z); const q = t * r.entre(0.7, 1.25); c().geo(new THREE.DodecahedronGeometry(1, 0), tono(r.de([0xb5a68c, 0xa39479, 0xc4b69c]), r.entre(0.88, 1.08)), x, q * 0.35, z, r(), r() * 3, 0, q * 1.35, q * 0.75, q); }
  }

  // ───────── El terreno de los mangos ─────────
  function terrenoMangos() {
    const m = (x, z, op) => { mundo(x, z); arbol(o, r, x, z, op); };
    m(4, 118.5, { alto: 4.2, copa: 5, cargada: true }); // la mata grande
    m(-9, 114, { alto: 3.4, copa: 3.2, tipo: 'nim' }); m(14, 121.5, { alto: 3.2, copa: 3, tipo: 'nim' }); m(-13.5, 122.4, { alto: 3.2, copa: 3, cargada: true });
    for (let i = 0; i < 9; i++) { const a = i * 0.7; mundo(4, 118.5); c().barra([4 + Math.cos(a) * 0.25, 0.1, 118.5 + Math.sin(a) * 0.25], [4 + Math.cos(a) * r.entre(0.8, 1.3), 0.02, 118.5 + Math.sin(a) * r.entre(0.8, 1.3)], 0.14, 0x6f5d4a); } // raíces
    for (let i = 0; i < 130; i++) { const x = r.entre(-19, 23), z = r.entre(108.8, 125.8); mundo(x, z); if (r.si(0.45)) mata(o, r, x, z, r.entre(0.06, 0.18), 0, 0xe6d9a8); else o.capas.pintura.caja(r.entre(0.08, 0.2), 0.004, r.entre(0.06, 0.12), x, 0.012, z, r.de([0x8a5a34, 0xa87a48, 0x6f5a38, 0xc9a56a]), { ry: r() * 3 }); }
    for (let i = 0; i < 12; i++) { const x = r.entre(-18, 22), z = r.entre(109.5, 125.5); mundo(x, z); o.capas.tierra.geo(new THREE.CircleGeometry(r.entre(0.8, 2), 11), 0xe0d3ae, x, 0.007 + i * 0.0004, z, -Math.PI / 2); } // manchones de grama seca
    // Rueda de piedras quemadas, tronco para sentarse, bancos y la caja del medidor en su palo
    piedras(curva(9, (t) => [-3 + Math.cos(t * 5.6) * 0.55, 123.4 + Math.sin(t * 5.6) * 0.55]), 0.16);
    mundo(9, 113);
    c().cil(0.24, 0.28, 2.6, 9, 0.24, 113, 0x7a6650, 9, 0, 0, Math.PI / 2).caja(1.9, 0.09, 0.4, -4, 0.45, 111.2, 0x9a7a54);
    for (const x of [-4.7, -3.3]) c().caja(0.16, 0.42, 0.34, x, 0.21, 111.2, 0xb0a896);
    o.col.agregar(7.7, 10.3, 112.75, 113.25, 0.5, true); o.col.agregar(-5, -3, 111, 111.4, 0.5, true);
    mundo(-18.6, 108.3);
    c().cil(0.09, 0.12, 6.6, -18.6, 3.3, 108.3, 0xb07a48, 8).caja(0.45, 0.6, 0.2, -18.6, 2.5, 108.45, 0x8f969a);
    o.col.agregar(-18.8, -18.4, 108.1, 108.5, 6, true);
    for (const [x, z, g, k] of [[-16.6, 118, 1.4, 0xf2f1ec], [-16.8, 119.3, 1.9, 0xf2f1ec], [-15.6, 118.8, -1.5, 0x2f6da8]]) { mundo(x, z); silla(c(), x, 0, z, g, k); }
    mundo(16, 127.9);
    tendedero(o, r, [17, 2.1, 127.6], [22, 2.1, 127.6], 6);
    for (const x of [17, 22]) c().cil(0.035, 0.035, 2.1, x, 1.1, 127.6, 0x8f8069, 6);
    for (const [x, z] of [[-8.5, 127.7], [-2.5, 127.7], [12.6, 127.7]]) { mundo(x, z); arbusto(o, r, x, z, 0.7, r.de([0x5f8f3a, 0x8fa03c])); }
    mundo(10, 128); palmera(o, r, 11.6, 127.9);
  }

  // ───────── Terreno del escombro ─────────
  function escombros() {
    for (let k = 0; k < 3; k++) { mundo(46, 121.5); c().geo(new THREE.CylinderGeometry(1, 1.25, 1, 13), [0x9a9082, 0xa3988a, 0xada396][k], 46.6 - k * 0.3, Y0 + 0.07 + k * 0.1, 124 + k * 0.4, 0, k, 0, 5.4 - k * 1.5, 0.16, 6.4 - k * 1.8); }
    for (let i = 0; i < 330; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()), x = 46.4 + Math.cos(a) * d * 5.7, z = 124.2 + Math.sin(a) * d * 7, y = Y0 + 0.05 + (1 - d) * 0.32, t = r.entre(0.12, 0.42);
      mundo(46, 124);
      c().caja(t * r.entre(1, 1.9), t * r.entre(0.25, 0.5), t, x, y, z, r.de([0xd8d2c6, 0xf1eee6, 0xb0a99c, 0xa8443a, 0xc9b9a4, 0x9d978c, 0xb85a48, 0xe6e0d2]), { rx: r.entre(-0.5, 0.5), ry: r() * 3, rz: r.entre(-0.5, 0.5) });
    }
    for (const [x, z, y] of [[41, 117.6, 0.12], [41.2, 118.4, 0.12], [41, 118, 0.3], [40.8, 130.4, 0.12]]) { mundo(x, z); c().geo(new THREE.TorusGeometry(0.27, 0.1, 7, 15), 0x232326, x, Y0 + y, z, Math.PI / 2 + r.entre(-0.3, 0.3)); }
    o.col.agregar(40.7, 41.5, 117.3, 118.8, 0.5, true);
    // La escalera de concreto con su baranda blanca y la mata de sábila
    mundo(41.6, 112);
    for (let k = 0; k < 4; k++) o.p('acera', 0.5, 0.16 * (4 - k), 2, 40.4 + k * 0.5, Y0 + 0.08 * (4 - k), 113, 0xe2dccf);
    o.p('friso', 2.2, 0.8, 0.22, 41.2, Y0 + 0.4, 111.8, B);
    o.col.agregar(40.1, 42.2, 111.7, 114, 0.75, true);
    dracaena(o, r, 44.6, 116.6, 0xb9b84e); dracaena(o, r, 52.6, 131.6, 0x9fae45);
    for (let i = 0; i < 34; i++) { const x = r.entre(40.4, 53.6), z = r.de([r.entre(109.8, 114), r.entre(130.5, 131.6)]); mundo(x, z); mata(o, r, x, z, r.entre(0.2, 0.6)); }
    mundo(49, 134); arbol(o, r, 50.5, 113.2, { alto: 4, copa: 3.6, cargada: true });
    mundo(44, 131.8); for (let x = 40.2; x < 47; x += 0.5) c().caja(0.46, r.entre(1.5, 1.9), 0.05, x, Y0 + 0.85, 131.9, tono(0x5f5850, r.entre(0.8, 1.15))); // cerca de tablas viejas
    o.col.agregar(40, 47.2, 131.8, 132, 1.8);
  }

  /** Pared de ladrillos o bloques apilados en paletas. */
  function pila(x, z, nx, nz, ny, color, [a, h, p] = [0.4, 0.2, 0.2]) {
    mundo(x, z);
    const w = nx * a, d = nz * p, H = ny * h;
    c().caja(w + 0.1, 0.12, d + 0.1, x, Y0 + 0.06, z, 0x9a7a54);
    for (let j = 0; j < ny; j++) { const s = j % 2 ? 0.02 : -0.02; for (const e of [-1, 1]) for (let i = 0; i < nx; i++) c().caja(a - 0.02, h - 0.02, d / 2 - 0.02, x - w / 2 + (i + 0.5) * a + s, Y0 + 0.12 + (j + 0.5) * h, z + (e * d) / 4, tono(color, r.entre(0.86, 1.1))); }
    o.col.agregar(x - w / 2, x + w / 2, z - d / 2, z + d / 2, H + 0.2);
  }

  // ───────── Calle principal: explanada, jardineras, bloques y el NO PARE ─────────
  function principal() {
    losa(-60.4, 57.4, 140, 146.7, Y0 + 0.002, 0xf0ebe0);
    for (let x = -56; x < 56; x += 5.2) raya(0.05, 6.4, x, 143.3, 0x8f897c, Y0 + 0.012);
    for (const z of [150.35, 160.65]) for (let x = -62; x < 56; x += 4) raya(3.85, 0.13, x + 2, z);
    for (let x = -60; x < 54; x += 7) raya(2.4, 0.13, x, 155.5, 0xd9d5c9);
    // Bloques grises en paletas, ladrillo rojo y el poste amarillo
    pila(-45.6, 145.6, 6, 6, 12, 0x9b9da0); pila(-42.8, 145.8, 5, 6, 12, 0x94979a); pila(-54.6, 141.4, 5, 5, 6, 0xb8482f, [0.3, 0.16, 0.25]);
    mundo(-41, 147);
    c().cil(0.09, 0.09, 1.5, -41, Y0 + 0.75, 146.6, AMARILLO, 9).caja(0.7, 0.3, 0.45, -44.4, Y0 + 0.15, 147, 0x9a6f46);
    o.col.agregar(-41.1, -40.9, 146.5, 146.7, 1.5, true);
    monton(-34.6, 145.4, 1.3, 0xcfb98f); monton(-37.6, 145.6, 1.1, 0x9a9890);
    // Jardineras: bordes rosados, tejitas rojas y matas
    const jardin = (x0, x1, z0, z1, borde, n) => {
      const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
      mundo(x, z);
      suelo(o, 'pasto', x0, x1, z0, z1, Y0 + 0.02);
      for (const [w, d, a, b] of [[x1 - x0, 0.14, x, z0], [x1 - x0, 0.14, x, z1], [0.14, z1 - z0, x0, z], [0.14, z1 - z0, x1, z]]) c().caja(w, 0.24, d, a, Y0 + 0.12, b, borde);
      for (let i = 0; i < n; i++) { const a = r.entre(x0 + 0.4, x1 - 0.4), b = r.entre(z0 + 0.35, z1 - 0.35); if (r.si(0.5)) { arbusto(o, r, a, b, r.entre(0.3, 0.55), r.de([0x6f8f3a, 0x8a9a3c])); for (let q = 0; q < 3; q++) c().geo(new THREE.IcosahedronGeometry(0.06, 0), r.de([0xc8325a, 0xe07a2c, 0xc8242c]), a + r.entre(-0.3, 0.3), Y0 + r.entre(0.3, 0.6), b + r.entre(-0.3, 0.3)); } else mata(o, r, a, b, r.entre(0.2, 0.45)); }
      o.col.agregar(x0, x1, z0, z1, 0.35, true);
    };
    jardin(-9.5, -1.5, 144.4, 146.6, 0xe9b4ac, 9); jardin(26.5, 33, 144.6, 146, 0xb5543a, 6); jardin(41, 47.4, 144.4, 146.2, 0xb5543a, 6);
    for (const [x, z] of [[-14, 144], [-17.5, 145], [-6, 143]]) { mundo(x, z); c().geo(new THREE.SphereGeometry(1, 10, 5, 0, 6.283, 0, 1.57), 0xf1efe8, x, Y0, z, 0, 0, 0, 0.75, 0.22, 0.55); } // los domos blancos del piso
    // El jardín de los agaves con su cerquita de alambre, y la entrada con el NO PARE
    mundo(15, 145);
    suelo(o, 'pasto', 9.4, 17.4, 143.6, 149.4, Y0 + 0.02);
    for (const [x, z, h] of [[11, 146.6, 0], [13.6, 146.3, 0.9], [15.8, 145.2, 0], [12, 144.6, 0.5], [16.4, 148.2, 0.3]]) {
      if (h) for (let k = 0; k < 6; k++) c().cil(0.22 - k * 0.012, 0.17, h / 6 + 0.03, x, Y0 + (k + 0.5) * (h / 6), z, k % 2 ? 0x8a7450 : 0x6f5c40, 9);
      for (let k = 0; k < 15; k++) { const a = k * 2.4, u = 0.25 + (k % 5) * 0.17; c().barra([x, Y0 + h, z], [x + Math.cos(a) * u, Y0 + h + 0.95 - u * 0.55, z + Math.sin(a) * u], 0.05, tono(0x7f9a6a, r.entre(0.85, 1.15))); }
      o.col.agregar(x - 0.2, x + 0.2, z - 0.2, z + 0.2, 1, true);
    }
    for (const x of [9.6, 11.6, 13.6, 15.6, 17.3]) c().cil(0.025, 0.025, 0.8, x, Y0 + 0.4, 149.3, 0x4a3f36, 5);
    c().tubo([9.6, Y0 + 0.7, 149.3], [17.3, Y0 + 0.66, 149.3], 0.007, 0.007, 0x6a6a6a, 3);
    // Bandera publicitaria roja
    mundo(10, 149); c().cil(0.02, 0.025, 3, 10, Y0 + 1.5, 148.7, 0xd9dcde, 5); o.capas.tela.quadUV([10.03, Y0 + 0.7, 148.7], [10.75, Y0 + 0.7, 148.7], [10.75, Y0 + 2.7, 148.7], [10.03, Y0 + 2.9, 148.7], [[0, 0], [0.8, 0], [0.8, 1], [0, 1]], 0x9c2038);
    for (const x of [17.9, 24.1]) raya(0.24, 8.6, x, 145.2, 0xefece2, Y0 + 0.014);
    for (const z of [141.6, 143.8, 146, 148.9]) raya(6, 0.24, 21, z, 0xefece2, Y0 + 0.014);
    pintado('NO  PARE', 5.2, 1.7, 21, 147.45, Math.PI, '#f2efe6'); // se lee desde la calle
    // Caja eléctrica de la esquina, bolardos y piedras
    mundo(51.6, 146);
    c().caja(1.5, 0.28, 0.75, 51.6, Y0 + 0.14, 146, 0x3f4a44).caja(1.3, 1.75, 0.6, 51.6, Y0 + 1.1, 146, 0xc4c6b8).caja(1.4, 0.07, 0.7, 51.6, Y0 + 2, 146, 0xb0b3a6).caja(0.025, 1.55, 0.02, 51.6, Y0 + 1.1, 146.31, 0x8a8d82).caja(0.06, 0.2, 0.05, 51.75, Y0 + 1.15, 146.32, 0x3a3c3a);
    o.col.agregar(50.85, 52.35, 145.6, 146.4, 2);
    for (let i = 0; i < 9; i++) { const z = 117 + i * 2.6; mundo(56.9, z); if (i % 2) piedras([[56.8, z]], 0.42); else c().cil(0.08, 0.09, 0.75, 56.9, Y0 + 0.37, z, 0x4a3c30, 7).cil(0.085, 0.085, 0.14, 56.9, Y0 + 0.68, z, 0xf1efe8, 7); }
  }

  // ───────── HIDROCENTRO: muro blanco con franjas celestes y el portón azul ─────────
  function hidrocentro() {
    const zf = 164.7, AZ = 0x3f8fc0, x0 = 24, x1 = 54.6;
    const muro = (a, b, c0, d0, alto = 2.5) => { mundo((a + b) / 2, (c0 + d0) / 2); o.p('friso', b - a, alto, d0 - c0, (a + b) / 2, Y0 + alto / 2, (c0 + d0) / 2, 0xffffff); o.col.agregar(a, b, c0, d0, alto + Y0); };
    muro(38.2, x1, zf, zf + 0.24); muro(x0, x0 + 0.24, zf, 190); muro(x1 - 0.24, x1, zf, 190); muro(x0, x1, 190, 190.24);
    mundo(46, zf);
    for (let i = 0; i <= 4; i++) c().caja(0.42, 2.66, 0.36, x1 - 0.2 - i * 4.05, Y0 + 1.33, zf + 0.1, AZ);
    c().caja(x1 - 38.2, 0.22, 0.3, (x1 + 38.2) / 2, Y0 + 2.5, zf + 0.1, AZ).caja(x1 - 38.2, 0.2, 0.28, (x1 + 38.2) / 2, Y0 + 0.1, zf + 0.1, 0x9fb4c0);
    // De izquierda a derecha para quien mira el muro desde la calle: MINAGUAS, HIDROCENTRO, COMUNA y aguas, el pajarito
    const G = Math.PI, z = zf - 0.02, cx = (i) => x1 - 0.2 - (i + 0.5) * 4.05;
    o.cartel('MINAGUAS', 3.3, 0.62, cx(0), Y0 + 1.45, z, { fondo: null, tinta: '#1d3c66' }, G);
    o.cartel('HIDROCENTRO', 3.2, 0.44, cx(1), Y0 + 0.62, z, { fondo: null, tinta: '#17355c' }, G);
    c().cil(0.68, 0.68, 0.03, cx(1), Y0 + 1.6, z - 0.005, 0x17355c, 22, Math.PI / 2);
    for (const s of [-1, 1]) c().caja(0.17, 0.78, 0.02, cx(1) + s * 0.24, Y0 + 1.6, z - 0.03, 0xffffff);
    c().caja(0.5, 0.15, 0.02, cx(1), Y0 + 1.6, z - 0.03, 0x4fb4dc).geo(new THREE.SphereGeometry(0.13, 8, 6), 0x4fb4dc, cx(1), Y0 + 1.98, z - 0.03, 0, 0, 0, 0.8, 1.3, 0.2);
    o.cartel('COMUNA', 3.1, 0.7, cx(2), Y0 + 1.68, z, { fondo: null, tinta: '#d8483a' }, G);
    o.cartel('y aguas', 1.7, 0.44, cx(2) - 0.3, Y0 + 1.2, z, { fondo: null, tinta: '#2f8fc4' }, G);
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) c().caja(0.17, 0.09 - k * 0.012, 0.012, cx(3) + s * (0.08 + k * 0.15), Y0 + 1.5 + Math.sin(k * 1.1) * 0.08, z - 0.006, 0x24282c, { rz: s * (0.4 - k * 0.3) });
    // Portón azul oscuro
    const g0 = 25, g1 = 38, gm = (g0 + g1) / 2;
    c().caja(g1 - g0, 2.7, 0.1, gm, Y0 + 1.36, zf + 0.14, 0x17305a);
    for (let k = 0; k <= 26; k++) c().caja(0.05, 2.66, 0.05, g0 + (k * (g1 - g0)) / 26, Y0 + 1.36, zf + 0.08, 0x122649);
    for (const y of [0.06, 1.36, 2.66]) c().caja(g1 - g0, 0.1, 0.09, gm, Y0 + y, zf + 0.07, 0x1d3a6a);
    for (const x of [g0 - 0.35, g1 + 0.1]) c().caja(0.5, 2.95, 0.5, x, Y0 + 1.47, zf + 0.15, AZ);
    o.col.agregar(24, 38.4, zf, zf + 0.3, 2.85);
    losa(24.6, 38.4, 160.95, 164.6, Y0 + 0.008, 0xd9d3c4);
    // Adentro: caseta, tanque elevado y transformadores en su pórtico
    mundo(44, 180);
    o.p('friso', 13, 3.1, 7, 44, Y0 + 1.55, 182, 0xf4f3ee); c().caja(13.6, 0.24, 7.6, 44, Y0 + 3.2, 182, 0xe4e6e6).caja(13.05, 0.5, 7.05, 44, Y0 + 0.25, 182, AZ);
    for (const x of [40, 44, 48]) c().caja(1.4, 1, 0.06, x, Y0 + 1.8, 178.48, 0x24343c);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) c().cil(0.12, 0.14, 7, 31 + a * 1.3, Y0 + 3.5, 184 + b * 1.3, 0x9aa4aa, 7);
    for (const y of [2.4, 4.8]) c().caja(2.8, 0.08, 2.8, 31, Y0 + y, 184, 0x9aa4aa);
    c().cil(2, 2, 2.6, 31, Y0 + 8.2, 184, 0x5f9fc8, 16).cil(0.2, 2.1, 0.7, 31, Y0 + 9.85, 184, 0x4f8fb8, 16);
    for (const x of [50.4, 53]) c().cil(0.13, 0.16, 8.6, x, 4.3, 167.6, 0x6b5a4c, 8);
    for (const y of [6.2, 7.6, 8.4]) c().caja(3.4, 0.14, 0.14, 51.7, y, 167.6, 0x5d4e42);
    for (const x of [50.9, 51.7, 52.5]) c().cil(0.24, 0.26, 0.85, x, 5.6, 167.6, 0x8f9698, 10);
    o.col.agregar(37.5, 50.5, 178.5, 185.5, 3.4); o.col.agregar(29.5, 32.5, 182.5, 185.5, 3);
  }

  // ───────── Parque: mesas de concreto, gravilla rosada, grama artificial, campo y torres ─────────
  function parque() {
    const { x0, x1, z0, z1 } = PARQUE, GR = 0x6b7076, zf = z0;
    // Muro gris con reja negra y pilares; se entra por los claros
    const cerca = (a, b, enX, fijo) => {
      const n = Math.max(1, Math.round((b - a) / 3.4)), P2 = (s, d = 0) => (enX ? [s, fijo + d] : [fijo + d, s]);
      for (let t = a; t < b - 0.01; t += (b - a) / Math.max(1, Math.round((b - a) / 30))) {
        const f = Math.min(b, t + (b - a) / Math.max(1, Math.round((b - a) / 30))), [x, z] = P2((t + f) / 2), l = f - t;
        mundo(x, z);
        o.p('pared', enX ? l : 0.22, 0.75, enX ? 0.22 : l, x, Y0 + 0.37, z, GR);
        for (const y of [0.9, 1.72]) c().caja(enX ? l : 0.04, 0.05, enX ? 0.04 : l, x, Y0 + y, z, 0x1b1d20);
        for (let s = t + 0.1; s < f; s += 0.2) { const [p, q] = P2(s); c().caja(0.028, 1.12, 0.028, p, Y0 + 1.3, q, 0x1b1d20); }
      }
      for (let k = 0; k <= n; k++) { const [x, z] = P2(a + (k * (b - a)) / n); mundo(x, z); c().caja(0.42, 1.75, 0.42, x, Y0 + 0.87, z, tono(GR, 1.12)).caja(0.52, 0.1, 0.52, x, Y0 + 1.8, z, tono(GR, 0.9)); }
      const [u, v] = P2(a), [w, t2] = P2(b);
      o.col.agregar(Math.min(u, w) - 0.13, Math.max(u, w) + 0.13, Math.min(v, t2) - 0.13, Math.max(v, t2) + 0.13, 0.95); o.col.agregar(Math.min(u, w) - 0.1, Math.max(u, w) + 0.1, Math.min(v, t2) - 0.1, Math.max(v, t2) + 0.1, 1.9, true);
    };
    cerca(x0, -12.6, true, zf); cerca(-8.4, x1, true, zf); cerca(z0, 175, false, x0); cerca(178.6, z1, false, x0);
    for (const [x, z] of [[-11.2, zf], [-9.8, zf], [x0, 176.2], [x0, 177.4]]) { // bolardos: pasa la gente y la moto, el carro no
      mundo(x, z);
      c().cil(0.1, 0.11, 0.85, x, Y0 + 0.42, z, 0xf1efe8, 9).cil(0.105, 0.105, 0.16, x, Y0 + 0.68, z, AMARILLO, 9);
      o.col.agregar(x - 0.1, x + 0.1, z - 0.1, z + 0.1, 0.9, true);
    }
    mundo(-18, 190.4); // atrás, el muro blanco largo
    for (let x = x0; x < x1; x += 14) { const w = Math.min(14, x1 - x); mundo(x + w / 2, z1 + 0.2); o.p('friso', w, 2.3, 0.22, x + w / 2, Y0 + 1.15, z1 + 0.2, 0xfdfcf8); }
    o.col.agregar(x0, x1, z1 + 0.08, z1 + 0.32, 2.4);
    // Grama artificial, gravilla rosada y caminos
    mundo(10, 178);
    o.capas.pintura.caja(24.4, 0.01, 24.2, 11.4, Y0 + 0.004, 177.4, 0x5c7a5a);
    const disco = (x, z, a, b, k, y) => o.capas.pintura.geo(new THREE.CircleGeometry(1, 30), k, x, y, z, -Math.PI / 2, 0, 0, a, b, 1);
    disco(9, 177.5, 9.4, 10, 0xd2ada2, Y0 + 0.012);
    for (let i = 0; i < 160; i++) { const a = r() * 6.283, d = Math.sqrt(r()); c().geo(new THREE.IcosahedronGeometry(r.entre(0.03, 0.07), 0), tono(r.de([0xe2b8aa, 0xc99484, 0xefd4c8]), r.entre(0.9, 1.1)), 9 + Math.cos(a) * d * 9.2, Y0 + 0.03, 177.5 + Math.sin(a) * d * 9.8); }
    disco(8, 177, 3.6, 3.2, 0x62805e, Y0 + 0.018); disco(8, 177, 1.1, 1.1, 0xe0c4ae, Y0 + 0.022);
    // Poste del centro y mesas redondas con sus taburetes
    c().cil(0.07, 0.1, 6.4, 8, Y0 + 3.2, 177, 0x2f3236, 8).barra([7.4, Y0 + 6.1, 177], [8.6, Y0 + 6.5, 177], 0.05, 0x2f3236).geo(new THREE.SphereGeometry(0.24, 8, 6), 0x24272a, 8.75, Y0 + 6.5, 177, 0, 0, 0, 1.3, 0.5, 0.9);
    o.capas.noche.caja(0.36, 0.04, 0.24, 8.75, Y0 + 6.38, 177, 0xfff0d0);
    o.faroles.push([8.7, 6.3, 177, 9]); o.col.agregar(7.88, 8.12, 176.88, 177.12, 6, true);
    for (const [x, z] of [[4.6, 171.4], [11.8, 172.6], [3.4, 180.6], [13.6, 180], [8.4, 184]]) {
      const G = 0xb0aa9e;
      mundo(x, z);
      c().cil(0.68, 0.68, 0.11, x, Y0 + 0.76, z, G, 18).cil(0.22, 0.3, 0.72, x, Y0 + 0.36, z, tono(G, 0.92), 12);
      for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.6, u = x + Math.cos(a) * 1.15, v = z + Math.sin(a) * 1.15; c().cil(0.24, 0.24, 0.46, u, Y0 + 0.23, v, tono(G, r.entre(0.88, 1.02)), 12).caja(0.14, 0.18, 0.02, u, Y0 + 0.2, v + 0.235, 0x55514a); }
      o.col.agregar(x - 0.6, x + 0.6, z - 0.6, z + 0.6, 0.85, true);
    }
    // El contenedor negro convertido en kiosco
    mundo(20.6, 171);
    o.capas.zinc.caja(2.5, 2.5, 6, 21.8, Y0 + 1.27, 171, 0x34383d, { uv: 1.2 });
    c().caja(0.05, 0.95, 3.2, 20.53, Y0 + 1.55, 171, 0x14161a).caja(0.55, 0.06, 3.3, 20.3, Y0 + 1.05, 171, 0xa8683c).caja(1, 0.06, 3.3, 20.1, Y0 + 2.2, 171, 0x2a2d31, { rz: 0.35 });
    o.capas.noche.caja(0.03, 0.12, 2.6, 20.5, Y0 + 1.95, 171, 0xffd79a);
    o.cartel('KIOSCO DEL PARQUE', 2.6, 0.32, 20.52, Y0 + 2.28, 171, { fondo: null, tinta: '#f2f0e6' }, -Math.PI / 2);
    o.col.agregar(20.55, 23.05, 168, 174, 2.6);
    // Caseta gris con techo blanco volado
    mundo(-7, 186); o.p('pared', 7, 2.9, 4.6, -8, Y0 + 1.45, 186.6, 0x6f747a); c().caja(8, 0.16, 5.8, -8, Y0 + 3, 186.4, 0xf2f3f1, { rx: 0.07 });
    for (let k = 0; k < 7; k++) c().caja(0.3, 0.16, 0.04, -10.2 + k * 0.42, Y0 + 2.4, 184.28, 0x24272a);
    c().caja(0.95, 2.05, 0.05, -6, Y0 + 1.02, 184.28, 0x9aa0a4);
    o.col.agregar(-11.5, -4.5, 184.3, 188.9, 3);
    // Aparatos de ejercicio azules y amarillos
    for (const [x, z, k] of [[-1, 181, 0x2f7fd0], [-2.6, 184.6, 0xf0c21f], [0.2, 187.6, 0x2f7fd0], [3, 187.8, 0x5fc04a]]) {
      mundo(x, z);
      for (const s of [-1, 1]) c().tubo([x + s * 0.5, Y0, z], [x + s * 0.4, Y0 + 1.5, z], 0.045, 0.045, k, 7).tubo([x + s * 0.4, Y0 + 0.7, z], [x + s * 0.4, Y0 + 0.5, z + 0.8], 0.035, 0.035, 0xf0c21f, 6);
      c().tubo([x - 0.4, Y0 + 1.5, z], [x + 0.4, Y0 + 1.5, z], 0.045, 0.045, k, 7).caja(0.7, 0.07, 0.35, x, Y0 + 0.5, z + 0.75, 0x2a2c30);
      o.col.agregar(x - 0.55, x + 0.55, z - 0.1, z + 0.9, 1.3, true);
    }
    // Campo de grama artificial con borde azul, líneas y arquerías
    const X0 = -56, X1 = -14, Z0 = 167.5, Z1 = 187.6, mx = (X0 + X1) / 2, mz = (Z0 + Z1) / 2;
    for (let i = 0; i < 7; i++) { const a = X0 + (i * (X1 - X0)) / 7, b = a + (X1 - X0) / 7; mundo((a + b) / 2, mz); o.capas.pintura.caja(b - a, 0.012, Z1 - Z0, (a + b) / 2, Y0 + 0.006, mz, i % 2 ? 0x5f9360 : 0x699c69); }
    const linea = (w, d, x, z, k = 0xf4f6f2) => { mundo(x, z); o.capas.pintura.caja(w, 0.004, d, x, Y0 + 0.02, z, k); };
    for (const z of [Z0, Z1]) linea(X1 - X0 + 0.5, 0.5, mx, z, 0x4a7ab8);
    for (const x of [X0, X1]) linea(0.5, Z1 - Z0 + 0.5, x, mz, 0x4a7ab8);
    for (const z of [Z0 + 0.9, Z1 - 0.9]) linea(X1 - X0 - 1.6, 0.1, mx, z);
    for (const x of [X0 + 0.8, mx, X1 - 0.8]) linea(0.1, Z1 - Z0 - 1.8, x, mz);
    for (const s of [-1, 1]) { const gx = s < 0 ? X0 + 0.9 : X1 - 0.9; linea(0.1, 9, gx - s * 4, mz); for (const q of [-1, 1]) linea(4, 0.1, gx - s * 2, mz + q * 4.5); mundo(gx, mz); for (const q of [-1.5, 1.5]) c().tubo([gx, Y0, mz + q], [gx, Y0 + 2, mz + q], 0.05, 0.05, 0xf4f4f0, 7).tubo([gx, Y0 + 2, mz + q], [gx + s * 0.9, Y0, mz + q], 0.03, 0.03, 0xd8dadc, 5); c().tubo([gx, Y0 + 2, mz - 1.5], [gx, Y0 + 2, mz + 1.5], 0.05, 0.05, 0xf4f4f0, 7); o.capas.malla.caja(0.01, 2.1, 3, gx + s * 0.5, Y0 + 1, mz, 0xffffff, { uv: 0.32, rz: s * 0.42 }); }
    mundo(mx, mz); for (let k = 0; k < 28; k++) { const a = (k / 28) * 6.283; o.capas.pintura.caja(0.62, 0.004, 0.1, mx + Math.cos(a) * 2.7, Y0 + 0.02, mz + Math.sin(a) * 2.7, 0xf4f6f2, { ry: -a + Math.PI / 2 }); }
    // Poste amarillo y torres altas de luz
    mundo(-13, 169); c().cil(0.11, 0.14, 9.5, -13, 4.8, 168.6, AMARILLO, 9); o.col.agregar(-13.2, -12.8, 168.4, 168.8, 6, true);
    for (const [x, z] of [[-58.2, 166.4], [-58.2, 188.8], [-12.4, 189], [-35, 189.2]]) {
      mundo(x, z);
      const H = 15, m = z > 180 ? -1 : 1;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) c().barra([x + a * 0.42, 0, z + b * 0.42], [x + a * 0.22, H, z + b * 0.22], 0.08, 0xaab0b4);
      for (let k = 1; k < 9; k++) c().barra([x - 0.4, k * 1.7 - 1, z + 0.3], [x + 0.4, k * 1.7, z + 0.3], 0.04, 0xaab0b4).barra([x + 0.3, k * 1.7 - 1, z - 0.4], [x + 0.3, k * 1.7, z + 0.4], 0.04, 0xaab0b4);
      for (const y of [H, H - 0.8]) for (const u of [-0.8, 0, 0.8]) { c().caja(0.62, 0.5, 0.2, x + u, y, z + m * 0.4, 0x55595c, { rx: m * 0.5 }); o.capas.noche.caja(0.5, 0.38, 0.05, x + u, y - 0.06, z + m * 0.52, 0xfff4d8, { rx: m * 0.5 }); }
      o.faroles.push([x, 9, z + m * 7, 14]); o.col.agregar(x - 0.5, x + 0.5, z - 0.5, z + 0.5, 6, true);
    }
    // La canchita de básquet: losa de concreto y aro
    losa(-10.6, -2.2, 176, 182.6, Y0 + 0.012, 0xd6d0c4);
    linea(8.2, 0.08, -6.4, 176.2); linea(8.2, 0.08, -6.4, 182.4); linea(0.08, 6.2, -10.5, 179.3); linea(3.6, 0.08, -6.4, 179.4); linea(0.08, 3, -8.2, 180.9); linea(0.08, 3, -4.6, 180.9);
    mundo(-6.4, 183);
    c().tubo([-6.4, Y0, 183.2], [-6.4, Y0 + 3.1, 183.2], 0.08, 0.08, 0x2f6fc4, 9).barra([-6.4, Y0 + 3, 183.2], [-6.4, Y0 + 3.2, 182.3], 0.08, 0x2f6fc4).caja(1.8, 1.05, 0.05, -6.4, Y0 + 3.35, 182.25, 0xf4f4f0).caja(0.6, 0.05, 0.01, -6.4, Y0 + 3.35, 182.22, 0xc8242c)
      .geo(new THREE.TorusGeometry(0.23, 0.02, 5, 14), 0xe0602c, -6.4, Y0 + 3.02, 181.95, Math.PI / 2);
    o.col.agregar(-6.5, -6.3, 183.1, 183.3, 3.2, true);
    // El samán en sombrilla y unos arbolitos
    mundo(-3, 172); arbol(o, r, -2.6, 172.6, { alto: 4.6, copa: 6, color: 0x7d9a4c });
    for (let i = 0; i < 40; i++) { const x = r.entre(-11, 23), z = r.entre(165.6, 189.4); if (Math.hypot(x - 9, z - 177.5) < 10.5) continue; mundo(x, z); mata(o, r, x, z, r.entre(0.08, 0.25)); }
    o.en(-10.5, zf - 0.3); o.cartel('PARQUE RECREATIVO SANTA CRUZ', 4.6, 0.5, 0, Y0 + 2.7, 0, { fondo: '#1f5fae', tinta: '#ffffff', borde: '#f0c21f' }, Math.PI);
    for (const s of [-2.2, 2.2]) c().cil(0.05, 0.05, 3, s, Y0 + 1.5, 0.04, 0x2f3236, 7);
  }

  // ───────── La redoma: isla con la estructura morada y los muchachos alrededor ─────────
  function redoma() {
    const { x, z, r: R } = REDOMA;
    mundo(x, z);
    c().cil(R, R + 0.12, 0.26, x, 0.13, z, 0xf4f2ec, 28).cil(R - 0.35, R - 0.35, 0.05, x, 0.27, z, 0x7a6a48, 24).cil(1.5, 1.6, 0.55, x, 0.5, z, 0xf4f2ec, 20).cil(0.09, 0.12, 6, x, 3.4, z, 0x4a4f4a, 8);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, q = (t) => [x + Math.cos(a) * 1.6 * (1 - t), 0.8 + t * 5.3, z + Math.sin(a) * 1.6 * (1 - t)]; c().barra(q(0), q(1), 0.09, i % 2 ? 0x6e3a94 : 0x9560b8); for (const t of [0.1, 0.32, 0.54, 0.76]) c().geo(new THREE.IcosahedronGeometry(0.11, 0), r.de([0xd9a92e, 0xc23b5a, 0xe9e4f2]), ...q(t)); }
    c().geo(new THREE.OctahedronGeometry(0.36, 0), 0xf0c21f, x, 6.6, z);
    for (let i = 0; i < 26; i++) { const a = i * 2.4, d = r.entre(1.9, R - 0.6); (i % 3 ? mata(o, r, x + Math.cos(a) * d, z + Math.sin(a) * d, r.entre(0.25, 0.5), 0.27) : arbusto(o, r, x + Math.cos(a) * d, z + Math.sin(a) * d, 0.5, r.de([0x6f9440, 0xc2453f, 0x8fa03c]))); }
    for (const [w, d] of [[R * 0.72, R * 0.72], [R, R * 0.38], [R * 0.38, R]]) o.col.agregar(x - w, x + w, z - d, z + d, 1, true);
    o.col.agregar(x - 0.4, x + 0.4, z - 0.4, z + 0.4, 5, true);
    for (let k = 0; k < 40; k++) { const a = (k / 40) * 6.283; if (k % 4 === 3) continue; raya(0.12, 0.12, x + Math.cos(a) * 5.1, z + Math.sin(a) * 5.1, 0xe9e5da, 0.014); }
    // Marcas blancas del asfalto, como en el video de la isla
    for (const [w, d, a, b] of [[2.6, 1.1, 73.6, 143.4], [2.6, 1.1, 73.6, 167.6], [0.14, 9, 99.6, 155.5], [12, 0.14, 86.5, 141.4]]) raya(w, d, a, b, 0xf1efe7);
    for (const [a, b] of [[79, 139.3], [94, 139.3], [79, 171.8], [95, 171.8], [102.2, 149], [102.2, 162]]) { mundo(a, b); palmera(o, r, a, b); o.col.agregar(a - 0.2, a + 0.2, b - 0.2, b + 0.2, 4, true); }
    mundo(102.3, 155); c().caja(0.5, 0.45, 2.4, 102.2, Y0 + 0.22, 155.5, 0xe9e2d0); o.col.agregar(101.95, 102.45, 154.3, 156.7, 0.5, true);
  }

  // ───────── Patios de tierra frente a las casas de arcos ─────────
  function patiosFondo() {
    losa(-19.8, 29.8, 224.4, 226, Y0 + 0.006);
    for (const [x, op] of [[24.5, { alto: 2.8, copa: 2.8, tipo: 'nim' }], [13.5, { alto: 3.4, copa: 3.3, cargada: true }], [3, { alto: 3, copa: 2.8 }], [-9.5, { alto: 4.2, copa: 4.2 }]]) { mundo(x, 220); arbol(o, r, x, 220.4, op); }
    monton(20, 221.6, 1.5, 0xd0a052); monton(-15.4, 220.6, 1.4, 0x9a958c);
    for (let i = 0; i < 70; i++) { const x = r.entre(-19, 29), z = r.entre(217, 224); mundo(x, z); if (r.si(0.4)) mata(o, r, x, z, r.entre(0.1, 0.35)); else c().geo(new THREE.DodecahedronGeometry(r.entre(0.03, 0.08), 0), 0xc9b48f, x, Y0 + 0.02, z); }
    // Cerquita de palos alrededor de la mata, y los arbustos amarillos
    mundo(13.5, 220);
    for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283, x = 13.5 + Math.cos(a) * 1.9, z = 220.4 + Math.sin(a) * 1.5; c().caja(0.05, r.entre(0.45, 0.62), 0.04, x, Y0 + 0.28, z, 0x6a5138); }
    for (const [x, z, k, t] of [[-5, 221, 0xc4b63a, 0.95], [-6.2, 220.2, 0xb0a832, 0.8], [26.5, 221.4, 0x8fae3a, 0.8], [8, 218.6, 0x6f9440, 0.7]]) { mundo(x, z); arbusto(o, r, x, z, t, k); arbusto(o, r, x + 0.2, z, t * 0.8, tono(k, 1.12)); }
    for (const [x, z, g, k] of [[-1.5, 219.4, 0.6, 0xf2f1ec], [-0.4, 219.8, -1.6, 0xf2f1ec], [-1, 220.8, 3, 0x2f6da8]]) { mundo(x, z); silla(c(), x, Y0, z, g, k); }
  }

  // ───────── Orillas: agaves, setos en flor, árboles grandes y postes ─────────
  function veredas() {
    const agave = (x, z) => { mundo(x, z); for (let k = 0; k < 13; k++) { const a = k * 2.4, u = 0.2 + (k % 4) * 0.13; c().barra([x, Y0, z], [x + Math.cos(a) * u, Y0 + 0.62 - u * 0.6, z + Math.sin(a) * u], 0.045, tono(0x8aa27a, r.entre(0.85, 1.15))); } };
    for (const [x, z] of [[68.4, 100], [68.4, 112], [68.4, 122], [68.2, 178], [68.2, 186], [-62.2, 118], [-78, 122], [-78, 150], [-78, 201]]) agave(x, z);
    for (const [x, z] of [[68.2, 105], [68.2, 117], [68.2, 182], [-78, 142], [-78, 196]]) { mundo(x, z); dracaena(o, r, x, z, 0xa8b83c); }
    // Seto de flores anaranjadas con borde de tejitas rojas, y los árboles que dan sombra a la calle del cerro
    for (const [x, z, w] of [[-34, 215.4, 6], [40, 215.4, 5], [-9, 215.4, 5]]) {
      mundo(x, z);
      c().caja(w + 0.4, 0.18, 0.12, x, Y0 + 0.09, z - 0.55, 0xb5543a).caja(w + 0.4, 0.18, 0.12, x, Y0 + 0.09, z + 0.55, 0xb5543a);
      for (let k = 0; k < w * 2; k++) { arbusto(o, r, x - w / 2 + k * 0.5, z, 0.55, 0x5f7f34); for (let q = 0; q < 4; q++) c().geo(new THREE.IcosahedronGeometry(0.05, 0), 0xe8792c, x - w / 2 + k * 0.5 + r.entre(-0.25, 0.25), Y0 + r.entre(0.5, 0.8), z + r.entre(-0.35, 0.35)); }
      o.col.agregar(x - w / 2, x + w / 2, z - 0.55, z + 0.55, 0.7, true);
    }
    for (const [x, z, a, k] of [[-26, 215.7, 3.6, 3.6], [-8, 204.5, 3.4, 3.2], [22, 215.8, 3.6, 3.5], [68.3, 205, 3.6, 3.4], [-78.4, 176, 3.8, 3.4], [-62.9, 194, 3.2, 3]]) { mundo(x, z); arbol(o, r, x, z, { alto: a, copa: k, cargada: r.si(0.5) }); }
    // Fuera de las cuadras: monte hasta el cerro
    for (let i = 0; i < 46; i++) {
      const oeste = i < 26, x = oeste ? r.entre(-140, -99) : r.entre(118, 125), z = oeste ? r.entre(98, 234) : r.entre(96, 234);
      mundo(x, z);
      if (r.si(0.6)) arbol(o, r, x, z, { alto: r.entre(3, 5), copa: r.entre(2.6, 3.8), tipo: r.si(0.3) ? 'nim' : 'mango' }); else for (let q = 0; q < 3; q++) arbusto(o, r, x + r.entre(-1.5, 1.5), z + r.entre(-1.5, 1.5), r.entre(0.8, 1.6), 0x6f8440);
    }
    for (const [x, z] of [[-46, 122], [92, 118], [94, 192], [-90, 140], [-88, 190]]) { mundo(x, z); arbol(o, r, x, z, { alto: 5, copa: 3.6 }); if (r.si(0.5)) { mundo(x + 3, z); cambur(o, r, x + 3, z); } }

    const pts = (f, a, b, paso, enX) => Array.from({ length: Math.floor((b - a) / paso) + 1 }, (_, i) => (enX ? [a + i * paso, f] : [f, a + i * paso]));
    postes([
      [pts(-63, 96.6, 204, 26.2, false), [-1, 0], [-63, 74]],
      [pts(162, -56, 54, 27.5, true), [0, -1]],
      [pts(57.1, 84, 200, 28.5, false), [1, 0]],
      [pts(215, -50, 56, 26.5, true), [0, -1]],
      [pts(108.35, -52, 50, 25.5, true), [0, -1]],
      [[[69, 139.7], [100, 139.7]], [0, 1]],
    ]);
    // Bases pintadas: turquesa o blanca con franja amarilla, como en la calle principal
    for (const [x, z, k] of [[-28.5, 162, 0x49b8b4], [-1, 162, 0x7fb4d0], [26.5, 162, 0x7fb4d0], [-56, 162, 0xf1efe8], [57.1, 141, 0xf1efe8], [57.1, 112.5, 0xf1efe8], [-63, 149, 0x49b8b4], [-63, 122.8, 0xf1efe8], [-1, 108.35, 0xf1efe8]]) {
      mundo(x, z);
      c().cil(0.2, 0.36, 0.85, x, Y0 + 0.42, z, k, 8);
      if (k !== 0xf1efe8) c().cil(0.18, 0.185, 1.9, x, Y0 + 1.8, z, AMARILLO, 9);
    }
    for (const [x0, z, w, k] of [[-60.38, 134, 5, 0x9a948a], [-79.38, 163, 7, 0xb09a86]]) { o.en(x0, z, x0 > -70 ? -Math.PI / 2 : Math.PI / 2); for (let i = 0; i < 4; i++) mancha(o, r, r.entre(-w / 2, w / 2), Y0 + r.entre(0.4, 1.6), 0.2, 0.3, k); }
  }

}
