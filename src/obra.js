import * as THREE from 'three';
import { Malla, MAT, letrero, tono, crearAzar } from './utils.js';
import { aplicarTextura, crearTexturas } from './textures.js';

export const Y0 = 0.15; // altura de aceras y jardines sobre la calle
const FINO = 28; // m: cuadros de los adornos
const TROZO = 70; // m: el barrio se parte en trozos para no dibujar lo que no se ve

/** Metros que cubre una repetición de cada textura. */
export const MEDIDA = {
  pared: 4, friso: 2, bloque: 1.6, ladrillo: 1.6, piedra: 2.4, acera: 4, asfalto: 8, tierra: 8, pasto: 6, zinc: 1.2, santamaria: 0.8, teja: 1.2, calado: 0.36, celosia: 0.36, malla: 0.32, cerro: 60, color: 2,
};
const SIN_SOMBRA = new Set(['asfalto', 'tierra', 'pasto', 'acera', 'pintura', 'luz', 'noche', 'malla', 'cerro']);
/** Viento: lo mueve la tarjeta gráfica con un solo reloj, así que no cuesta procesador. */
const VIENTO = { t: { value: 0 }, fuerza: { value: 0.6 } };
/** peso: cuánto se mueve cada punto, en GLSL. Cerca del mar (norte, -Z) sopla más. */
function mecer(s, peso, vaiven) {
  s.uniforms.viento = VIENTO.t;
  s.uniforms.fuerza = VIENTO.fuerza;
  s.vertexShader = `uniform float viento, fuerza;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
    { float r = fuerza * (1.0 + 0.9 * smoothstep(-60.0, -130.0, position.z)) * ${peso};
      float f = viento * 1.5 + position.x * 0.35 + position.z * 0.45, g = 0.6 + 0.4 * sin(viento * 0.37 + position.x * 0.05);
      transformed.x += (sin(f) + 0.45 * sin(f * 2.3 + 1.0)) * g * r * ${vaiven};
      transformed.y += sin(f * 1.7) * g * r * ${vaiven} * 0.35;
      transformed.z += cos(f * 0.9) * g * r * ${vaiven} * 0.6; }`);
}
const FOLLAJE = new Set(['hojas', 'hojitas', 'monte']);

function crearMateriales() {
  const t = crearTexturas();
  const lam = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
  const muro = ({ map, bump }, k) => lam({ map, bumpMap: bump, bumpScale: k });
  const calada = (map) => lam({ map, alphaTest: 0.45, side: THREE.DoubleSide });
  // Las hojas se iluminan parejo, como una copa, y no cada tarjeta por su lado
  const hoja = (map, peso = '1.0', vaiven = '0.045') => {
    const m = lam({ map, alphaTest: 0.4, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
      mecer(s, peso, vaiven);
    };
    m.customProgramCacheKey = () => `hoja${peso}${vaiven}`; // sin esto, three reusaría el mismo programa para todas
    return m;
  };
  const m = {
    pared: lam({ map: t.pared }), friso: muro(t.friso, 2.2), bloque: muro(t.bloque, 1.4), ladrillo: Object.assign(muro(t.ladrillo, 1.4), { color: new THREE.Color(0xd2c8c0) }), piedra: muro(t.piedra, 3),
    asfalto: lam({ map: t.asfalto }), tierra: lam({ map: t.tierra }), pasto: lam({ map: t.pasto }), acera: lam({ map: t.acera }), cerro: lam({ map: t.cerro }),
    pintura: lam({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    zinc: lam({ map: t.zinc, side: THREE.DoubleSide }), santamaria: lam({ map: t.santamaria }), teja: lam({ map: t.teja, side: THREE.DoubleSide }),
    calado: calada(t.calado), celosia: calada(t.celosia), hojas: hoja(t.hojas), hojitas: hoja(t.hojitas), monte: hoja(t.monte, 'uv.y', '0.09'),
    malla: lam({ map: t.malla, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
    color: MAT.color, luz: MAT.luz,
    tela: Object.assign(lam({ side: THREE.DoubleSide }), { onBeforeCompile: (s) => mecer(s, 'uv.x * uv.x', '0.16') }), // pencas de palma, ropa y banderines: la u dice qué tan suelto está
    noche: new THREE.MeshBasicMaterial({ vertexColors: true }), // bombillos y ventanas: ciclo.js los prende de noche
  };
  // Fotos reales, si existen en public/texturas/
  aplicarTextura(m.pared, 'pared.jpg', { tenir: true });
  aplicarTextura(m.friso, 'pared.jpg', { tenir: true });
  aplicarTextura(m.asfalto, 'asfalto.jpg');
  aplicarTextura(m.acera, 'acera.jpg');
  return m;
}

/**
 * Saca de una capa los triángulos diminutos (barrotes, balaustres, adornos): son más de la mitad de la geometría
 * del barrio y de lejos no se ven, así que van en mallas aparte, por cuadros de 28 m, que recorte.js deja de dibujar.
 */
function separarFino(capa, finos) {
  const p = capa.pos, c = capa.col, u = capa.uv, queda = { pos: [], col: [], uv: [] };
  for (let i = 0, j = 0; i < p.length; i += 9, j += 6) {
    const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
    const area = Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2;
    let d = queda;
    if (area < 0.035) {
      const k = `${Math.floor(p[i] / FINO)},${Math.floor(p[i + 2] / FINO)}`;
      d = finos.get(k);
      if (!d) finos.set(k, d = new Malla());
    }
    for (let k = 0; k < 9; k++) { d.pos.push(p[i + k]); d.col.push(c[i + k]); }
    for (let k = 0; k < 6; k++) d.uv.push(u[j + k]);
  }
  Object.assign(capa, queda);
}

/** Acumula todo lo que se construye y lo entrega como pocas mallas grandes. */
export class Obra {
  constructor(escena, colisiones) {
    this.escena = escena;
    this.col = colisiones;
    this.mats = crearMateriales();
    this.brisa = VIENTO;
    this.ctx = { base: new THREE.Matrix4() };
    this.trozos = new Map();
    this.cables = [];
    this.faroles = []; // [x, y, z, radio] de cada luz de la calle
    this.puertas = []; // puertas de planta baja: { x, z, giro }
    this.mangos = []; // matas cargadas: { x, z, alto, copa }
    this.azar = crearAzar(77); // aparte, para que los adornos no cambien el reparto de casas
    this.en(0, 0);
  }

  /** Origen y giro locales de lo que se construya después. */
  en(x, z, giro = 0) {
    this.ctx.base.makeRotationY(giro).setPosition(x, 0, z);
    const k = `${Math.floor(x / TROZO)},${Math.floor(z / TROZO)}`;
    if (!this.trozos.has(k)) this.trozos.set(k, Object.fromEntries(Object.keys(this.mats).map((m) => [m, new Malla(this.ctx)])));
    this.capas = this.trozos.get(k);
    return this;
  }

  /** Ejecuta `f` sin que lo construido quede en el mundo (pero gastando el mismo azar): así se quita algo sin mover lo demás. */
  aparte(f) {
    const k = ['trozos', 'capas', 'puertas', 'faroles', 'mangos', 'cables', 'escena', 'col'], antes = k.map((n) => this[n]), base = this.ctx.base.clone();
    Object.assign(this, { trozos: new Map(), puertas: [], faroles: [], mangos: [], cables: [], escena: { add() {} }, col: { agregar() {} } });
    this.en(base.elements[12], base.elements[14]);
    this.ctx.base.copy(base);
    f();
    k.forEach((n, i) => { this[n] = antes[i]; });
    this.ctx.base.copy(base);
  }

  /** Ejecuta `f` con el origen corrido (dx, dz) y girado respecto al actual. */
  dentro(dx, dz, giro, f) {
    const b = this.ctx.base.clone();
    this.ctx.base.multiply(new THREE.Matrix4().makeRotationY(giro).setPosition(dx, 0, dz));
    f();
    this.ctx.base.copy(b);
  }

  /** Caja texturada, alineada con las demás piezas de la misma casa. */
  p(mat, w, h, d, x, y, z, color = 0xffffff) {
    this.capas[mat].caja(w, h, d, x, y, z, color, { uv: MEDIDA[mat] ?? 2, loc: true });
    return this;
  }

  choque(x0, x1, z0, z1, alto, fino) {
    const a = new THREE.Vector3(x0, 0, z0).applyMatrix4(this.ctx.base), b = new THREE.Vector3(x1, 0, z1).applyMatrix4(this.ctx.base);
    this.col.agregar(Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z), alto, fino);
  }

  cartel(texto, w, h, x, y, z, op = {}, ry = 0) {
    const m = letrero(texto, w, h, op);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.updateMatrix();
    m.matrix.premultiply(this.ctx.base);
    m.matrix.decompose(m.position, m.quaternion, m.scale);
    m.matrixAutoUpdate = false; // no se mueve nunca
    this.escena.add(m);
  }

  terminar() {
    let vertices = 0;
    const finos = new Map();
    for (const capas of this.trozos.values()) separarFino(capas.color, finos);
    for (const [t, fino] of finos) this.trozos.set(`f${t}`, { fino });
    for (const [t, capas] of this.trozos) {
      for (const [k, capa] of Object.entries(capas)) {
        if (capa.vacia()) continue;
        const m = capa.malla(this.mats[k === 'fino' ? 'color' : k], !SIN_SOMBRA.has(k));
        vertices += capa.pos.length / 3;
        if (FOLLAJE.has(k)) { const n = m.geometry.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); }
        m.name = `barrio-${k}-${t}`;
        m.matrixAutoUpdate = false;
        this.escena.add(m);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.cables, 3));
    this.escena.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x231d1c })));
    this.trozos.clear();
    return vertices;
  }
}

// ───────────────────────── Muros con huecos ─────────────────────────
// Un hueco: { x, w, b, t, forma: 'arco' | 'ochavo', fl, tipo, color }. b y t son alturas sobre el piso.

const LUZ_VENTANA = 0xffca7a;
const flecha = (h) => (h.forma === 'arco' ? h.fl ?? Math.min(h.w / 2, 0.75) : h.forma === 'ochavo' ? h.fl ?? 0.35 : 0);
/** Altura del hueco en la abscisa x (los arcos bajan hacia los lados). */
function techoHueco(h, x) {
  const f = flecha(h), u = Math.abs(x - h.x) / (h.w / 2);
  if (!f) return h.t;
  if (h.forma === 'arco') return h.t - f + f * Math.sqrt(Math.max(0, 1 - u * u));
  return h.t - Math.max(0, f - (1 - u) * (h.w / 2));
}

/** Franja de muro entre x0..x1 y alturas a..b (sobre `y`), dejando los huecos abiertos. */
export function franja(o, mat, color, x0, x1, y, a, b, z, g, huecos) {
  const trozo = (u0, u1, v0, v1) => { if (u1 - u0 > 0.01 && v1 - v0 > 0.01) o.p(mat, u1 - u0, v1 - v0, g, (u0 + u1) / 2, y + (v0 + v1) / 2, z - g / 2, color); };
  let x = x0;
  for (const h of [...huecos].sort((p, q) => p.x - q.x)) {
    const i = h.x - h.w / 2, d = h.x + h.w / 2;
    trozo(x, i, a, b);
    trozo(i, d, a, Math.min(b, h.b));
    trozo(i, d, Math.max(a, h.t), b);
    if (h.forma && h.t <= b + 0.01 && h.t > a) { // las esquinas que cierran el arco
      const n = h.forma === 'arco' ? 10 : 6, e = MEDIDA[mat] ?? 2, c = o.capas[mat];
      for (let k = 0; k < n; k++) {
        const u = i + (h.w * k) / n, v = i + (h.w * (k + 1)) / n, yu = y + Math.max(a, techoHueco(h, u)), yv = y + Math.max(a, techoHueco(h, v)), yt = y + h.t;
        c.quadUV([u, yu, z], [v, yv, z], [v, yt, z], [u, yt, z], [[u / e, yu / e], [v / e, yv / e], [v / e, yt / e], [u / e, yt / e]], color);
        c.quadUV([u, yu, z - g], [v, yv, z - g], [v, yv, z], [u, yu, z], [[u / e, 0], [v / e, 0], [v / e, g / e], [u / e, g / e]], tono(color, 0.85));
      }
    }
    x = d;
  }
  trozo(x, x1, a, b);
}

/** Barra vertical de tres caras (la de atrás no se ve). */
function palo(o, x, y0, y1, z, g, color) {
  const c = o.capas.color, k = g / 2;
  c.quad([x - k, y0, z], [x + k, y0, z], [x + k, y1, z], [x - k, y1, z], color);
  c.quad([x + k, y0, z], [x + k, y0, z - g], [x + k, y1, z - g], [x + k, y1, z], color);
  c.quad([x - k, y0, z - g], [x - k, y0, z], [x - k, y1, z], [x - k, y1, z - g], color);
}

const torno = (p, n) => new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(a, b)), n);
const BALAUSTRE = torno([[0.05, 0], [0.05, 0.08], [0.035, 0.14], [0.075, 0.3], [0.03, 0.54], [0.05, 0.62], [0.05, 0.7]], 6);
export const COLUMNA = torno([[0.2, 0], [0.2, 0.08], [0.14, 0.14], [0.19, 0.32], [0.13, 0.72], [0.15, 0.86], [0.21, 0.92], [0.21, 1]], 10);

/** Lo que va dentro de cada hueco. (o, h, y, z, color, r) */
export const RELLENOS = {
  nada() {},
  barras(o, h, y, z, color = 0xf1eee6) {
    const n = Math.max(2, Math.round(h.w / 0.16));
    for (let i = 0; i <= n; i++) { const x = h.x - h.w / 2 + 0.02 + (i * (h.w - 0.04)) / n; palo(o, x, y + h.b, y + techoHueco(h, x), z, 0.026, color); }
    for (const k of [0.03, 0.5, 0.97]) o.capas.color.caja(h.w, 0.035, 0.03, h.x, y + h.b + (h.t - flecha(h) - h.b) * k, z - 0.01, color);
  },
  /** Reja blanca de rombos. */
  rombos(o, h, y, z, color = 0xf6f4ee) {
    const c = o.capas.color, p = 0.3, H = h.t - h.b, x0 = h.x - h.w / 2;
    for (const s of [1, -1]) {
      for (let k = -H; k < h.w; k += p) {
        const u0 = Math.max(0, k), u1 = Math.min(h.w, k + H), v = (u) => (s > 0 ? u - k : H - (u - k));
        if (u1 - u0 > 0.05) c.barra([x0 + u0, y + h.b + v(u0), z - (s > 0 ? 0 : 0.02)], [x0 + u1, y + h.b + v(u1), z - (s > 0 ? 0 : 0.02)], 0.028, color);
      }
    }
    for (const q of [h.b + 0.02, h.t - 0.02]) c.caja(h.w, 0.045, 0.045, h.x, y + q, z, color);
    for (const q of [-1, 1]) c.caja(0.045, H, 0.045, h.x + q * (h.w / 2 - 0.02), y + (h.b + h.t) / 2, z, color);
  },
  balaustres(o, h, y, z, color = 0xf1eee8) {
    const n = Math.max(2, Math.round(h.w / 0.3)), H = h.t - h.b;
    for (let i = 0; i < n; i++) o.capas.color.geo(COLUMNA, color, h.x - h.w / 2 + ((i + 0.5) * h.w) / n, y + h.b, z - 0.08, 0, 0, 0, 0.42, H, 0.42);
  },
  /** Reja panzona de curvas, como la de la avenida. */
  panzona(o, h, y, z, color = 0xeeeeea) {
    const H = h.t - h.b, n = Math.round(h.w / 0.13), P = [[1, 0], [0.62, 0.04], [0.52, 0.3], [0.36, 0.5], [0.18, 0.46], [0.06, 0.22], [0, 0.02]];
    for (let i = 0; i <= n; i++) {
      const x = h.x - h.w / 2 + (i * h.w) / n;
      for (let k = 0; k < P.length - 1; k++) o.capas.color.barra([x, y + h.b + P[k][0] * H, z + P[k][1]], [x, y + h.b + P[k + 1][0] * H, z + P[k + 1][1]], 0.028, color);
    }
    for (const [f, d] of [[1, 0], [0.62, 0.04], [0.36, 0.5], [0, 0.02]]) o.capas.color.caja(h.w, 0.04, 0.04, h.x, y + h.b + f * H, z + d, color);
  },
  /** Ranura alta con dos postes torneados verde limón. */
  ranura(o, h, y, z, color = 0x9ccb2f) {
    const H = h.t - h.b;
    for (const s of [-1, 1]) for (let k = 0; k < 9; k++) o.capas.color.geo(new THREE.IcosahedronGeometry(0.07, 0), color, h.x + s * (h.w / 2 - 0.05), y + h.b + ((k + 0.5) * H) / 9, z - 0.06, k, k, 0, 1, H / 9 / 0.12, 1);
  },
  ventana(o, h, y, z, color = 0x1d2022) { // macuto o vidrio oscuro con marco
    const c = o.capas.color, H = h.t - h.b, m = y + (h.b + h.t) / 2;
    const prende = o.azar.si(0.5);
    (prende ? o.capas.noche : c).caja(h.w, H, 0.04, h.x, m, z - 0.12, prende ? LUZ_VENTANA : 0x23282b);
    for (const s of [-1, 1]) c.caja(0.07, H, 0.08, h.x + s * (h.w / 2 - 0.035), m, z - 0.08, color).caja(h.w, 0.07, 0.08, h.x, m + s * (H / 2 - 0.035), z - 0.08, color);
    for (let k = 1; k < 6; k++) c.caja(h.w - 0.1, 0.025, 0.05, h.x, y + h.b + (H * k) / 6, z - 0.09, tono(color, 1.5));
    c.caja(0.05, H, 0.07, h.x, m, z - 0.08, color);
  },
  puerta(o, h, y, z, color = 0xe6e3da) {
    const c = o.capas.color, H = h.t - h.b;
    c.caja(h.w, H, 0.06, h.x, y + (h.b + h.t) / 2, z - 0.12, color);
    for (const [a, b] of [[0.3, 0.42], [0.74, 0.36]]) c.caja(h.w * 0.68, H * b, 0.03, h.x, y + h.b + H * a, z - 0.08, tono(color, 0.9));
    c.caja(0.05, 0.14, 0.05, h.x + h.w * 0.38, y + h.b + H * 0.48, z - 0.06, 0xb79a4a);
  },
  puertaReja(o, h, y, z, color = 0xf1eee6) {
    const c = o.capas.color, f = flecha(h);
    RELLENOS.barras(o, { ...h, w: h.w - 0.06 }, y, z, color);
    c.caja(h.w - 0.08, 0.75, 0.03, h.x, y + h.b + 0.42, z - 0.03, tono(color, 0.92));
    for (const s of [-1, 1]) c.caja(0.06, h.t - f - h.b, 0.06, h.x + s * (h.w / 2 - 0.03), y + (h.b + h.t - f) / 2, z, color);
  },
  /** Puerta de cuadros blanca (la casa de ranuras). */
  cuadros(o, h, y, z, color = 0xf4f3ee) {
    const c = o.capas.color, H = h.t - h.b;
    for (let i = 0; i <= 4; i++) c.caja(0.06, H, 0.05, h.x - h.w / 2 + 0.03 + (i * (h.w - 0.06)) / 4, y + h.b + H / 2, z - 0.05, color);
    for (let i = 0; i <= 7; i++) c.caja(h.w, 0.06, 0.05, h.x, y + h.b + 0.03 + (i * (H - 0.06)) / 7, z - 0.05, color);
    c.caja(h.w, H * 0.3, 0.03, h.x, y + h.b + H * 0.15, z - 0.07, color);
  },
  santamaria(o, h, y, z, color = 0x8fa3b4) {
    const H = h.t - h.b;
    o.p('santamaria', h.w, H, 0.06, h.x, y + h.b + H / 2, z - 0.1, color);
    o.capas.color.caja(h.w, 0.09, 0.09, h.x, y + h.b + 0.05, z - 0.08, tono(color, 0.7));
  },
  /** Portón de láminas verticales con marco y claraboyas arriba. */
  porton(o, h, y, z, color = 0x8a4442) {
    const c = o.capas.color, H = h.t - h.b, n = Math.round(h.w / 0.24);
    c.caja(h.w, H, 0.05, h.x, y + h.b + H / 2, z - 0.12, tono(color, 0.78));
    for (let i = 0; i < n; i++) c.caja(0.13, H - 0.75, 0.07, h.x - h.w / 2 + ((i + 0.5) * h.w) / n, y + h.b + (H - 0.55) / 2, z - 0.09, color);
    for (const q of [0.08, H - 0.5, H - 0.05]) c.caja(h.w, 0.1, 0.12, h.x, y + h.b + q, z - 0.07, tono(color, 0.92));
    for (const q of [-0.5, 0, 0.5]) c.caja(0.1, H, 0.12, h.x + q * (h.w - 0.1), y + h.b + H / 2, z - 0.07, tono(color, 0.92));
    for (let i = 0; i < 5; i++) c.caja(h.w / 5 - 0.16, 0.26, 0.02, h.x - h.w / 2 + ((i + 0.5) * h.w) / 5, y + h.t - 0.27, z - 0.08, 0x8f8d88);
  },
  /** Portón negro de listones horizontales con claros. */
  listones(o, h, y, z, color = 0x24282a) {
    const c = o.capas.color, H = h.t - h.b;
    c.caja(h.w, H, 0.05, h.x, y + h.b + H / 2, z - 0.1, color);
    for (let k = 0; k < 5; k++) for (const s of [-0.25, 0.25]) c.caja(h.w * 0.44, 0.1, 0.02, h.x + s * h.w, y + h.b + H * (0.14 + k * 0.185), z - 0.065, 0x868e8f);
  },
  /** Huecos redondos en fila (la casa de la calle del auto lavado). */
  redondos(o, h, y, z) {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) o.capas.color.cil(0.115, 0.115, 0.02, h.x + (i - 1.5) * 0.36, y + h.b + 0.15 + j * 0.31, z + 0.005, 0x45423d, 12, Math.PI / 2);
  },
  calado(o, h, y, z, color = 0xe9e4d8) { o.p('calado', h.w, h.t - h.b, 0.09, h.x, y + (h.b + h.t) / 2, z - 0.06, color); },
  celosia(o, h, y, z, color = 0xe9e4d8) { o.p('celosia', h.w, h.t - h.b, 0.09, h.x, y + (h.b + h.t) / 2, z - 0.06, color); },
};

// ───────────────────────── Remates y azotea ─────────────────────────
export function balaustrada(o, x, y, z, w, color) {
  const c = o.capas.color, n = Math.max(2, Math.round(w / 0.26));
  c.caja(w, 0.1, 0.2, x, y + 0.05, z, color).caja(w, 0.11, 0.24, x, y + 0.85, z, color);
  for (let i = 1; i < n; i++) c.geo(BALAUSTRE, color, x - w / 2 + (i * w) / n, y + 0.1, z);
}

function alero(o, x, y, z, w, sale = 0.75, color = 0xffffff) {
  const c = o.capas.teja, e = MEDIDA.teja, a = [x - w / 2, y - sale * 0.42, z + sale], b = [x + w / 2, a[1], a[2]], d = [x - w / 2, y, z], f = [x + w / 2, y, z];
  c.quadUV(a, b, f, d, [[0, 0], [w / e, 0], [w / e, sale / e], [0, sale / e]], color);
  for (let u = 0.1; u < w; u += 0.2) o.capas.color.cil(0.09, 0.09, 0.14, a[0] + u, a[1] + 0.03, a[2] + 0.02, tono(0xb5613f, 0.8 + ((u * 7.3) % 1) * 0.35), 6, Math.PI / 2 + 0.4);
}

export function tanque(o, r, x, y, z) {
  const c = r.de([0x2f6da8, 0x2b2b2b, 0xe4e4e0, 0xe4e4e0]);
  o.p('bloque', 1.3, 0.5, 1.3, x, y + 0.25, z);
  o.capas.color.cil(0.58, 0.62, 1.1, x, y + 1.05, z, c, 14).cil(0.2, 0.58, 0.24, x, y + 1.72, z, tono(c, 0.9), 14);
}

/** Columna de concreto con las cabillas al aire, esperando el piso que falta. */
export function cabillas(o, x, y, z, alto = 0.6) {
  o.p('bloque', 0.28, alto, 0.28, x, y + alto / 2, z, 0xd8d2c8);
  for (const [a, b] of [[-0.09, -0.09], [0.09, -0.09], [0.09, 0.09], [-0.09, 0.09]]) o.capas.color.caja(0.02, 0.75, 0.02, x + a, y + alto + 0.37, z + b, 0x7b4a33);
}

export function antena(o, x, y, z) {
  const c = o.capas.color;
  c.caja(0.04, 0.9, 0.04, x, y + 0.45, z, 0x55504d).cil(0.42, 0.1, 0.12, x, y + 1, z + 0.1, 0xd6d2c8, 14, 1.05);
}

/** Volumen y uso: cornisas, molduras, umbrales, aires, medidores y matas en cada fachada. */
function adornos(o, p, piso, y, z, w, H, porche) {
  const c = o.capas.color, r = o.azar, claro = 0xe2ddd2;
  c.caja(w, 0.07, 0.12, 0, y + H - 0.05, z + 0.06, tono(claro, 0.94)).caja(w + 0.04, 0.05, 0.2, 0, y + H + 0.01, z + 0.09, claro);
  for (const h of p.huecos ?? []) {
    if (h.tipo === 'redondos' || h.tipo === 'panzona') continue;
    if (h.b > 0.3 && !h.forma && h.tipo !== 'ranura') { // moldura y alféizar
      for (const s of [-1, 1]) c.caja(0.07, h.t - h.b + 0.14, 0.07, h.x + s * (h.w / 2 + 0.035), y + (h.b + h.t) / 2, z + 0.03, claro);
      c.caja(h.w + 0.24, 0.08, 0.1, h.x, y + h.t + 0.04, z + 0.045, claro).caja(h.w + 0.3, 0.07, 0.17, h.x, y + h.b - 0.035, z + 0.08, claro);
    } else if (h.b < 0.1 && piso === 0 && h.tipo !== 'nada') {
      c.caja(h.w + 0.3, 0.07, 0.34, h.x, y + 0.035, z + 0.17, 0xb4aa9a);
      if (['puerta', 'puertaReja', 'cuadros'].includes(h.tipo)) {
        const q = new THREE.Vector3(h.x, 0, z + 0.75).applyMatrix4(o.ctx.base);
        o.puertas.push({ x: q.x, z: q.z, giro: Math.atan2(o.ctx.base.elements[8], o.ctx.base.elements[10]) });
        if (r.si(0.5)) { // matero al lado de la puerta
          const mx = h.x + (h.w / 2 + 0.35) * (r.si(0.5) ? 1 : -1);
          c.cil(0.17, 0.12, 0.28, mx, y + 0.14, z + 0.24, r.de([0xb5613f, 0xf2f1ec, 0x3f6f8a]), 12);
          for (let k = 0; k < 5; k++) tarjeta(o.capas.hojas, r, mx, y + 0.48, z + 0.24, 0.24, tono(0x7f9a4e, r.entre(0.8, 1.1)));
        }
      }
    }
  }
  if (piso === 0 && r.si(0.45)) c.caja(0.3, 0.42, 0.13, -w / 2 + 0.45, y + 1.55, z + 0.08, 0xc4c7c6).cil(0.09, 0.09, 0.05, -w / 2 + 0.45, y + 1.62, z + 0.16, 0x5f6a70, 12, Math.PI / 2).caja(0.03, H - 1.8, 0.03, -w / 2 + 0.45, y + 1.76 + (H - 1.8) / 2, z + 0.05, 0x8d8f8e);
  if (r.si(piso ? 0.6 : 0.25)) { // aire acondicionado
    const x = r.de([-1, 1]) * (w / 2 - 0.75);
    c.caja(0.72, 0.42, 0.34, x, y + H - 0.42, z + 0.2, 0xe4e2da).caja(0.6, 0.3, 0.02, x, y + H - 0.42, z + 0.38, 0x9a9c9a);
    for (let k = 0; k < 4; k++) c.caja(0.6, 0.025, 0.03, x, y + H - 0.54 + k * 0.08, z + 0.39, 0xd0cec6);
    c.barra([x + 0.3, y + H - 0.62, z + 0.05], [x + 0.32, y + 0.4, z + 0.03], 0.03, 0xd8d5cc);
  }
  if (porche > 1.2 && piso === 0 && r.si(0.7)) for (const s of [-1, 1]) { // sillas plásticas en el porche
    const x = s * w * 0.3, q = z - porche / 2;
    silla(c, x, y + 0.06, q, r.entre(-0.4, 0.4), r.de([0xf2f1ec, 0x2f6da8, 0xb8402f]));
  }
}

/** Silla plástica; `y` es el piso. */
export function silla(c, x, y, z, giro, color) {
  const s = Math.sin(giro), k = Math.cos(giro), P = (a, b, d) => [x + a * k + d * s, y + b, z - a * s + d * k];
  const caja = (w, h, d, a, b, e, rx = 0) => { const [u, v, t] = P(a, b, e); c.caja(w, h, d, u, v, t, color, { ry: giro, rx }); };
  caja(0.44, 0.045, 0.42, 0, 0.42, 0);
  caja(0.44, 0.46, 0.04, 0, 0.68, -0.22);
  for (const a of [-1, 1]) { caja(0.045, 0.045, 0.4, a * 0.23, 0.62, 0); for (const b of [-1, 1]) caja(0.045, 0.42, 0.045, a * 0.2, 0.21, b * 0.18); caja(0.04, 0.2, 0.045, a * 0.23, 0.52, 0.17); }
}

// ───────────────────────── Casa genérica ─────────────────────────
/**
 * Construye una casa a partir de su descripción, con el frente en z = 0 mirando a +Z y el fondo hacia -Z.
 * pisos: [{ alto, mat, color, zoc: { h, mat, color }, marco: { color, xs }, huecos, porche, retiro, baranda, lado, extra }]
 */
export function casa(o, r, { w, prof = 12, pisos, techo = {}, azotea = [], sinChoque = false }) {
  let y = Y0;
  const total = pisos.reduce((s, p) => s + p.alto + 0.2, 0);
  if (!sinChoque) o.choque(-w / 2, w / 2, -prof, 0, total + Y0);
  pisos.forEach((p, i) => {
    const { alto: H, mat = 'pared', color = 0xffffff, zoc, marco, huecos = [], retiro = 0, porche = 0 } = p;
    const zf = -retiro, dep = Math.min(porche || 0.42, prof - retiro - 0.3), zb = zf - dep, lado = p.lado ?? [mat, color], g = 0.2, c = o.capas.color;
    // Cuerpo, costados del porche y piso
    o.p(lado[0], w - 0.04, H, prof + zb, 0, y + H / 2, (zb - prof) / 2, lado[1]);
    for (const s of [-1, 1]) o.p(lado[0], 0.18, H, dep - 0.01, s * (w / 2 - 0.11), y + H / 2, zf - dep / 2 - 0.01, lado[1]);
    if (porche) {
      c.caja(w - 0.3, 0.06, dep, 0, y + 0.03, zf - dep / 2, 0x8f4a3a); // terracota del porche
      for (const [a, b, t, k] of [[-0.28, 1, 2.1, 1.5], [0.06, 0, 2.1, 1], [0.32, 1, 2.1, 1.3]]) c.caja(k, t - b, 0.05, a * w, y + (b + t) / 2, zb + 0.03, b ? 0x2a2f33 : 0x5b3a28);
    } else for (const h of huecos) if (h.tipo !== 'redondos') (h.b > 0.3 && o.azar.si(0.55) ? o.capas.noche : c).caja(h.w + 0.05, h.t - h.b + 0.05, 0.02, h.x, y + (h.b + h.t) / 2, zb + 0.02, h.b > 0.3 ? LUZ_VENTANA : 0x1c1f21);
    if (porche) o.capas.noche.caja(0.16, 0.16, 0.16, 0, y + H - 0.16, zf - dep / 2, 0xffd79a);
    // Frente: zócalo y pared
    const abiertos = huecos.filter((h) => h.tipo !== 'redondos'), hz = zoc ? zoc.h : 0;
    if (zoc) franja(o, zoc.mat ?? mat, zoc.color ?? 0xffffff, -w / 2, w / 2, y, 0, hz, zf + 0.04, g + 0.04, abiertos);
    franja(o, mat, color, -w / 2, w / 2, y, hz, H, zf, g, abiertos);
    for (const h of huecos) {
      (RELLENOS[h.tipo ?? 'nada'])(o, h, y, zf - (h.tipo === 'panzona' || h.tipo === 'redondos' ? 0 : 0.05), h.color, r);
      if (h.repisa) c.caja(h.w + 0.2, 0.08, 0.16, h.x, y + h.b - 0.04, zf + 0.06, h.repisa);
    }
    if (marco) {
      const m = marco.mat ?? 'pared', a = marco.w ?? 0.28;
      for (const x of marco.xs ?? [-w / 2 + a / 2, w / 2 - a / 2]) o.p(m, a, H, 0.08, x, y + H / 2, zf + 0.045, marco.color);
      if (marco.viga !== 0) o.p(m, w, marco.viga ?? 0.3, 0.1, 0, y + H - (marco.viga ?? 0.3) / 2, zf + 0.05, marco.color);
    }
    p.extra?.(o, y, zf, w, H, r);
    adornos(o, p, i, y, zf, w, H, porche);
    y += H;
    // Losa: volada si arriba hay balcón
    const ult = i === pisos.length - 1, arriba = pisos[i + 1], v = p.vuelo ?? 0.12;
    if (!ult || techo.t !== 'zinc') { o.p('bloque', w, 0.2, prof + v - (ult ? retiro : 0), 0, y + 0.1, (v - (ult ? retiro : 0) - prof) / 2, p.losa ?? 0xb9b2a6); y += 0.2; }
    if (p.teja) alero(o, 0, y + 0.06, zf + v - 0.05, w, p.teja === true ? 0.6 : p.teja);
    if (arriba?.baranda) {
      const [t, k] = arriba.baranda;
      if (t === 'muro') o.p('friso', w, 0.9, 0.16, 0, y + 0.45, v - 0.1, k);
      else if (t === 'barras') RELLENOS.barras(o, { x: 0, w, b: 0, t: 0.95 }, y, v - 0.08, k);
      else balaustrada(o, 0, y, v - 0.14, w, k);
      for (const x of arriba.postes ?? []) o.p(arriba.mat ?? 'pared', 0.24, arriba.alto, 0.24, x, y + arriba.alto / 2, v - 0.14, arriba.colPoste ?? color);
    }
  });
  const ult = pisos.at(-1), zr = -(ult.retiro ?? 0);
  if (techo.t === 'zinc') {
    const v = techo.vuelo ?? 0.5, zi = pisos.length > 1 && pisos[1].baranda ? 0.6 : zr;
    o.capas.zinc.caja(w + 0.4, 0.05, prof + zi + v, 0, y + 0.22, (zi + v - prof) / 2, techo.color ?? 0xb9b6ae, { uv: MEDIDA.zinc, rx: 0.03 });
    o.capas.color.caja(w + 0.2, 0.12, 0.1, 0, y + 0.12, zi + v - 0.2, 0x4d4640);
  } else if (techo.t === 'teja') {
    alero(o, 0, y + 0.1, zr + 0.02, w + 0.1, techo.vuelo ?? 0.55);
    o.p('teja', w + 0.1, 0.1, 0.6, 0, y + 0.1, zr - 0.28);
  } else if (techo.pretil) o.p(techo.pretilMat ?? ult.mat ?? 'pared', w, techo.pretil, 0.16, 0, y + techo.pretil / 2, zr - 0.06, techo.color ?? ult.color);
  for (const a of azotea) {
    if (a === 'cabillas') for (const s of [-1, 0, 1]) for (const z of [zr - 0.4, -prof * 0.5, -prof + 0.4]) { if (r.si(0.8)) cabillas(o, s * (w / 2 - 0.3), y, z, r.entre(0.4, 1.3)); }
    else if (a === 'tanque') tanque(o, r, r.entre(-w / 4, w / 4), y, -prof * 0.6);
    else if (a === 'antena') antena(o, r.entre(-w / 3, w / 3), y, zr - r.entre(0.5, 2));
    else if (a === 'balaustrada') balaustrada(o, 0, y, zr - 0.1, w, 0xf1eee8);
    else if (a === 'galpon') { // techo de tubos y lámina sobre la platabanda
      for (const s of [-1, 1]) for (const z of [zr - 0.5, -prof * 0.6]) o.capas.color.cil(0.05, 0.05, 2.5, s * (w / 2 - 0.4), y + 1.25, z, 0x3a3836, 6);
      o.capas.zinc.caja(w + 0.5, 0.05, prof * 0.65, 0, y + 2.6, zr - prof * 0.3, 0x8d8f8f, { uv: MEDIDA.zinc, rx: 0.08 });
    }
  }
}

// ───────────────────────── Las casas de las fotos ─────────────────────────
const B = 0xf6f3ec, NEGRO = 0x1f2224, VINO = 0x8c4a48;
export const puerta = (x, tipo = 'puerta', color, w = 0.95, t = 2.15, mas = {}) => ({ x, w, b: 0.02, t, tipo, color, ...mas });
export const vent = (x, w, b, t, tipo, color, mas = {}) => ({ x, w, b, t, tipo, color, ...mas });
/** n huecos iguales repartidos entre a y b. */
export const serie = (a, b, n, sep, f) => Array.from({ length: n }, (_, i) => f(a + ((b - a) * (i + 0.5)) / n, (b - a) / n - sep, i));

/** Cada función recibe (r, w) y devuelve la descripción de la casa. */
export const CASAS = {
  // Foto de la calle del auto lavado: casa blanca de balaustres con marco gris y puerta de reja
  balaustres: (r, w) => ({
    pisos: [{ alto: 3.3, color: 0xe9e4e4, porche: 1.7, marco: { color: 0xa39c91, xs: [-w / 2 + 0.16, -0.75, 0.75, w / 2 - 0.16], w: 0.32 }, losa: 0x6f6a62, lado: ['bloque', 0xffffff],
      huecos: [vent(-w / 4 - 0.4, w / 2 - 1.9, 1.3, 2.3, 'balaustres'), puerta(0, 'puertaReja', B, 1.05, 2.35), vent(w / 4 + 0.4, w / 2 - 1.9, 1.3, 2.3, 'balaustres')] }],
    techo: { pretil: 0.25, color: 0x8b8378 }, azotea: r.si(0.4) ? ['antena'] : [],
  }),
  // La de al lado: zócalo verde menta, friso pelado y rejas negras
  menta: (r, w) => ({
    pisos: [{ alto: 2.9, mat: 'friso', color: 0xb5a78f, porche: 1.4, zoc: { h: 1.15, mat: 'pared', color: 0x74c2a8 }, marco: { color: 0x67a893, viga: 0.28, xs: [] , w: 0.2 }, lado: ['bloque', 0xffffff],
      huecos: [vent(-w * 0.34, w * 0.24, 1.15, 2.5, 'barras', 0x3a3d3d), vent(-w * 0.09, w * 0.18, 1.15, 2.5, 'barras', 0x3a3d3d), puerta(w * 0.09, 'puertaReja', 0x2b3030, 0.95, 2.4), vent(w * 0.31, w * 0.26, 1.05, 2.4, 'barras', NEGRO)] }],
    azotea: ['cabillas'],
  }),
  // Dos pisos de bloque pelado, baranda blanca arriba y tanque
  gris2: (r, w) => ({
    pisos: [
      { alto: 3, mat: 'bloque', huecos: [vent(-w * 0.32, w * 0.24, 1.2, 2.2, 'celosia', B), puerta(-w * 0.1, 'puertaReja', B, 1, 2.3), vent(w * 0.18, w * 0.3, 0.1, 2.5, 'santamaria', 0xc9cbc9), puerta(w * 0.41, 'puerta', 0x4a4d4b)], vuelo: 0.5 },
      { alto: 2.7, mat: r.si(0.5) ? 'bloque' : 'friso', color: 0xddd6c9, retiro: r.si(0.5) ? 1 : 0, baranda: null, lado: ['bloque', 0xf0e9dd], huecos: [vent(-w * 0.25, 1.5, 1, 2.1, 'ventana'), vent(w * 0.2, 1.5, 1, 2.1, 'barras', B)] },
    ],
    techo: { pretil: 0.35, pretilMat: 'bloque' }, azotea: ['balaustrada', 'tanque', 'antena', 'cabillas'],
  }),
  // Paredes blancas rústicas con paños de huecos redondos y teja arriba
  redondos: (r, w) => ({
    pisos: [{ alto: 2.9, mat: 'friso', color: B, zoc: { h: 0.35, color: 0xb9b2a4 }, marco: { color: 0xe2ded4, mat: 'friso', xs: [-w / 2 + 0.12, 0, w / 2 - 0.12], w: 0.24, viga: 0.16 },
      huecos: [vent(-w * 0.27, 1.5, 1, 2.6, 'redondos'), puerta(-w * 0.05 - 0.4, 'puerta', 0x3c4a55), vent(w * 0.24, 1.5, 1, 2.6, 'redondos')] }],
    techo: { t: 'teja' },
  }),
  // Paños blancos entre columnas con ventanas de reja blanca
  losasRejas: (r, w) => ({
    pisos: [{ alto: 3.2, color: 0xefecec, zoc: { h: 0.3, color: 0x8a857c }, marco: { color: 0xdedad6, xs: serie(-w / 2, w / 2, 4, 0, (x) => x), w: 0.16, viga: 0.2 }, losa: 0x6f6a62,
      huecos: [vent(-w * 0.375, w * 0.17, 1.15, 2.2, 'barras', B), puerta(-w * 0.13 + 0.1, 'puerta', 0x3d5063), vent(w * 0.125, w * 0.17, 1.15, 2.2, 'barras', B), vent(w * 0.375, w * 0.19, 1.15, 2.2, 'barras', B)] }],
    techo: { pretil: 0.2, color: 0x7d766b }, azotea: r.si(0.5) ? ['tanque'] : ['antena'],
  }),
  // La casa azul y blanca que remata la calle, frente a la cancha
  azul: (r, w, { azul = 0x1c6db4 } = {}) => ({
    pisos: [{ alto: 3, color: 0xece4d4, zoc: { h: 0.95, color: azul }, marco: { color: azul, xs: [-w / 2 + 0.18, ...serie(-w / 2, w / 2, Math.max(2, Math.round(w / 4.6)), 0, (x, a) => x + a / 2).slice(0, -1), w / 2 - 0.18], w: 0.36, viga: 0.34 }, lado: ['bloque', 0xffffff],
      huecos: serie(-w / 2, w / 2, Math.max(2, Math.round(w / 4.6)), 0, (x, a, i) => (i % 3 === 1 ? puerta(x - a * 0.28, 'puerta', 0xe9e6de, 0.95, 2.3) : vent(x, 1.5, 1.25, 2.25, 'barras', 0x3f4346))) }],
    techo: { t: 'teja', vuelo: 0.5 }, azotea: r.si(0.4) ? ['antena'] : [],
  }),
  // Muro blanco largo con ranuras verde limón y puerta de cuadros
  ranuras: (r, w) => ({
    pisos: [{ alto: 2.6, color: 0xfaf9f5, zoc: { h: 0.35, color: 0xf0eee8 }, marco: { color: 0xffffff, xs: [w * 0.11, w * 0.29], w: 0.4, viga: 0.3 }, porche: 1.5,
      huecos: [...serie(-w / 2 + 0.6, w * 0.07, Math.round(w / 2.4), 0, (x) => vent(x, 0.36, 0.75, 2, 'ranura')), puerta(w * 0.2, 'cuadros', B, 1.7, 2.2), ...serie(w * 0.33, w / 2, 2, 0, (x) => vent(x, 0.36, 0.75, 2, 'ranura'))] }],
    techo: { pretil: 0.12, color: 0xffffff },
  }),
  // Casa de rejas blancas de rombos, base de piedra y techo de teja
  rombos: (r, w) => ({
    pisos: [{ alto: 2.9, mat: 'pared', color: 0xd9c6a0, porche: 2, zoc: { h: 0.85, mat: 'piedra', color: 0xffe9c4 }, marco: { mat: 'piedra', color: 0xffe9c4, xs: [-w / 2 + 0.25, -0.95, 0.95, w / 2 - 0.25], w: 0.5, viga: 0 }, lado: ['bloque', 0xffffff],
      huecos: [vent(-w / 4 - 0.35, w / 2 - 2.1, 0.85, 2.45, 'rombos'), puerta(0, 'rombos', B, 1.15, 2.45), vent(w / 4 + 0.35, w / 2 - 2.1, 0.85, 2.45, 'rombos')] }],
    techo: { t: 'teja', vuelo: 0.9 },
  }),
  // Casa de laja con vanos ochavados y reja blanca; arriba, el segundo piso a medio hacer
  laja: (r, w, { segundo = true } = {}) => ({
    pisos: [
      { alto: 3.2, color: 0xf0ede4, porche: 2.2, vuelo: 0.6, zoc: { h: 1.1, mat: 'piedra' }, lado: ['friso', 0xe2ddd2], losa: 0xe4dfd4,
        huecos: [vent(-w * 0.29, w * 0.34, 1.1, 2.75, 'barras', B, { forma: 'ochavo', fl: 0.4 }), puerta(0, 'puertaReja', B, 1.15, 2.6, { forma: 'ochavo', fl: 0.3 }), vent(w * 0.29, w * 0.34, 1.1, 2.75, 'barras', B, { forma: 'ochavo', fl: 0.4 })] },
      ...(segundo ? [{ alto: 2.6, mat: 'friso', color: 0xd2ccc0, retiro: 3, lado: ['ladrillo', 0xffffff], huecos: [vent(-w * 0.2, 1.8, 1.3, 2, 'ventana'), vent(w * 0.2, 1.8, 1.3, 2, 'ventana')] }] : []),
    ],
    azotea: segundo ? ['cabillas'] : ['antena'],
  }),
  // Porche gris de arcos con reja blanca y borde de teja
  arcosGrises: (r, w, { color = 0xc4bfbb } = {}) => ({
    pisos: [{ alto: 2.9, color, porche: 1.9, zoc: { h: 0.9, color: tono(color, 0.93) }, marco: { color: tono(color, 0.88), xs: [-w / 2 + 0.15, -w / 6, w / 6, w / 2 - 0.15], w: 0.3, viga: 0.14 },
      huecos: [vent(-w / 3, w / 3 - 0.7, 0.9, 2.6, 'barras', B, { forma: 'arco', fl: 0.5 }), puerta(0, 'puertaReja', B, w / 3 - 0.8, 2.6, { forma: 'arco', fl: 0.5 }), vent(w / 3, w / 3 - 0.7, 0.9, 2.6, 'barras', B, { forma: 'arco', fl: 0.5 })] }],
    techo: { t: 'teja', vuelo: 0.4 },
  }),
  // La que cierra la vereda: columnas y arcos verde limón, arriba ladrillo a medio levantar
  verdeArcos: (r, w) => ({
    pisos: [
      { alto: 3, color: 0x9bd672, porche: 2.2, vuelo: 0.7, losa: 0xf0ede4, zoc: { h: 0.95, mat: 'friso', color: 0xf3f0ea }, marco: { color: 0x8fd066, xs: serie(-w / 2, w / 2, 4, 0, (x, a) => x - a / 2).concat(w / 2 - 0.2), w: 0.4, viga: 0.2 },
        huecos: serie(-w / 2, w / 2, 4, 0.55, (x, a, i) => (i === 1 ? puerta(x, 'puertaReja', NEGRO, 1.2, 2.65, { forma: 'arco' }) : vent(x, a, 0.95, 2.65, 'barras', B, { forma: 'arco', fl: 0.35 }))) },
      { alto: 1.5, mat: 'ladrillo', retiro: 1.4, huecos: [] },
    ],
    azotea: ['galpon', 'cabillas'],
  }),
  // La esquina de la avenida: arcos con reja, columnas vinotinto, base de laja y balcón de balaustres
  arcosVino: (r, w, { balcon = true } = {}) => {
    const n = Math.max(3, Math.round(w / 2.7)), a = w / n, xs = Array.from({ length: n + 1 }, (_, i) => Math.max(-w / 2 + 0.2, Math.min(w / 2 - 0.2, -w / 2 + i * a)));
    return {
      pisos: [
        { alto: 3.2, mat: 'friso', color: B, porche: 1.8, vuelo: 0.9, zoc: { h: 0.95, mat: 'piedra' }, lado: ['piedra', 0xffffff], teja: balcon ? 0.35 : 0.5,
          huecos: serie(-w / 2, w / 2, n, 0.55, (x, b, i) => (i === 1 ? puerta(x, 'puertaReja', B, 1.3, 2.75, { forma: 'arco' }) : vent(x, b, 0.95, 2.75, 'barras', B, { forma: 'arco', fl: 0.85 }))),
          extra: (o, y, z) => { for (const x of xs) o.capas.color.geo(COLUMNA, 0x9a4c49, x, y, z + 0.18, 0, 0, 0, 1.05, 2.0, 1.05); } },
        balcon
          ? { alto: 2.7, mat: 'friso', color: B, colPoste: B, retiro: 1.6, baranda: ['balaustrada', 0x9a4c49], postes: xs, lado: ['piedra', 0xffffff], huecos: [vent(-w * 0.28, 1.4, 0.9, 2.1, 'barras', B), puerta(0, 'puerta', 0x5d2a26, 1), vent(w * 0.28, 1.4, 0.9, 2.1, 'barras', B)] }
          : { alto: 2.7, mat: 'piedra', huecos: [vent(-w * 0.2, 0.8, 0.9, 2.1, 'barras', B, { forma: 'arco' }), vent(w * 0.2, 0.8, 0.9, 2.1, 'barras', B, { forma: 'arco' })] },
      ],
      techo: { t: 'zinc', color: 0x77746e, vuelo: 0.7 },
    };
  },
  // Blanca con marcos anaranjados y portón amarillo
  naranja: (r, w) => ({
    pisos: [
      { alto: 3, color: B, vuelo: 0.5, huecos: [vent(-w * 0.36, 0.85, 0.3, 2.4, 'ventana', 0xe2622a, { forma: 'arco' }), puerta(-w * 0.17, 'puerta', 0xd9552c, 1), vent(w * 0.03, 0.85, 0.3, 2.4, 'ventana', 0xe2622a, { forma: 'arco' }), vent(w * 0.32, w * 0.3, 0.05, 2.7, 'porton', 0xe9a51e)], marco: { color: 0xe8662b, xs: [-w / 2 + 0.12, w * 0.15, w / 2 - 0.12], w: 0.24, viga: 0.2 },
        extra: (o, y, z, a) => o.capas.zinc.caja(a, 0.05, 1.9, 0, y + 2.75, z + 1, 0x9c958a, { uv: 1.2, rx: 0.14 }) },
      { alto: 2.9, color: B, marco: { color: 0xe8662b, xs: [-w / 2 + 0.12, 0, w / 2 - 0.12], w: 0.24, viga: 0.26 }, huecos: [vent(-w * 0.25, 1.1, 0.9, 2, 'ventana'), vent(w * 0.25, w * 0.32, 0.9, 2.3, 'nada')] },
    ],
    techo: { pretil: 0.4, color: B },
  }),
  // Dos pisos blanca con rejas negras y galpón arriba
  blanca2: (r, w) => ({
    pisos: [
      { alto: 3, color: B, vuelo: 0.6, zoc: { h: 0.5, color: 0xa7a298 }, huecos: [vent(-w * 0.32, 1.3, 0.05, 2.4, 'santamaria', 0x9ea4a6), puerta(-w * 0.02, 'puertaReja', NEGRO, 1.1, 2.4), vent(w * 0.28, 1.7, 1, 2.3, 'barras', NEGRO)] },
      { alto: 2.7, color: B, baranda: null, huecos: serie(-w / 2, w / 2, 3, 1.4, (x) => vent(x, 1.3, 0.9, 2.1, 'barras', NEGRO, { forma: 'arco', fl: 0.3 })) },
    ],
    azotea: ['galpon', 'balaustrada'],
  }),
  // Muro blanco de la avenida con las rejas panzonas y cambures asomados
  panzona: (r, w) => ({
    pisos: [{ alto: 2.7, mat: 'pared', color: B, porche: 2.4, zoc: { h: 0.9, color: 0xefece4 }, marco: { color: 0xffffff, mat: 'friso', xs: serie(-w / 2, w / 2, Math.round(w / 3.4), 0, (x, a) => x - a / 2).concat(w / 2 - 0.22), w: 0.44, viga: 0.22 }, lado: ['friso', B],
      huecos: serie(-w / 2, w / 2, Math.round(w / 3.4), 1, (x, a, i) => (i === 2 ? puerta(x, 'puertaReja', B, 1.2, 2.3) : vent(x, a, 0.9, 2.35, 'panzona'))) }],
    techo: { t: 'teja', vuelo: 0.4 },
    alrededor: (o) => { for (const k of [-0.3, 0.05, 0.32]) cambur(o, r, k * w, -1.4); },
  }),
  // El edificio comercial de la avenida: santamarías azules abajo, ladrillo y balcón arriba
  comercial: (r, w) => ({
    pisos: [
      { alto: 3.3, mat: 'friso', color: 0xcbb193, vuelo: 0.4, huecos: serie(-w / 2, w / 2, Math.round(w / 3.4), 0.6, (x, a, i) => vent(x, a, 0.02, 2.8, 'santamaria', i % 4 === 3 ? 0xdcd8cc : 0x5b7894)) },
      { alto: 3, mat: 'friso', color: 0xcbb193, vuelo: 0.3, huecos: serie(-w / 2, w / 2, Math.round(w / 3), 0.9, (x, a) => vent(x, a, 0.9, 2.4, 'ventana', NEGRO)) },
      { alto: 2.9, mat: 'ladrillo', porche: 2.4, huecos: [vent(0, w * 0.5, 0.95, 2.9, 'nada')], extra: (o, y, z, a) => balaustrada(o, 0, y, z - 0.1, a * 0.5, 0xf4f2ee) },
    ],
    techo: { t: 'zinc', color: 0x6d6a66, vuelo: 0.9 }, azotea: ['antena'],
  }),
  // El edificio de ladrillo detrás del tablero: abajo friso blanco, arriba bloque de arcilla y lámina verde
  ladrillo2: (r, w) => ({
    pisos: [
      { alto: 2.8, mat: 'friso', color: 0xf7f5f0, lado: ['friso', 0xf2efe8], losa: 0x8d8578, huecos: [] },
      { alto: 3, mat: 'ladrillo', marco: { mat: 'bloque', color: 0xb8b0a4, xs: [-w / 2 + 0.14, -w * 0.17, w * 0.17, w / 2 - 0.14], w: 0.26, viga: 0 }, huecos: [vent(-w * 0.31, 1.1, 1, 2.4, 'barras', 0x3a2f2a), vent(w * 0.02 + 0.6, 1.1, 1, 2.4, 'barras', 0x3a2f2a)] },
    ],
    techo: { t: 'zinc', color: 0x3f6a58, vuelo: 0.6 },
  }),
  // Pared rosada de tablas con ventanas negras, muro bajo de bloque y pórtico sin terminar
  rosada: (r, w) => ({
    pisos: [{ alto: 2.9, retiro: 2.2, color: 0xe3d2d2, lado: ['bloque', 0xffffff], losa: 0x6b6259,
      huecos: [vent(-w * 0.32, 1.7, 0.9, 2.3, 'ventana'), puerta(-w * 0.03, 'nada', 0, 1.1, 2.3), vent(w * 0.17, 1.6, 0.9, 2.3, 'ventana'), vent(w * 0.38, 1.6, 0.9, 2.3, 'ventana')],
      extra: (o, y, z, a) => {
        for (let x = -a / 2 + 0.2; x < a / 2; x += 0.42) o.capas.color.caja(0.025, 2.6, 0.02, x, y + 1.5, z + 0.01, 0xbfa9aa);
        o.p('bloque', a * 0.42, 1.05, 0.18, -a * 0.29, y + 0.52, -0.1).p('bloque', a * 0.4, 0.95, 0.18, a * 0.3, y + 0.47, -0.1);
        cabillas(o, -a / 2 + 0.14, y, -0.12, 3.1); cabillas(o, a / 2 - 0.14, y, -0.12, 1.1);
        o.p('bloque', 0.26, 0.26, 2.1, -a / 2 + 0.14, y + 2.95, -1.1, 0xd8d2c8);
      } }],
    techo: { pretil: 1.2, pretilMat: 'ladrillo', color: 0xffffff },
  }),
  // Casa blanca bajita con rejas y puerta rojas, y su murito
  rejasRojas: (r, w) => ({
    pisos: [{ alto: 2.8, retiro: 1.6, color: B, losa: 0xe9e4da, huecos: [vent(-w * 0.33, 1.6, 0.8, 2.1, 'ventana', 0x9b3a30), puerta(-w * 0.03, 'puerta', 0xa33a33, 1.1), vent(w * 0.28, 1.4, 0.8, 2.1, 'ventana', 0x9b3a30)],
      extra: (o, y, z, a) => {
        for (const [x, l] of [[-a * 0.3, a * 0.38], [a * 0.3, a * 0.38]]) { o.p('pared', l, 1.05, 0.16, x, y + 0.52, -0.08, 0xffffff); RELLENOS.barras(o, { x, w: l, b: 1.05, t: 1.6 }, y, -0.06, 0x8e2f2b); }
        RELLENOS.puertaReja(o, { x: 0, w: a * 0.16, b: 0.02, t: 2 }, y, -0.05, 0xa33a33);
      } }],
    techo: { t: 'zinc', color: 0xd9d6cc, vuelo: 0.4 },
  }),
  puertaBloque: (r, w) => ({ pisos: [{ alto: 3.4, mat: 'bloque', color: 0xc9c2b6, porche: 1.2, huecos: [vent(0, w * 0.62, 0.02, 2.4, 'puertaReja', 0x8d99a3)], losa: 0xa59e92 }] }),
  // Piedra ladrillo clara con balaustres crema y teja
  piedraClara: (r, w) => ({
    pisos: [{ alto: 2.8, mat: 'bloque', color: 0xf5d3a0, porche: 1.8, zoc: { h: 1.15, mat: 'bloque', color: 0xe9c08c }, marco: { mat: 'piedra', color: 0xffd9b4, xs: [-w / 2 + 0.22, -0.8, 0.8, w / 2 - 0.22], w: 0.44, viga: 0.3 },
      huecos: [vent(-w / 4 - 0.3, w / 2 - 1.9, 1.15, 2.15, 'balaustres', 0xf0e5cd), puerta(0, 'puertaReja', B, 1.1, 2.3), vent(w / 4 + 0.3, w / 2 - 1.9, 1.15, 2.15, 'balaustres', 0xf0e5cd)] }],
    techo: { t: 'teja' },
  }),
  // La casa blanca del auto lavado: dos cuerpos, ventana de arco, terraza de balaustres, teja corrida y portón marrón
  autolavado: (r, w) => ({
    pisos: [
      { alto: 3, mat: 'friso', color: B, teja: 0.55, losa: 0xe4dfd4, huecos: [vent(-w * 0.36, 1.2, 1.1, 2.1, 'ventana', 0x6c3432), vent(w * 0.27, w * 0.27, 0.05, 2.75, 'porton', 0x8a4442)],
        extra: (o, y, z, a) => {
          for (const x of [-a * 0.16, a * 0.27 - a * 0.135 - 0.14, a * 0.27 + a * 0.135 + 0.14]) o.capas.color.caja(0.18, 3, 0.18, x, y + 1.5, z + 0.04, 0x7c3f3e);
          // Techito de lámina negra sobre tubos, en la acera
          for (const x of [-a * 0.42, -a * 0.12]) o.capas.color.cil(0.035, 0.035, 2.55, x, y + 1.27, z + 2.1, 0x2c2e2e, 6);
          o.capas.zinc.caja(a * 0.42, 0.04, 2.4, -a * 0.28, y + 2.62, z + 1.1, 0x55585a, { uv: 1.2, rx: 0.05 });
        } },
    ],
    alrededor: (o) => { // arriba, dos cuerpos con la terraza de balaustres en el medio
      const y = Y0 + 3.2, cuerpo = (x0, x1, H, z, huecos) => {
        const m = (x0 + x1) / 2, a = x1 - x0;
        franja(o, 'friso', B, x0, x1, y, 0, H, z, 0.2, huecos);
        o.p('friso', a, H, 11, m, y + H / 2, z - 5.75, B);
        for (const h of huecos) { o.capas.color.caja(h.w, h.t - h.b, 0.03, h.x, y + (h.b + h.t) / 2, z - 0.23, 0x24282b); RELLENOS.barras(o, h, y, z - 0.04, NEGRO); }
        for (const s of [x0, x1]) o.p('friso', 0.3, H + 0.15, 0.3, s, y + H / 2, z - 0.05, 0xffffff);
        o.capas.zinc.caja(a + 0.6, 0.05, 11.8, m, y + H + 0.2, z - 5.6, 0x77746e, { uv: 1.2, rx: 0.03 });
      };
      const arco = (x, a, b, t) => ({ x, w: a, b, t, forma: 'arco' });
      cuerpo(-w / 2, -w * 0.1, 2.9, -0.3, [arco(-w * 0.34, 1.15, 0.8, 2.2)]);
      cuerpo(w * 0.27, w / 2, 2.35, -0.3, [arco(w * 0.38, 0.75, 0.8, 1.8)]);
      balaustrada(o, w * 0.085, y, -0.25, w * 0.36, 0xeae6da);
      antena(o, w * 0.4, y + 2.4, -2);
    },
  }),
  // Muro de bloque a medio encalar con portón negro
  muroNegro: (r, w) => ({
    pisos: [{ alto: 2.9, mat: 'bloque', color: 0xd9d2c2, zoc: { h: 1.9, mat: 'bloque', color: 0xffffff }, losa: 0x3a3632, huecos: [vent(-w / 2 + 1.9, 3.1, 0.05, 2.8, 'listones')] }],
  }),
  muroPorton: (r, w, { color } = {}) => ({
    pisos: [{ alto: 2.6, mat: r.de(['bloque', 'friso', 'bloque']), color: r.de([0xffffff, 0xf0e4c6]), zoc: { h: 0.4, mat: 'bloque', color: 0xc9c0b0 },
      huecos: [vent(w * r.de([-0.2, 0.2]), Math.min(3.2, w * 0.5), 0.03, 2.4, r.de(['porton', 'listones', 'santamaria']), color ?? r.de([0x8a4442, 0x5a3a2c, 0x33383a]))] }],
    alrededor: (o) => arbol(o, r, 0, -3.5, { alto: r.entre(2.4, 3.2), copa: 2 }),
  }),
  // Pared vieja de tablas y lámina oxidada
  tablas: (r, w) => ({
    pisos: [{ alto: 2.5, color: 0x9c8258, porche: 1, marco: { color: 0x7b5c3c, xs: serie(-w / 2, w / 2, 5, 0, (x, a) => x - a / 2).concat(w / 2 - 0.1), w: 0.2, viga: 0.3 }, huecos: [vent(-w * 0.2, w * 0.17, 0.9, 1.9, 'barras', 0x5a4630), puerta(0.2, 'puerta', 0x8b6d46, 1), vent(w * 0.3, w * 0.17, 0.9, 1.9, 'barras', 0x5a4630)] }],
    techo: { t: 'zinc', color: 0x9b7a5a, vuelo: 0.4 },
  }),
  // Blanca sencilla: una puerta y un respiradero
  sencilla: (r, w) => ({
    pisos: [{ alto: 2.6, color: 0xfaf8f3, zoc: { h: 0.2, color: 0xcfc6b4 }, huecos: [puerta(-w * 0.2, 'puerta', 0xe6e2d8), vent(w * 0.24, 1.1, 1.3, 2, 'barras', B)] }],
    techo: { t: 'teja', vuelo: 0.3 },
  }),
  // Blanca con ventanas negras angostas
  ventanitas: (r, w) => ({
    pisos: [{ alto: 2.8, color: 0xf4efe0, zoc: { h: 0.5, color: 0xe9e2d0 }, huecos: [vent(-w * 0.36, 0.8, 1.1, 2.1, 'ventana'), vent(-w * 0.14, 0.8, 1.1, 2.1, 'ventana'), puerta(w * 0.08, 'puertaReja', NEGRO), vent(w * 0.32, 1.2, 1.1, 2.1, 'ventana')] }],
    techo: { t: r.si(0.5) ? 'teja' : 'zinc', vuelo: 0.4 }, azotea: [],
  }),
  // Muro amarillento con respiraderos arriba y porche verde
  porcheVerde: (r, w) => ({
    pisos: [{ alto: 2.8, mat: 'friso', color: 0xeae3c4, porche: 1.8, zoc: { h: 0.95, mat: 'friso', color: 0xf0ede4 }, marco: { color: 0x9cc47e, xs: [-w / 2 + 0.15, 0, w / 2 - 0.15], w: 0.3, viga: 0.26 },
      huecos: [vent(-w * 0.25, w * 0.36, 0.95, 2.4, 'barras', B, { forma: 'arco', fl: 0.4 }), puerta(w * 0.09, 'puertaReja', B, 1), vent(w * 0.33, w * 0.22, 1.7, 2.3, 'calado')] }],
    techo: { t: 'zinc', vuelo: 0.5 },
  }),
  // Bodega con santamaría y toldo
  bodega: (r, w, { nombre } = {}) => ({
    pisos: [{ alto: 3.2, color: r.de([0xf4efe2, 0xe9d7a4, 0xbfe0da, 0xf0c9a0]), zoc: { h: 0.9, color: r.de([0x2272b4, 0xc65a2e, 0x4e9a5a, 0x8e3b32]) },
      huecos: [vent(-w * 0.22, w * 0.4, 0.05, 2.5, 'santamaria', r.de([0x7f98a6, 0xb9bcbd, 0x9d5b49])), puerta(w * 0.12, 'puertaReja', NEGRO), vent(w * 0.33, w * 0.2, 1, 2.2, 'barras', B)],
      extra: (o, y, z, a) => {
        o.capas.zinc.caja(a * 0.55, 0.05, 1.4, -a * 0.2, y + 2.72, z + 0.7, 0xb0aca4, { uv: 1.2, rx: 0.16 });
        const n = nombre ?? r.de(NEGOCIOS);
        o.cartel(n, Math.min(a - 0.8, 5.5), 0.62, 0, y + 3.0, z + 0.12, r.si(0.5) ? { fondo: '#ead9ae', tinta: r.de(['#b3261e', '#1d4e89']) } : { fondo: r.de(['#1d4e89', '#b3261e', '#0f6b5c']), tinta: '#ffe9b0' });
      } }],
    techo: { pretil: 0.5 }, azotea: r.si(0.5) ? ['tanque'] : ['cabillas'],
  }),
};
const NEGOCIOS = [
  'BODEGA LA BENDICIÓN', 'LICORERÍA EL MUELLE', 'PANADERÍA SANTA CRUZ', 'REPUESTOS EL MOTORIZADO', 'ABASTO DON CHUCHO',
  'PELUQUERÍA YULI', 'AREPERA LA PORTEÑA', 'CAUCHERA 24 HORAS', 'CHARCUTERÍA EL SOL', 'FERRETERÍA BORBURATA',
];
/** Con qué frecuencia sale cada casa donde no hay foto que mande. */
const RELLENO = [
  'balaustres', 'balaustres', 'menta', 'gris2', 'gris2', 'redondos', 'losasRejas', 'losasRejas', 'azul', 'rombos', 'laja', 'laja', 'arcosGrises', 'arcosGrises', 'verdeArcos',
  'blanca2', 'ladrillo2', 'rosada', 'piedraClara', 'muroPorton', 'muroPorton', 'sencilla', 'ventanitas', 'porcheVerde', 'bodega', 'bodega', 'naranja', 'muroNegro',
];

const CARAS = { S: 0, E: Math.PI / 2, N: Math.PI, O: -Math.PI / 2 };
/**
 * Hilera de casas con el frente sobre `linea`, vistas de izquierda a derecha por quien las mira desde la calle.
 * cara: hacia dónde miran (S = +Z, N = -Z, E = +X, O = -X). ini/fin: dónde empieza y termina, de izquierda a derecha.
 * lista: ['nombre', ancho, opciones] | { hueco: m } | '*' (rellena con casas al azar).
 * aberturas: tramos [a, b] que deben quedar libres; las casas que los pisan no se construyen y se devuelve dónde iban.
 */
export function fila(o, r, cara, linea, ini, fin, lista = ['*'], prof = 12, aberturas = []) {
  const giro = CARAS[cara], s = Math.sign(fin - ini), ancho = (e) => (Array.isArray(e) ? e[1] : e.hueco ?? 0);
  const libre = Math.abs(fin - ini) - lista.reduce((t, e) => t + (e === '*' ? 0 : ancho(e)), 0), comodines = lista.filter((e) => e === '*').length;
  const todo = [];
  let previo = '';
  for (const e of lista) {
    if (e !== '*') { todo.push(e); continue; }
    const largo = libre / comodines, n = Math.max(1, Math.round(largo / r.entre(9, 11)));
    let queda = largo;
    for (let i = 0; i < n; i++) {
      const w = i === n - 1 ? queda : (largo / n) * r.entre(0.86, 1.14);
      queda -= w;
      let nombre;
      do nombre = r.de(RELLENO); while (nombre === previo);
      if (w < 6.5) nombre = r.de(['sencilla', 'muroPorton']);
      previo = nombre;
      todo.push([nombre, w]);
    }
  }
  let a = ini;
  const quitadas = [];
  for (const e of todo) {
    const w = ancho(e), m = a + (s * w) / 2, estorba = aberturas.some(([p, q]) => m + w / 2 > p + 0.01 && m - w / 2 < q - 0.01);
    const armar = () => {
      if (!Array.isArray(e)) return;
      if (cara === 'S' || cara === 'N') o.en(m, linea, giro); else o.en(linea, m, giro);
      const d = CASAS[e[0]](r, w, e[2]);
      casa(o, r, { w, prof: e[2]?.prof ?? prof, ...d, ...(e[2]?.plano && { techo: { pretil: 0.25 }, azotea: [] }) });
      d.alrededor?.(o);
    };
    if (estorba) { quitadas.push([m - w / 2, m + w / 2]); o.aparte(armar); } else armar();
    a += s * w;
  }
  return quitadas;
}

// ───────────────────────── Vegetación ─────────────────────────
/** Tarjeta de hojas inclinada al azar, de lado `t`. */
function tarjeta(c, r, x, y, z, t, color) {
  const a = r() * 6.283, b = r.entre(-1.1, 1.1), ux = Math.cos(a) * t, uz = Math.sin(a) * t, vx = -Math.sin(a) * Math.sin(b) * t, vy = Math.cos(b) * t, vz = Math.cos(a) * Math.sin(b) * t;
  c.quad([x - ux - vx, y - vy, z - uz - vz], [x + ux - vx, y - vy, z + uz - vz], [x + ux + vx, y + vy, z + uz + vz], [x - ux + vx, y + vy, z - uz + vz], color);
}

/** Árbol tropical: tronco con ramas y copa de hojas. tipo 'mango' (tupido) o 'nim' (ramas finas y sueltas). */
export function arbol(o, r, x, z, { alto = 3.2, copa = 2.6, tipo = 'mango', color, cargada = false } = {}) {
  const c = o.capas.color, h = o.capas[tipo === 'nim' ? 'hojitas' : 'hojas'], v = color ?? (tipo === 'nim' ? 0x9ba36b : r.de([0x7b8558, 0x868d5c, 0x717d54])), corteza = 0x75624e;
  const inc = r.entre(-0.3, 0.3), cima = [x + inc, Y0 + alto, z + r.entre(-0.3, 0.3)], medio = [x + inc * 0.3, Y0 + alto * 0.55, z];
  c.tubo([x, Y0 - 0.1, z], medio, 0.2 + copa * 0.03, 0.15, corteza, 8).tubo(medio, cima, 0.15, 0.09, corteza, 7);
  const n = tipo === 'nim' ? 9 : 8;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r(), q = i ? copa * r.entre(0.45, 0.8) : 0, px = cima[0] + Math.cos(a) * q, pz = cima[2] + Math.sin(a) * q;
    const py = Y0 + alto + (tipo === 'nim' ? r.entre(-0.6, 2.6) : r.entre(0, 1.3) + (i ? 0 : 0.9)) * (copa / 2.6), t = copa * (tipo === 'nim' ? 0.36 : 0.44);
    c.tubo(i % 2 ? medio : cima, [px, py - t * 0.3, pz], 0.07, 0.025, corteza, 5);
    for (let k = 0; k < 11; k++) {
      const b = r() * 6.283, w = r.entre(-0.8, 1), e = Math.sqrt(1 - Math.min(1, w * w)) * t * 0.9;
      // Más clara arriba, más oscura abajo: la sombra propia de la copa
      tarjeta(h, r, px + Math.cos(b) * e, py + w * t * 0.75, pz + Math.sin(b) * e, t * r.entre(0.55, 0.85), tono(v, 0.72 + (w + 0.8) * 0.36 + r.entre(-0.06, 0.06)));
    }
  }
  o.col.agregar(...caja(o, x, z, 0.2), alto, true);
  if (cargada) { const p = new THREE.Vector3(x, 0, z).applyMatrix4(o.ctx.base); o.mangos.push({ x: p.x, z: p.z, alto, copa }); }
}
const caja = (o, x, z, q) => { const p = new THREE.Vector3(x, 0, z).applyMatrix4(o.ctx.base); return [p.x - q, p.x + q, p.z - q, p.z + q]; };

export function arbusto(o, r, x, z, t = 0.8, color = 0x6f9440) {
  for (let k = 0; k < 16; k++) { const w = r.entre(-0.3, 1); tarjeta(o.capas.hojas, r, x + r.entre(-0.6, 0.6) * t, Y0 + t * (0.55 + w * 0.55), z + r.entre(-0.6, 0.6) * t, t * 0.5, tono(color, 0.72 + w * 0.36)); }
}

/** Mata de monte: tres láminas cruzadas. */
export function mata(o, r, x, z, h = 0.6, y = Y0, color = 0xffffff) {
  const w = h * r.entre(0.55, 0.85), a = r() * 3;
  for (let k = 0; k < 3; k++) {
    const g = a + (k * Math.PI) / 3, u = Math.cos(g) * w, v = Math.sin(g) * w, c = tono(color, r.entre(0.78, 1));
    o.capas.monte.quad([x - u, y - 0.04, z - v], [x + u, y - 0.04, z + v], [x + u, y + h, z + v], [x - u, y + h, z - v], c);
  }
}

/** Hojas largas en roseta: dracaenas, palmas y cambures salen de aquí. */
function hojasLargas(o, r, x, y, z, n, largo, ancho, sube, cae, color) {
  const c = o.capas.tela, lacio = Math.min(1, largo / 2.7);
  for (let i = 0; i < n; i++) {
    const g = (i / n) * 6.283 + r.entre(-0.2, 0.2), dx = Math.cos(g), dz = Math.sin(g), l = largo * r.entre(0.8, 1.15), v = tono(color, r.entre(0.78, 1.18));
    const q = (t, s, h) => [x + dx * l * t - dz * s, y + h, z + dz * l * t + dx * s], P = [[0, 0.1, 0], [0.35, 1, sube], [0.7, 0.8, sube * 0.75], [1, 0.05, cae]];
    for (let k = 0; k < 3; k++) {
      const [t0, a0, h0] = P[k], [t1, a1, h1] = P[k + 1];
      for (const s of [-1, 1]) {
        const A = q(t0, 0, h0), B1 = q(t1, 0, h1), C = q(t1, s * a1 * ancho, h1 - ancho * 0.35), D = q(t0, s * a0 * ancho, h0 - ancho * 0.35);
        const u0 = t0 * lacio, u1 = t1 * lacio;
        c.quadUV(A, B1, C, D, [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], v);
      }
    }
  }
}
export function dracaena(o, r, x, z, color = 0x9fae45) { hojasLargas(o, r, x, Y0 + 0.1, z, 13, 1.1, 0.1, 0.95, 0.35, color); hojasLargas(o, r, x + 0.4, Y0, z + 0.3, 9, 0.8, 0.08, 0.6, 0.05, tono(color, 0.8)); }
/** Ropa tendida entre dos puntos altos: cuelga suelta y la mueve la brisa. */
export function tendedero(o, r, a, b, n = 6) {
  const d = Math.hypot(b[0] - a[0], b[2] - a[2]), ux = (b[0] - a[0]) / d, uz = (b[2] - a[2]) / d;
  o.capas.color.tubo(a, b, 0.008, 0.008, 0xe9e4da, 4);
  for (let i = 0; i < n; i++) {
    const p = (i + 0.5) / n, w = r.entre(0.3, 0.5), h = r.entre(0.5, 0.85), x = a[0] + (b[0] - a[0]) * p, z = a[2] + (b[2] - a[2]) * p, y = a[1] + (b[1] - a[1]) * p;
    o.capas.tela.quadUV([x - ux * w / 2, y - h, z - uz * w / 2], [x + ux * w / 2, y - h, z + uz * w / 2], [x + ux * w / 2, y, z + uz * w / 2], [x - ux * w / 2, y, z - uz * w / 2], [[0.7, 0], [0.7, 0], [0, 0], [0, 0]], r.de([0xf4f1e8, 0xb8402f, 0x2f7f8a, 0x3b4f8a, 0xe0ad3c, 0xd97b9a, 0x6f9a4c]));
  }
}
/** Banderines de colores de poste a poste, como en las fiestas de la cuadra. */
export function banderines(o, a, b, colores = [0xf0c21f, 0x2f5fae, 0xb8302a]) {
  const n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.55), p = (t) => [0, 1, 2].map((e) => a[e] + (b[e] - a[e]) * t - (e === 1 ? 4 * t * (1 - t) * 0.7 : 0));
  for (let i = 0; i < n; i++) {
    const u = p(i / n), v = p((i + 1) / n), m = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2 - 0.42, (u[2] + v[2]) / 2];
    o.cables.push(...u, ...v);
    o.capas.tela.quadUV(u, v, m, m, [[0, 0], [0, 0], [0.75, 0], [0.75, 0]], colores[i % colores.length]);
  }
}
/** Bandera en su asta. */
export function bandera(o, x, y, z, h, franjas = [0xf0c21f, 0x2f5fae, 0xb8302a]) {
  o.capas.color.cil(0.05, 0.07, h, x, y + h / 2, z, 0xd8d6cf, 8);
  franjas.forEach((k, i) => { for (let q = 0; q < 4; q++) { const t = 1.5 * h / 5, a = q / 4, b = (q + 1) / 4, y1 = y + h - 0.1 - i * 0.3 * t, y0 = y1 - 0.3 * t; o.capas.tela.quadUV([x + a * t * 1.35, y0, z], [x + b * t * 1.35, y0, z], [x + b * t * 1.35, y1, z], [x + a * t * 1.35, y1, z], [[a, 0], [b, 0], [b, 1], [a, 1]], k); } });
  const t = 1.5 * h / 5, y1 = y + h - 0.1 - 0.45 * t; // las estrellas, en arco sobre el azul
  for (let i = 0; i < 8; i++) { const g = (i / 7) * Math.PI, u = 0.5 - Math.cos(g) * 0.13, q = 0.018 * t, X = x + u * t * 1.35, Y = y1 - 0.07 * t + Math.sin(g) * 0.13 * t; for (const s of [-1, 1]) o.capas.tela.quadUV([X - q, Y - q, z + s * 0.012], [X + q, Y - q, z + s * 0.012], [X + q, Y + q, z + s * 0.012], [X - q, Y + q, z + s * 0.012], [[u, 0], [u, 0], [u, 1], [u, 1]], 0xffffff); }
}
export function cambur(o, r, x, z) {
  o.capas.color.cil(0.13, 0.18, 2.6, x, Y0 + 1.3, z, 0x8f8a55, 8);
  hojasLargas(o, r, x, Y0 + 2.5, z, 8, 2.1, 0.32, 0.9, -0.4, 0x5f8f3a);
}
export function palmera(o, r, x, z) {
  const h = r.entre(5, 7.5), a = r() * 6.28, inc = r.entre(0.2, 0.9), p = (t) => [x + Math.cos(a) * inc * t * t, Y0 + h * t, z + Math.sin(a) * inc * t * t];
  for (let i = 0; i < 5; i++) o.capas.color.tubo(p(i / 5), p((i + 1) / 5), 0.18 - i * 0.015, 0.165 - i * 0.015, i % 2 ? 0x8f8069 : 0x7f7059, 8);
  const [u, v, w] = p(1);
  hojasLargas(o, r, u, v, w, 9, 2.7, 0.3, 0.75, -1.1, 0x5c8a3a);
  hojasLargas(o, r, u, v, w, 7, 2, 0.26, 1.3, 0.5, 0x6d9a45);
}
