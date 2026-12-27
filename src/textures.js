import * as THREE from 'three';
import archivos from 'virtual:archivos';
import { crearAzar, clamp } from './utils.js';

const cargador = new THREE.TextureLoader();

/**
 * Carga public/texturas/<archivo> sobre un material.
 * Si el archivo no existe (o está dañado), el material conserva su textura procedural.
 *
 * @param {THREE.Material} material  material que recibe la textura
 * @param {string} archivo           p. ej. 'pared.jpg'
 * @param {object} [op]
 * @param {boolean} [op.tenir=false] true: la textura se multiplica por el color de cada pieza
 *                                   (fachadas); false: se ve con sus colores reales (asfalto, acera)
 * @returns {boolean} true si el archivo existe y se está cargando
 */
export function aplicarTextura(material, archivo, { tenir = false } = {}) {
  if (!archivos.texturas.includes(archivo)) return false;
  cargador.load(
    `${import.meta.env.BASE_URL}texturas/${archivo}`,
    (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      material.map = t;
      material.bumpMap = null; // el relieve era el de la textura procedural
      if (!tenir) material.vertexColors = false;
      material.needsUpdate = true;
    },
    undefined,
    () => console.info(`[texturas] ${archivo} no se pudo leer; se usa la procedural.`),
  );
  return true;
}

// ───────────────────────── Herramientas de dibujo ─────────────────────────
function lienzo(w, h = w, fondo = null) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (fondo) { g.fillStyle = fondo; g.fillRect(0, 0, w, h); }
  return g;
}

function textura(g, { color = true, repetir = true } = {}) {
  const t = new THREE.CanvasTexture(g.canvas);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repetir) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Dibuja algo de radio `q` en (x,y) y lo repite del otro lado si toca el borde, para que no haya costura. */
function sinCostura(g, x, y, q, f) {
  const { width: w, height: h } = g.canvas;
  for (const i of [-w, 0, w]) {
    if (x + i + q < 0 || x + i - q > w) continue;
    for (const j of [-h, 0, h]) if (y + j + q >= 0 && y + j - q <= h) f(x + i, y + j);
  }
}

/** Manchas difusas. */
function manchas(g, r, n, colores, r0, r1, alfa) {
  const { width: w, height: h } = g.canvas;
  for (let k = 0; k < n; k++) {
    const q = r.entre(r0, r1), c = r.de(colores), a = alfa * r.entre(0.4, 1);
    sinCostura(g, r() * w, r() * h, q, (x, y) => {
      const l = g.createRadialGradient(x, y, 0, x, y, q);
      l.addColorStop(0, `rgba(${c},${a})`);
      l.addColorStop(0.6, `rgba(${c},${a * 0.55})`);
      l.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = l;
      g.fillRect(x - q, y - q, q * 2, q * 2);
    });
  }
}

/** Piedritas o motas. */
function motas(g, r, n, colores, r0, r1) {
  const { width: w, height: h } = g.canvas;
  for (let k = 0; k < n; k++) {
    const q = r.entre(r0, r1), a = r() * 3;
    g.fillStyle = r.de(colores);
    sinCostura(g, r() * w, r() * h, q, (x, y) => { g.beginPath(); g.ellipse(x, y, q, q * 0.65, a, 0, 7); g.fill(); });
  }
}

function grietas(g, r, n, color, largo, grosor) {
  const { width: w, height: h } = g.canvas;
  g.lineCap = 'round';
  g.strokeStyle = color;
  for (let k = 0; k < n; k++) {
    const ramas = [[r() * w, r() * h, r() * 6.28, r.entre(0.4, 1) * largo]];
    while (ramas.length) {
      let [x, y, a, l] = ramas.pop();
      while (l > 0) {
        const p = r.entre(6, 18), nx = x + Math.cos(a) * p, ny = y + Math.sin(a) * p, ox = x, oy = y;
        g.lineWidth = grosor * r.entre(0.4, 1.3);
        sinCostura(g, ox, oy, 24, (u, v) => { g.beginPath(); g.moveTo(u, v); g.lineTo(u + nx - ox, v + ny - oy); g.stroke(); });
        x = (nx + w) % w; y = (ny + h) % h;
        a += r.entre(-0.7, 0.7);
        l -= p;
        if (l > 60 && ramas.length < 3 && r.si(0.06)) ramas.push([x, y, a + r.de([-1, 1]) * r.entre(0.7, 1.3), l * 0.5]);
      }
    }
  }
}

/** Grano fino por píxel. */
function grano(g, r, fuerza) {
  const { width: w, height: h } = g.canvas, d = g.getImageData(0, 0, w, h), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const k = 1 + (r() - 0.5) * fuerza;
    p[i] *= k; p[i + 1] *= k; p[i + 2] *= k;
  }
  g.putImageData(d, 0, 0);
}

// ───────────────────────── Texturas del barrio ─────────────────────────
function asfalto(r) {
  const g = lienzo(1024, 1024, '#99948a');
  manchas(g, r, 60, ['120,114,104', '172,165,152', '150,140,122'], 60, 230, 0.4);
  motas(g, r, 15000, ['#7b776f', '#b5afa3', '#6d6962', '#c9c3b6', '#8d877c'], 0.7, 2.1);
  manchas(g, r, 10, ['70,66,61'], 14, 50, 0.4); // aceite
  grietas(g, r, 11, 'rgba(62,58,53,.75)', 420, 2.6);
  grietas(g, r, 22, 'rgba(82,77,70,.55)', 130, 1.6);
  grano(g, r, 0.13);
  return textura(g);
}

function tierra(r) {
  const g = lienzo(1024, 1024, '#c3a780');
  manchas(g, r, 80, ['214,190,150', '168,138,100', '188,160,120', '222,202,168'], 50, 220, 0.42);
  motas(g, r, 6500, ['#a98c66', '#dcc7a2', '#96795a', '#e6d6b8', '#b49770'], 0.8, 2.6);
  motas(g, r, 260, ['#cfc4b0', '#8f7f6a', '#e8dfcd', '#a39684'], 2.5, 6);
  grano(g, r, 0.13);
  return textura(g);
}

function pasto(r) { // jardín de tierra con grama seca
  const g = lienzo(1024, 1024, '#a88f60');
  manchas(g, r, 80, ['128,120,66', '184,156,108', '148,128,76', '112,112,58'], 40, 180, 0.5);
  for (let k = 0; k < 14000; k++) {
    const x = r() * 1024, y = r() * 1024, a = r() * 6.28, l = r.entre(4, 13);
    g.strokeStyle = r.de(['#8b8448', '#c2ab74', '#6f7538', '#a5935a', '#d2bd8a', '#7a7a3e']);
    g.lineWidth = r.entre(0.8, 1.7);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  grano(g, r, 0.12);
  return textura(g);
}

function acera(r) { // 1024 px = 4 m, juntas cada 2 m
  const g = lienzo(1024, 1024, '#b3ac9d');
  for (const x of [0, 512]) for (const y of [0, 512]) { g.fillStyle = r.de(['#b7b0a1', '#aaa394', '#bdb6a7', '#a59e8f']); g.fillRect(x, y, 512, 512); }
  manchas(g, r, 50, ['132,125,111', '202,196,183', '120,108,88'], 40, 170, 0.38);
  motas(g, r, 5000, ['#979080', '#c9c2b3', '#8a8374'], 0.7, 1.8);
  g.fillStyle = 'rgba(78,70,56,.8)';
  for (const p of [0, 512]) { g.fillRect(p, 0, 5, 1024); g.fillRect(0, p, 1024, 5); }
  grietas(g, r, 9, 'rgba(76,69,58,.8)', 420, 3);
  grietas(g, r, 14, 'rgba(100,92,79,.55)', 110, 1.6);
  grano(g, r, 0.1);
  return textura(g);
}

/** Pared pintada y lisa: chorreras, humedad abajo y pintura pelada. 4 m. */
function pared(r) {
  const g = lienzo(1024, 1024, '#f4f2ee');
  manchas(g, r, 45, ['214,208,198', '255,255,255', '222,216,204'], 60, 260, 0.45);
  for (let k = 0; k < 45; k++) {
    const x = r() * 1024, y = r() * 1024, l = r.entre(80, 380), a = r.entre(3, 14);
    sinCostura(g, x, y, l, (u, v) => {
      const q = g.createLinearGradient(0, v, 0, v + l);
      q.addColorStop(0, `rgba(120,108,92,${r.entre(0.05, 0.2)})`); q.addColorStop(1, 'rgba(120,108,92,0)');
      g.fillStyle = q; g.fillRect(u, v, a, l);
    });
  }
  motas(g, r, 700, ['rgba(150,140,124,.35)', 'rgba(255,255,255,.6)'], 1, 4);
  grietas(g, r, 7, 'rgba(120,110,96,.4)', 170, 1.3);
  grano(g, r, 0.045);
  return textura(g);
}

/** Friso rústico: el salpicado grueso de las paredes blancas (foto del auto lavado). 2 m. */
function friso(r) {
  const g = lienzo(512, 512, '#efede8'), b = lienzo(512, 512, '#707070');
  for (let k = 0; k < 5200; k++) {
    const x = r() * 512, y = r() * 512, q = r.entre(2.5, 8), a = r() * 3, f = r.entre(0.4, 1);
    sinCostura(g, x, y, q, (u, v) => {
      g.fillStyle = `rgba(170,164,152,${0.3 * f})`; g.beginPath(); g.ellipse(u + 1.3, v + 1.6, q, q * f, a, 0, 7); g.fill();
      g.fillStyle = `rgba(252,251,248,${0.75 * f})`; g.beginPath(); g.ellipse(u, v, q * 0.85, q * f * 0.85, a, 0, 7); g.fill();
      b.fillStyle = r.si(0.5) ? 'rgba(235,235,235,.45)' : 'rgba(20,20,20,.35)'; b.beginPath(); b.ellipse(u, v, q, q * f, a, 0, 7); b.fill();
    });
  }
  grano(g, r, 0.05);
  return { map: textura(g), bump: textura(b, { color: false }) };
}

/** Mampuestos trabados. `dibujar(g, x, y, w, h)` pinta cada pieza. */
function hiladas(r, cols, filas, junta, mortero, dibujar) {
  const g = lienzo(1024, 1024, mortero), b = lienzo(512, 512, '#3a3a3a'), w = 1024 / cols, h = 1024 / filas;
  motas(g, r, 2500, ['rgba(255,255,255,.18)', 'rgba(0,0,0,.18)'], 0.8, 2);
  for (let j = 0; j < filas; j++) {
    for (let i = 0; i < cols; i++) {
      const x = i * w + (j % 2 ? w / 2 : 0), y = j * h, c = r();
      for (const s of x + w > 1024 ? [0, -1024] : [0]) {
        dibujar(g, x + s + junta, y + junta, w - junta * 2, h - junta * 2, c);
        b.fillStyle = '#c8c8c8';
        b.fillRect((x + s + junta) / 2, (y + junta) / 2, w / 2 - junta, h / 2 - junta);
      }
    }
  }
  return { g, b };
}

function bloque(r) { // 1,6 m: bloques de 40 x 20
  const { g, b } = hiladas(r, 4, 8, 5, '#8b857a', (q, x, y, w, h, c) => {
    const t = 172 + c * 34;
    q.fillStyle = `rgb(${t},${t - 6},${t - 18})`;
    q.fillRect(x, y, w, h);
    q.fillStyle = 'rgba(255,255,255,.2)'; q.fillRect(x, y, w, 3);
    q.fillStyle = 'rgba(0,0,0,.16)'; q.fillRect(x, y + h - 4, w, 4);
  });
  motas(g, r, 12000, ['rgba(90,84,74,.4)', 'rgba(235,230,218,.4)', 'rgba(120,112,98,.4)'], 0.8, 2.4);
  manchas(g, r, 20, ['92,84,70', '206,198,182'], 60, 200, 0.3);
  grano(g, r, 0.1);
  return { map: textura(g), bump: textura(b, { color: false }) };
}

function ladrillo(r) { // 1,6 m: bloque de arcilla acostado, con sus estrías
  const { g, b } = hiladas(r, 5, 8, 4, '#a1836e', (q, x, y, w, h, c) => {
    q.fillStyle = `rgb(${186 + c * 32},${92 + c * 30},${58 + c * 24})`;
    q.fillRect(x, y, w, h);
    for (let k = 1; k < 7; k++) {
      q.fillStyle = k % 2 ? 'rgba(90,30,12,.22)' : 'rgba(255,190,150,.16)';
      q.fillRect(x, y + (h * k) / 7, w, 5);
    }
  });
  motas(g, r, 4000, ['rgba(110,50,30,.4)', 'rgba(232,170,140,.35)'], 0.8, 2.4);
  manchas(g, r, 14, ['90,52,38', '212,170,146'], 50, 170, 0.28);
  grano(g, r, 0.1);
  return { map: textura(g), bump: textura(b, { color: false }) };
}

/** Laja: piedra irregular con junta de cemento (Voronoi que se repite). 2,4 m. */
function piedra(r) {
  const N = 640, C = 7, q = N / C, pts = [], g = lienzo(N), b = lienzo(N), d = g.createImageData(N, N), e = b.createImageData(N, N);
  const tonos = [[150, 138, 118], [122, 112, 98], [172, 156, 130], [138, 120, 96], [104, 98, 90], [160, 148, 134]];
  for (let k = 0; k < C * C; k++) pts.push([r.entre(0.12, 0.88), r.entre(0.12, 0.88), r.de(tonos), r.entre(0.86, 1.14)]);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = Math.floor(x / q), j = Math.floor(y / q), ox = Math.sin(y * 0.11) * 3 + Math.sin(x * 0.07 + y * 0.05) * 3;
      let d1 = 1e9, d2 = 1e9, p = null;
      for (let u = -1; u <= 1; u++) {
        for (let v = -1; v <= 1; v++) {
          const c = pts[((j + v + C) % C) * C + ((i + u + C) % C)], dx = (i + u + c[0]) * q - x - ox, dy = (j + v + c[1]) * q - y, l = Math.sqrt(dx * dx + dy * dy);
          if (l < d1) { d2 = d1; d1 = l; p = c; } else if (l < d2) d2 = l;
        }
      }
      const borde = d2 - d1, k = (y * N + x) * 4, n = (r() - 0.5) * 26 + Math.sin(x * 0.09 + p[3] * 60) * Math.sin(y * 0.13 + p[3] * 90) * 12;
      const f = clamp((borde - 5) / 7, 0, 1), som = p[3] * (0.8 + 0.2 * clamp(borde / 30, 0, 1));
      for (let c = 0; c < 3; c++) d.data[k + c] = [186, 180, 168][c] * (1 - f) + p[2][c] * som * f + n * 0.7;
      d.data[k + 3] = e.data[k + 3] = 255;
      e.data[k] = e.data[k + 1] = e.data[k + 2] = 40 + 170 * clamp(borde / 22, 0, 1) + n;
    }
  }
  g.putImageData(d, 0, 0);
  b.putImageData(e, 0, 0);
  return { map: textura(g), bump: textura(b, { color: false }) };
}

/** Lámina acanalada con óxido y chorreras. 1,2 m = 12 ondas. */
function zinc(r) {
  const g = lienzo(512, 512, '#fff');
  for (let k = 0; k < 12; k++) {
    const x = (k * 512) / 12, l = g.createLinearGradient(x, 0, x + 512 / 12, 0);
    for (const [p, c] of [[0, '#8a8a8a'], [0.3, '#f4f4f4'], [0.6, '#ffffff'], [1, '#8a8a8a']]) l.addColorStop(p, c);
    g.fillStyle = l;
    g.fillRect(x, 0, 512 / 12 + 1, 512);
  }
  manchas(g, r, 22, ['150,96,60', '110,84,66', '255,255,255'], 14, 70, 0.4);
  for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(122,74,44,${r.entre(0.08, 0.28)})`; g.fillRect(r() * 512, r() * 400, r.entre(2, 7), r.entre(40, 220)); }
  grano(g, r, 0.07);
  return textura(g);
}

/** Santamaría y portones: tablillas horizontales. 0,8 m = 8 tablillas. */
function santamaria(r) {
  const g = lienzo(256, 256, '#fff');
  for (let k = 0; k < 8; k++) {
    const y = k * 32, l = g.createLinearGradient(0, y, 0, y + 32);
    for (const [p, c] of [[0, '#6e6e6e'], [0.18, '#ffffff'], [0.7, '#e2e2e2'], [1, '#9c9c9c']]) l.addColorStop(p, c);
    g.fillStyle = l;
    g.fillRect(0, y, 256, 32);
  }
  manchas(g, r, 12, ['110,96,84', '255,255,255'], 14, 60, 0.3);
  grano(g, r, 0.06);
  return textura(g);
}

/** Teja criolla vista de frente. 1,2 m x 1,2 m. */
function teja(r) {
  const g = lienzo(512, 512, '#7a3a24');
  for (let j = 3; j >= 0; j--) {
    for (let i = 0; i < 6; i++) {
      const x = i * 85.3, y = j * 128, k = r.entre(0.82, 1.14), l = g.createLinearGradient(x, 0, x + 85, 0);
      const c = (f) => `rgb(${192 * k * f},${96 * k * f},${62 * k * f})`;
      l.addColorStop(0, c(0.5)); l.addColorStop(0.35, c(1.15)); l.addColorStop(0.65, c(1)); l.addColorStop(1, c(0.45));
      g.fillStyle = l;
      g.beginPath(); g.moveTo(x + 4, y); g.lineTo(x + 81, y); g.lineTo(x + 81, y + 108); g.ellipse(x + 42.5, y + 108, 38.5, 18, 0, 0, Math.PI); g.lineTo(x + 4, y); g.fill();
    }
  }
  manchas(g, r, 18, ['70,48,36', '214,158,122'], 12, 60, 0.35);
  grano(g, r, 0.1);
  return textura(g);
}

/** Bloque calado con huecos de verdad (se ve a través). */
function calado(dibujo) {
  const g = lienzo(128, 128, '#fff');
  g.fillStyle = '#c9c9c9'; g.fillRect(0, 0, 128, 4); g.fillRect(0, 0, 4, 128);
  g.globalCompositeOperation = 'destination-out';
  g.translate(64, 64);
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    if (dibujo === 'flor') g.ellipse(0, -29, 17, 24, 0, 0, 7);
    else { g.moveTo(-42, -52); g.lineTo(42, -52); g.lineTo(0, -11); }
    g.fill();
    g.rotate(Math.PI / 2);
  }
  return textura(g);
}

function mallaCiclon() {
  const g = lienzo(128);
  for (const [c, d, l] of [['rgba(70,76,78,.9)', 1.5, 7], ['#eef2f2', 0, 5]]) {
    g.strokeStyle = c; g.lineWidth = l;
    for (const [a, b] of [[0, 1], [1, 0]]) for (const o of [-128, 0, 128]) { g.beginPath(); g.moveTo(-8 + d + o, a * 144 - 8); g.lineTo(136 + d + o, b * 144 - 8); g.stroke(); }
  }
  return textura(g);
}

/** Ramillete de hojas con transparencia para las copas de los árboles. */
function hojas(r, fina) {
  const g = lienzo(512);
  for (let k = 0; k < (fina ? 900 : 330); k++) {
    const a = r() * 6.28, q = Math.sqrt(r()) * 215, x = 256 + Math.cos(a) * q, y = 256 + Math.sin(a) * q, l = fina ? r.entre(10, 22) : r.entre(24, 46), t = r.entre(0.45, 1.15);
    g.save();
    g.translate(x, y);
    g.rotate(a + r.entre(-1, 1));
    g.fillStyle = `rgb(${196 * t},${206 * t},${150 * t})`;
    g.beginPath(); g.ellipse(0, 0, l, l * (fina ? 0.2 : 0.32), 0, 0, 7); g.fill();
    if (!fina) { g.strokeStyle = `rgba(255,255,220,${0.3 * t})`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); }
    g.restore();
  }
  return textura(g, { repetir: false });
}

/** Mata de monte vista de lado. */
function monte(r) {
  const g = lienzo(512);
  g.lineCap = 'round';
  for (let k = 0; k < 300; k++) {
    const x = 256 + r.entre(-1, 1) * 190, l = r.entre(150, 470) * (1 - Math.abs(x - 256) / 420), c = r.entre(-90, 90), t = r.entre(0.55, 1.15);
    g.strokeStyle = r.si(0.25) ? `rgb(${220 * t},${198 * t},${138 * t})` : `rgb(${150 * t},${168 * t},${92 * t})`;
    g.lineWidth = r.entre(2, 5.5);
    g.beginPath(); g.moveTo(x, 512); g.quadraticCurveTo(x + c * 0.2, 512 - l * 0.6, x + c, 512 - l); g.stroke();
    if (r.si(0.5)) { g.fillStyle = g.strokeStyle; g.beginPath(); g.ellipse(x + c, 512 - l, 9, 4, r() * 3, 0, 7); g.fill(); }
  }
  return textura(g, { repetir: false });
}

/** Falda del cerro: copas apretadas y claros de monte seco. 60 m. */
function cerro(r) {
  const g = lienzo(1024, 1024, '#6d6f4a');
  manchas(g, r, 60, ['128,116,80', '84,96,58', '108,106,72'], 50, 200, 0.55);
  for (let k = 0; k < 5200; k++) {
    const q = r.entre(5, 17), t = r.entre(0.72, 1.12);
    sinCostura(g, r() * 1024, r() * 1024, q, (x, y) => {
      g.fillStyle = 'rgba(36,42,24,.4)'; g.beginPath(); g.arc(x + 2, y + 4, q, 0, 7); g.fill();
      g.fillStyle = `rgb(${92 * t},${104 * t},${60 * t})`; g.beginPath(); g.arc(x, y, q * 0.9, 0, 7); g.fill();
      g.fillStyle = `rgba(158,166,104,${0.32 * t})`; g.beginPath(); g.arc(x - q * 0.25, y - q * 0.3, q * 0.45, 0, 7); g.fill();
    });
  }
  grano(g, r, 0.16);
  return textura(g);
}

export function crearTexturas() {
  const r = crearAzar(2508);
  return {
    asfalto: asfalto(r), tierra: tierra(r), pasto: pasto(r), acera: acera(r), pared: pared(r), friso: friso(r), bloque: bloque(r), ladrillo: ladrillo(r),
    piedra: piedra(r), zinc: zinc(r), santamaria: santamaria(r), teja: teja(r), calado: calado('flor'), celosia: calado('rombo'), malla: mallaCiclon(),
    hojas: hojas(r, false), hojitas: hojas(r, true), monte: monte(r), cerro: cerro(r),
  };
}

/**
 * El piso de la cancha, pintado completo en un solo lienzo: azul gastado, zonas terracota
 * y las líneas blancas de básquet y futbolito medio borradas. `L` x `A` en metros.
 */
export function pisoCancha(L, A) {
  const r = crearAzar(1212), E = 2560 / L, g = lienzo(2560, Math.round(A * E), '#4e93ba'), W = g.canvas.width, H = g.canvas.height;
  manchas(g, r, 110, ['58,120,164', '104,168,200', '70,134,170', '126,172,184', '44,104,150'], 60, 330, 0.42);
  // Brochazos del último remiendo de pintura
  for (let k = 0; k < 70; k++) {
    g.fillStyle = `rgba(${r.de(['50,112,168', '92,158,196', '120,176,200'])},${r.entre(0.08, 0.26)})`;
    g.save(); g.translate(r() * W, r() * H); g.rotate(r.de([0, 1.57]) + r.entre(-0.1, 0.1)); g.fillRect(0, 0, r.entre(120, 620), r.entre(30, 110)); g.restore();
  }
  g.save();
  g.translate(W / 2, H / 2);
  g.scale(E, E);
  const ROJO = '#8e4a49', a = L / 2 - 2, b = A / 2 - 2, blanco = (f = 1) => { g.strokeStyle = `rgba(240,240,232,${0.9 * f})`; };
  g.fillStyle = ROJO;
  g.beginPath(); g.arc(0, 0, 1.8, 0, 7); g.fill();
  for (const s of [-1, 1]) {
    g.fillRect(s > 0 ? a - 5.8 : -a, -2.45, 5.8, 4.9);
    g.beginPath(); g.arc(s * (a - 5.8), 0, 1.8, 0, 7); g.fill();
  }
  g.lineWidth = 0.1;
  blanco();
  g.strokeRect(-a, -b, a * 2, b * 2);
  g.beginPath(); g.moveTo(0, -b); g.lineTo(0, b); g.stroke();
  g.beginPath(); g.arc(0, 0, 1.8, 0, 7); g.stroke();
  for (const s of [-1, 1]) {
    g.strokeRect(s > 0 ? a - 5.8 : -a, -2.45, 5.8, 4.9);
    g.beginPath(); g.arc(s * (a - 5.8), 0, 1.8, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? -Math.PI / 2 : Math.PI / 2); g.stroke();
    blanco(); // línea de tres
    g.beginPath(); g.moveTo(s * a, -6.3); g.lineTo(s * (a - 1.5), -6.3);
    g.arc(s * (a - 1.5), 0, 6.3, -Math.PI / 2, Math.PI / 2, s > 0); g.lineTo(s * a, 6.3); g.stroke();
    blanco(0.75); // área de futbolito, a trazos
    g.setLineDash([2.2, 0.35]);
    g.beginPath(); g.arc(s * a, 0, 7.6, -Math.PI / 2, Math.PI / 2, s > 0); g.stroke();
    g.setLineDash([]);
    blanco();
    g.lineWidth = 0.07;
    for (const k of [-1, 1]) for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(s * (a - 1 - i), k * 2.45); g.lineTo(s * (a - 1 - i), k * 2.65); g.stroke(); }
    g.lineWidth = 0.1;
  }
  blanco(0.8); // voleibol
  g.strokeRect(-9, -4.5, 18, 9);
  g.setLineDash([0.4, 0.25]);
  for (const s of [-3, 3]) { g.beginPath(); g.moveTo(s, -6); g.lineTo(s, 6); g.stroke(); }
  g.setLineDash([]);
  g.restore();
  // Desgaste encima de todo, líneas incluidas
  manchas(g, r, 130, ['80,146,182', '66,128,168', '150,160,146'], 12, 110, 0.3);
  motas(g, r, 5200, ['rgba(74,136,172,.8)', 'rgba(150,150,130,.45)', 'rgba(40,90,130,.4)'], 0.8, 4);
  g.strokeStyle = 'rgba(36,66,92,.75)'; g.lineWidth = 4; // juntas de la losa
  for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo((W * k) / 5, 0); g.lineTo((W * k) / 5, H); g.stroke(); }
  g.beginPath(); g.moveTo(0, H * 0.5 + 40); g.lineTo(W, H * 0.5 + 40); g.stroke();
  grietas(g, r, 9, 'rgba(48,80,104,.55)', 320, 2.4);
  grano(g, r, 0.08);
  return textura(g, { repetir: false });
}
