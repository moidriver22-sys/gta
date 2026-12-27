import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
/** Suavizado exponencial independiente de los FPS. */
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angulo = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const dampAngulo = (a, b, k, dt) => a + angulo(b - a) * (1 - Math.exp(-k * dt));

/** Generador aleatorio con semilla: el barrio sale igual en cada partida. */
export function crearAzar(semilla) {
  let s = semilla >>> 0;
  const r = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.entre = (a, b) => a + (b - a) * r();
  r.de = (lista) => lista[Math.floor(r() * lista.length)];
  r.si = (p) => r() < p;
  return r;
}

const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _z = new THREE.Vector3(0, 0, 1);

/** Oscurece (<1) o aclara (>1) un color hexadecimal. */
export const tono = (hex, f) => {
  const g = (n) => clamp(Math.round(((hex >> n) & 255) * f), 0, 255);
  return (g(16) << 16) | (g(8) << 8) | g(0);
};

/**
 * Acumulador de geometría low-poly con color por vértice.
 * Junta cientos de piezas en una sola malla para gastar pocos draw calls.
 */
export class Malla {
  constructor(contexto = { base: new THREE.Matrix4() }) {
    this.ctx = contexto;
    this.pos = [];
    this.col = [];
    this.uv = [];
  }

  vacia() { return this.pos.length === 0; }

  _vert(x, y, z, u, v) {
    _v.set(x, y, z).applyMatrix4(this.ctx.base);
    this.pos.push(_v.x, _v.y, _v.z);
    this.col.push(_c.r, _c.g, _c.b);
    this.uv.push(u, v);
  }

  /** Agrega cualquier geometría de three.js. */
  geo(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const n = g.index ? g.toNonIndexed() : g;
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
    _c.setHex(color);
    const P = n.attributes.position;
    const U = n.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      _w.fromBufferAttribute(P, i).applyMatrix4(_m);
      this._vert(_w.x, _w.y, _w.z, U ? U.getX(i) : 0, U ? U.getY(i) : 0);
    }
    return this;
  }

  /**
   * Caja centrada en (x,y,z). `uv` = metros que cubre una repetición de textura ([u,v] o número).
   * loc: la textura se alinea con el espacio local, así las piezas de una misma pared calzan entre sí.
   */
  caja(w, h, d, x, y, z, color, { rx = 0, ry = 0, rz = 0, uv = 2, loc = false } = {}) {
    const [eu, ev] = Array.isArray(uv) ? uv : [uv, uv];
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(1, 1, 1));
    _c.setHex(color);
    const a = w / 2, b = h / 2, c = d / 2;
    const cara = (p, tu, tv, U = 0, V = 1) => {
      const t = [[0, 0], [tu / eu, 0], [tu / eu, tv / ev], [0, tv / ev]];
      for (const i of [0, 1, 2, 0, 2, 3]) {
        _w.set(p[i][0], p[i][1], p[i][2]).applyMatrix4(_m);
        if (loc) this._vert(_w.x, _w.y, _w.z, _w.getComponent(U) / eu, _w.getComponent(V) / ev);
        else this._vert(_w.x, _w.y, _w.z, t[i][0], t[i][1]);
      }
    };
    cara([[-a, -b, c], [a, -b, c], [a, b, c], [-a, b, c]], w, h);
    cara([[a, -b, -c], [-a, -b, -c], [-a, b, -c], [a, b, -c]], w, h);
    cara([[a, -b, c], [a, -b, -c], [a, b, -c], [a, b, c]], d, h, 2);
    cara([[-a, -b, -c], [-a, -b, c], [-a, b, c], [-a, b, -c]], d, h, 2);
    cara([[-a, b, c], [a, b, c], [a, b, -c], [-a, b, -c]], w, d, 0, 2);
    cara([[-a, -b, -c], [a, -b, -c], [a, -b, c], [-a, -b, c]], w, d, 0, 2);
    return this;
  }

  /** Cilindro vertical (o girado con rx/rz). */
  cil(r1, r2, h, x, y, z, color, lados = 8, rx = 0, ry = 0, rz = 0) {
    return this.geo(new THREE.CylinderGeometry(r1, r2, h, lados), color, x, y, z, rx, ry, rz);
  }

  quad(a, b, c, d, color) {
    _c.setHex(color);
    const p = [a, b, c, d], t = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const i of [0, 1, 2, 0, 2, 3]) this._vert(p[i][0], p[i][1], p[i][2], t[i][0], t[i][1]);
    return this;
  }

  /** Cuadrilátero con coordenadas de textura propias: t = [[u, v] x4]. */
  quadUV(a, b, c, d, t, color) {
    _c.setHex(color);
    const p = [a, b, c, d];
    for (const i of [0, 1, 2, 0, 2, 3]) this._vert(p[i][0], p[i][1], p[i][2], t[i][0], t[i][1]);
    return this;
  }

  /**
   * Hexaedro para carrocerías. abajo/arriba = [zAtrás, zAdelante, medioAncho, (medioAnchoAdelante)].
   * y0/y1 pueden ser número o [yAtrás, yAdelante]. `x` desplaza de lado.
   */
  hexa(abajo, arriba, y0, y1, color, x = 0) {
    const [ya, yb] = Array.isArray(y0) ? y0 : [y0, y0];
    const [yc, yd] = Array.isArray(y1) ? y1 : [y1, y1];
    const [az, bz, aw, bw = aw] = abajo;
    const [cz, dz, cw, dw = cw] = arriba;
    const b0 = [x - aw, ya, az], b1 = [x + aw, ya, az], b2 = [x + bw, yb, bz], b3 = [x - bw, yb, bz];
    const t0 = [x - cw, yc, cz], t1 = [x + cw, yc, cz], t2 = [x + dw, yd, dz], t3 = [x - dw, yd, dz];
    return this.quad(t0, t3, t2, t1, color).quad(b0, b1, b2, b3, color)
      .quad(b3, b2, t2, t3, color).quad(b1, b0, t0, t1, color)
      .quad(b2, b1, t1, t2, color).quad(b0, b3, t3, t0, color);
  }

  /** Barra cuadrada entre dos puntos (tubos, horquillas, parales). */
  barra(a, b, grosor, color) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const l = d.length();
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(_z, d.divideScalar(l)));
    return this.caja(grosor, grosor, l, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, color,
      { rx: e.x, ry: e.y, rz: e.z });
  }

  /** Tubo redondo entre dos puntos, de radio ra (en a) a rb (en b). */
  tubo(a, b, ra, rb, color, lados = 7) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length();
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l)));
    return this.geo(new THREE.CylinderGeometry(rb, ra, l, lados), color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, e.x, e.y, e.z);
  }

  /**
   * Cuerpo curvo simétrico hecho de cortes a lo largo de Z (tanques, asientos, carrocerías).
   * secciones: [z, [[x, y], ...]] de atrás hacia adelante; cada perfil va del borde inferior al centro superior.
   */
  loft(secciones, color) {
    const P = ([z, p], j, s) => [p[j][0] * s, p[j][1], z], n = secciones[0][1].length;
    for (let i = 0; i < secciones.length - 1; i++) {
      const A = secciones[i], B = secciones[i + 1];
      this.quad(P(A, 0, -1), P(A, 0, 1), P(B, 0, 1), P(B, 0, -1), color);
      for (let j = 0; j < n - 1; j++) {
        this.quad(P(B, j, 1), P(A, j, 1), P(A, j + 1, 1), P(B, j + 1, 1), color);
        this.quad(P(A, j, -1), P(B, j, -1), P(B, j + 1, -1), P(A, j + 1, -1), color);
      }
    }
    const A = secciones[0], B = secciones.at(-1);
    for (let j = 0; j < n - 1; j++) {
      this.quad(P(B, j, -1), P(B, j, 1), P(B, j + 1, 1), P(B, j + 1, -1), color);
      this.quad(P(A, j, 1), P(A, j, -1), P(A, j + 1, -1), P(A, j + 1, 1), color);
    }
    return this;
  }

  /**
   * Calcomanía pegada a un loft (faros, franjas, molduras) en el lado s (1 | -1).
   * sup(z, t) => [x, y]; el parche va de z0 a z1 y de t = r0[0]..r0[1] (en z0) a r1[0]..r1[1] (en z1).
   */
  parche(sup, z0, z1, r0, r1, color, s, sale = 0.012, nz = 8, nt = 3) {
    const f = Math.sign(z0 + z1) * 0.5;
    const P = (i, j) => {
      const u = i / nz, a = r0[0] + (r1[0] - r0[0]) * u, b = r0[1] + (r1[1] - r0[1]) * u, z = z0 + (z1 - z0) * u;
      const [x, y] = sup(z, a + ((b - a) * j) / nt);
      return [(x + sale) * s, y + sale * 0.4, z + sale * f];
    };
    for (let i = 0; i < nz; i++) {
      for (let j = 0; j < nt; j++) {
        if (s > 0) this.quad(P(i + 1, j), P(i, j), P(i, j + 1), P(i + 1, j + 1), color);
        else this.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), color);
      }
    }
    return this;
  }

  /** suave: ángulo (rad) por debajo del cual dos caras se funden; 0 deja el facetado. */
  construir(suave = 0) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (suave) g.setAttribute('normal', new THREE.Float32BufferAttribute(normalesSuaves(this.pos, Math.cos(suave)), 3));
    else g.computeVertexNormals(); // sin índices => sombreado plano
    return g;
  }

  malla(material, sombra = true, suave = 0) {
    const m = new THREE.Mesh(this.construir(suave), material);
    m.castShadow = sombra;
    m.receiveShadow = true;
    return m;
  }
}

/** Normales que funden las caras vecinas de poco ángulo y conservan los filos. */
function normalesSuaves(p, cos) {
  const n = p.length / 3, caras = new Float32Array(p.length), sal = new Float32Array(p.length), en = new Map(), ids = new Array(n);
  for (let i = 0; i < p.length; i += 9) {
    const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
    for (let k = 0; k < 9; k += 3) { caras[i + k] = x; caras[i + k + 1] = y; caras[i + k + 2] = z; }
  }
  for (let v = 0; v < n; v++) {
    const k = `${Math.round(p[v * 3] * 2000)},${Math.round(p[v * 3 + 1] * 2000)},${Math.round(p[v * 3 + 2] * 2000)}`;
    let l = en.get(k);
    if (!l) en.set(k, l = []);
    l.push(v);
    ids[v] = l;
  }
  for (let v = 0; v < n; v++) {
    const a = v * 3, l = Math.hypot(caras[a], caras[a + 1], caras[a + 2]) || 1;
    let x = 0, y = 0, z = 0;
    for (const w of ids[v]) {
      const b = w * 3, m = Math.hypot(caras[b], caras[b + 1], caras[b + 2]) || 1;
      if ((caras[a] * caras[b] + caras[a + 1] * caras[b + 1] + caras[a + 2] * caras[b + 2]) / (l * m) >= cos) { x += caras[b]; y += caras[b + 1]; z += caras[b + 2]; }
    }
    const q = Math.hypot(x, y, z) || 1;
    sal[a] = x / q; sal[a + 1] = y / q; sal[a + 2] = z / q;
  }
  return sal;
}

/** Superficie de un loft: `k` usa el índice (con decimales) del perfil; `y` busca por altura en el costado. */
export function superficie(secciones) {
  const corte = (z) => {
    let i = 0;
    while (i < secciones.length - 2 && z > secciones[i + 1][0]) i++;
    const [a, p] = secciones[i], [b, q] = secciones[i + 1], t = clamp((z - a) / (b - a), 0, 1);
    return p.map((v, j) => [lerp(v[0], q[j][0], t), lerp(v[1], q[j][1], t)]);
  };
  const mezcla = (p, k) => {
    const j = clamp(Math.floor(k), 0, p.length - 2), t = k - j;
    return [lerp(p[j][0], p[j + 1][0], t), lerp(p[j][1], p[j + 1][1], t)];
  };
  return {
    k: (z, k) => mezcla(corte(z), k),
    y: (z, y) => {
      const p = corte(z);
      let j = 0;
      while (j < p.length - 2 && y > p[j + 1][1]) j++;
      return mezcla(p, j + clamp((y - p[j][1]) / (p[j + 1][1] - p[j][1]), 0, 1));
    },
  };
}

/** Materiales compartidos por personajes, vehículos y utilería. */
export const MAT = {
  color: new THREE.MeshLambertMaterial({ vertexColors: true }),
  luz: new THREE.MeshBasicMaterial({ vertexColors: true }),
  gente: new THREE.MeshLambertMaterial({ vertexColors: true }), // aparte: mezclar mallas con y sin huesos en un material obliga a revisarlo en cada cuadro
};

/**
 * three manda los huesos a la tarjeta en cada cuadro, se muevan o no. Con `fijo`, solo cuando se marca `sucio`
 * (y se queda sucio hasta que de verdad se dibuje). Sin tocarlo, se comporta como siempre.
 */
export function ahorrarHuesos(esqueleto) {
  esqueleto.fijo = false;
  esqueleto.sucio = true;
  esqueleto.update = function () {
    if (this.fijo && !this.sucio) return;
    this.sucio = false;
    THREE.Skeleton.prototype.update.call(this);
  };
}

const NADA = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3)), IDENT = new THREE.Matrix4();
const enSuSitio = (o) => { o.updateMatrix(); return !o.children.length && o.matrix.equals(IDENT); };

/**
 * Funde en una sola malla con huesos todas las piezas de `raiz` pintadas con MAT.color. Cada pieza sigue a su
 * grupo, pero la tarjeta gráfica dibuja el vehículo entero de un golpe. giran: piezas que otro mueve (las ruedas).
 */
export function fundirPiezas(raiz, radio, giran = []) {
  const piezas = [];
  raiz.traverse((o) => { if (o.isMesh && o.material === MAT.color) piezas.push(o); });
  if (piezas.length < 2) return null;
  const huesos = [], geos = [];
  piezas.forEach((o) => {
    const suelto = !giran.includes(o) && enSuSitio(o), hueso = suelto ? o.parent : o;
    let i = huesos.indexOf(hueso);
    if (i < 0) i = huesos.push(hueso) - 1;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), n = g.attributes.position.count, cual = new Uint8Array(n * 4), peso = new Uint8Array(n * 4);
    for (let k = 0; k < n; k++) { cual[k * 4] = i; peso[k * 4] = 255; }
    geos.push(g.setAttribute('skinIndex', new THREE.BufferAttribute(cual, 4)).setAttribute('skinWeight', new THREE.BufferAttribute(peso, 4, true)));
    if (suelto) o.removeFromParent(); else { o.geometry = NADA; o.layers.mask = 0; } // queda solo como hueso
  });
  const malla = new THREE.SkinnedMesh(mergeGeometries(geos), MAT.gente);
  malla.castShadow = malla.receiveShadow = true;
  malla.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), radio);
  malla.bind(new THREE.Skeleton(huesos, huesos.map(() => IDENT)), IDENT);
  ahorrarHuesos(malla.skeleton);
  raiz.add(malla);
  return malla;
}

/** Lo que está oculto no recalcula sus matrices (hay decenas de muñecos y carros lejos). */
export function soloVisible(o) {
  o.updateMatrixWorld = function (force) { if (this.visible) THREE.Object3D.prototype.updateMatrixWorld.call(this, force); };
  return o;
}

/** Textura de canvas a partir de una función de dibujo. */
export function texturaCanvas(w, h, dibujar) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  dibujar(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Plano con texto pintado (letreros y murales). fondo = null lo deja transparente. */
export function letrero(texto, ancho, alto, { fondo = '#1d4e89', tinta = '#fff4d8', borde = null, fuente = '900 {}px "Arial Black", Impact, sans-serif' } = {}) {
  const H = 128, W = Math.round((H * ancho) / alto);
  const tex = texturaCanvas(W, H, (g) => {
    if (fondo) { g.fillStyle = fondo; g.fillRect(0, 0, W, H); }
    if (borde) { g.strokeStyle = borde; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10); }
    const lineas = texto.split('\n');
    let px = (H / lineas.length) * 0.72;
    g.font = fuente.replace('{}', px);
    const max = Math.max(...lineas.map((l) => g.measureText(l).width));
    if (max > W * 0.9) px *= (W * 0.9) / max;
    g.font = fuente.replace('{}', px);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = tinta;
    lineas.forEach((l, i) => g.fillText(l, W / 2, (H * (i + 0.53)) / lineas.length));
  });
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(ancho, alto),
    new THREE.MeshLambertMaterial({ map: tex, transparent: !fondo, polygonOffset: true, polygonOffsetFactor: -1 }),
  );
  m.receiveShadow = true;
  return m;
}
