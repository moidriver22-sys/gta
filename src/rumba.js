import { clamp } from './utils.js';

const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const COMPASES = 20; // compases de cada ritmo antes de cambiar
const OIR = 105; // m a los que deja de oírse

/**
 * Ritmos de respaldo, compuestos para el juego. Cada uno recibe el paso (semicorcheas) y lo toca con
 * los instrumentos de `i`: bajo, percusión y acordes.
 */
export const RITMOS = {
  regueton: {
    nombre: 'Reguetón', bpm: 96,
    acordes: [[45, 0, 3, 7], [41, 0, 4, 7], [48, 0, 4, 7], [43, 0, 4, 7]],
    tocar(i, p, compas, t, [raiz, ...ac]) {
      const parte = Math.floor(compas / 4) % 4, corte = compas % 8 === 7 && p >= 12;
      if (p % 4 === 0 && !corte) i.bombo(t, 1);
      if ([3, 6, 11, 14].includes(p)) i.caja(t, 0.42);
      if (p % 2 === 0) i.platillo(t, p % 4 === 2 ? 0.2 : 0.1);
      if (corte) i.ruido(t, 0.08, 0.3, 'bandpass', 900 + (p - 12) * 500);
      if ([0, 3, 6, 8, 11, 14].includes(p)) i.bajo(t, 0.24, raiz - 12 + (p === 14 ? 7 : 0));
      if (parte >= 1 && [2, 6, 10, 14].includes(p)) i.acorde(t, 0.14, ac.map((n) => raiz + 12 + n), 'sawtooth', 0.075);
      if (parte >= 2) {
        const n = [12, null, null, 15, null, 12, 19, null, 17, null, null, 15, null, 12, 10, null][p];
        if (n !== null) i.nota(t, 0.16, 57 + n, 'square', 0.11);
      }
    },
  },
  salsa: {
    nombre: 'Salsa', bpm: 94,
    acordes: [[45, 0, 3, 7], [50, 0, 3, 7], [40, 0, 4, 10], [45, 0, 3, 7]],
    tocar(i, p, compas, t, [raiz, ...ac], [prox]) {
      if ([0, 3, 6, 10, 12].includes(p)) i.clave(t); // clave de son 3-2
      if (p % 4 === 0) i.campana(t, p % 8 === 0 ? 0.2 : 0.12);
      // Conga: tapado, quemado y los dos abiertos del tumbao
      if (p % 8 === 2) i.conga(t, 330, 0.25, 0.05);
      if (p % 8 === 6 || p % 8 === 7) i.conga(t, p % 8 === 6 ? 205 : 190, 0.55, 0.17);
      if (p % 8 === 0 || p % 8 === 4) i.conga(t, 260, 0.12, 0.04);
      if (p % 2 === 0) i.platillo(t, 0.06);
      // Bajo tumbao: se adelanta al acorde que viene
      if (p === 3) i.bajo(t, 0.3, raiz - 5);
      if (p === 6) i.bajo(t, 0.42, raiz);
      if (p === 11) i.bajo(t, 0.3, raiz - 5);
      if (p === 14) i.bajo(t, 0.42, prox);
      // Montuno del piano en octavas
      const m = { 0: 0, 2: 1, 3: 2, 5: 0, 7: 1, 9: 2, 11: 1, 13: 0, 15: 2 }[p];
      if (m !== undefined) i.piano(t, [raiz + 12 + ac[m], raiz + 24 + ac[m]]);
      if (compas % 8 >= 4 && [4, 6, 7, 12].includes(p)) i.metales(t, p === 12 ? 0.3 : 0.12, ac.map((n) => raiz + 24 + n));
    },
  },
  vallenato: {
    nombre: 'Vallenato', bpm: 88,
    acordes: [[43, 0, 4, 7], [48, 0, 4, 7], [50, 0, 4, 7], [43, 0, 4, 7]],
    tocar(i, p, compas, t, [raiz, ...ac]) {
      // Guacharaca: raspa larga y dos cortas
      if (p % 4 === 0) i.guacharaca(t, 0.11, 0.2);
      else if (p % 4 >= 2) i.guacharaca(t, 0.045, 0.13);
      // Caja vallenata
      if (p === 0 || p === 8) i.conga(t, 150, 0.55, 0.14);
      if ([4, 6, 7, 12, 14].includes(p)) i.conga(t, p === 7 ? 400 : 310, 0.32, 0.06);
      if (p === 0) i.bajo(t, 0.36, raiz);
      if (p === 6) i.bajo(t, 0.2, raiz + 4);
      if (p === 8) i.bajo(t, 0.3, raiz + 7);
      if (p === 12) i.bajo(t, 0.26, raiz + 4);
      if ([2, 6, 10, 14].includes(p)) i.acordeon(t, 0.1, ac.map((n) => raiz + 24 + n), 0.045);
      // Melodía del acordeón sobre el acorde, con respuesta cada dos compases
      const g = compas % 2 ? { 0: 12, 2: 7, 4: 4, 6: 7, 8: 4, 10: 2, 12: 0 } : { 0: 4, 2: 7, 3: 9, 4: 12, 7: 9, 8: 7, 11: 4, 12: 7, 14: 9 };
      if (compas % 8 < 6 && g[p] !== undefined) i.acordeon(t, 0.2, [raiz + 24 + g[p], raiz + 28 + (g[p] > 9 ? 4 : g[p])], 0.1);
    },
  },
  tropical: {
    nombre: 'Merengue', bpm: 128,
    acordes: [[48, 0, 4, 7], [43, 0, 4, 7], [43, 0, 4, 10], [48, 0, 4, 7]],
    tocar(i, p, compas, t, [raiz, ...ac]) {
      i.guacharaca(t, p % 4 === 0 ? 0.07 : 0.03, p % 4 === 0 ? 0.17 : 0.09); // güira
      if (p % 8 === 0) i.bombo(t, 0.7);
      if ([4, 6, 12, 13, 14, 15].includes(p)) i.conga(t, p >= 12 ? 240 : 170, 0.42, 0.08); // tambora
      if (p % 4 === 0) i.bajo(t, 0.22, raiz - (p % 8 === 4 ? 5 : 0));
      if ([2, 6, 10, 14].includes(p)) i.piano(t, ac.map((n) => raiz + 12 + n), 0.07);
      if (compas % 4 !== 3) { // jaleo de saxo
        const n = [0, null, 1, 2, null, 1, 2, null, 0, null, 2, 1, null, 2, 1, null][p];
        if (n !== null) i.metales(t, 0.08, [raiz + 24 + ac[n]], 0.1);
      } else if ([0, 3, 6, 10].includes(p)) i.metales(t, 0.12, ac.map((n) => raiz + 24 + n));
    },
  },
};

/** Instrumentos sintetizados sobre los dos ladrillos de Audio: _tono y _golpeRuido. */
function banda(a, d) {
  return {
    bombo: (t, v) => a._tono(d, t, 0.3, v, 'sine', 155, 42),
    caja: (t, v) => { a._golpeRuido(d, t, 0.13, v, 'bandpass', 1900); a._tono(d, t, 0.1, v * 0.8, 'triangle', 230, 140); },
    platillo: (t, v) => a._golpeRuido(d, t, 0.04, v, 'highpass', 7500),
    ruido: (...x) => a._golpeRuido(d, ...x),
    clave: (t) => a._tono(d, t, 0.06, 0.24, 'sine', 2450),
    campana: (t, v) => { a._tono(d, t, 0.11, v * 0.6, 'square', 562); a._tono(d, t, 0.09, v * 0.5, 'square', 845); },
    conga: (t, f, v, dur) => { a._tono(d, t, dur + 0.05, v, 'sine', f * 1.25, f); a._golpeRuido(d, t, 0.02, v * 0.4, 'bandpass', 1500); },
    guacharaca: (t, dur, v) => a._golpeRuido(d, t, dur, v, 'bandpass', 5200),
    bajo: (t, dur, n) => { a._tono(d, t, dur, 0.5, 'triangle', hz(n)); a._tono(d, t, dur * 0.7, 0.12, 'sawtooth', hz(n)); },
    nota: (t, dur, n, tipo, v) => a._tono(d, t, dur, v, tipo, hz(n)),
    acorde: (t, dur, ns, tipo, v) => ns.forEach((n) => a._tono(d, t, dur, v, tipo, hz(n))),
    piano: (t, ns, v = 0.13) => ns.forEach((n) => { a._tono(d, t, 0.22, v, 'triangle', hz(n)); a._tono(d, t, 0.07, v * 0.35, 'square', hz(n)); }),
    metales: (t, dur, ns, v = 0.07) => ns.forEach((n) => a._tono(d, t, dur + 0.04, v, 'sawtooth', hz(n), hz(n), 0.018)),
    acordeon: (t, dur, ns, v) => ns.forEach((n) => { a._tono(d, t, dur, v, 'sawtooth', hz(n) * 1.004, hz(n) * 1.004, 0.02); a._tono(d, t, dur, v * 0.8, 'square', hz(n) * 0.997, hz(n) * 0.997, 0.02); }),
  };
}

/** Nombre de archivo a dirección. Las comas y demás van tal cual: Vite no encuentra el archivo si llegan como %2C. */
export const ruta = (p) => encodeURI(p).replace(/[?#]/g, encodeURIComponent);

/** Carpeta con los temas del dueño del juego: mandan en todas las rumbas. */
export const MIAS = 'mis_canciones/';
const CADA = 4; // en las rumbas de vallenato y salsa, uno de su género cada tantos temas míos

const barajar = (l) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
let orden = null; // el mismo repertorio barajado una vez por partida; cada rumba arranca en otro punto para no repetir a la vez

/**
 * La rotación de una rumba. Con temas en mis_canciones/, suenan esos; el reguetón genérico se queda callado
 * y el vallenato y la salsa entran de vez en cuando. Sin temas propios, cada zona pone su género.
 */
function programar(pistas, fiesta, vuelta) {
  const mias = pistas.filter((p) => p.startsWith(MIAS) || !p.includes('/')), genero = barajar(pistas.filter((p) => p.startsWith(`${fiesta.genero}/`) || p.startsWith(`${fiesta.id}/`)));
  if (!mias.length) return genero;
  if (orden?.length !== mias.length) orden = barajar([...mias]);
  const n = Math.floor((vuelta * mias.length) / 3) % mias.length, l = [...orden.slice(n), ...orden.slice(0, n)];
  if (fiesta.genero === 'reggaeton' || fiesta.genero === 'cornetica') return l;
  return l.flatMap((p, i) => (i % CADA === CADA - 1 && genero.length ? [p, genero[Math.floor(i / CADA) % genero.length]] : [p]));
}

/** Las carpetas de public/audio/rumba/ y cómo se llama cada género. */
export const GENEROS = { vallenato: 'Vallenato', reggaeton: 'Reguetón', salsa_y_calle: 'Salsa y rumba de calle' };

/** Cuenta en la consola qué música encontró cada rumba y qué género quedó sin archivos. */
export function informar(rumbas, pistas) {
  const temas = pistas.filter((p) => p.startsWith(MIAS)).map((p) => p.slice(MIAS.length));
  if (temas.length) console.info(`[rumba] Mis canciones (en todas las rumbas): ${temas.length}\n  ${temas.join('\n  ')}`);
  for (const g of Object.keys(GENEROS)) {
    const mias = pistas.filter((p) => p.startsWith(`${g}/`)).map((p) => p.split('/').pop()), zona = rumbas.find((r) => r.fiesta.genero === g)?.fiesta.nombre;
    if (mias.length) console.info(`[rumba] ${GENEROS[g]} (${zona}): ${mias.length} pistas\n  ${mias.join('\n  ')}`);
    else console.warn(`[rumba] ${GENEROS[g]} (${zona}): sin archivos en public/audio/rumba/${g}/; suena el ritmo sintetizado.`);
  }
}

/**
 * El sonido de una rumba: pistas locales si las hay (rotan al terminar), o los ritmos sintetizados.
 * Sale por un paneo posicional; de lejos solo se oye el bajo y de cerca se abre todo.
 */
export class Rumba {
  constructor(audio, fiesta, pistas, { volumen = 0.95, oir = OIR, cerca = 6, vuelta = 0 } = {}) {
    const c = audio.ctx;
    this.audio = audio;
    this.fiesta = fiesta;
    this.volumen = volumen;
    this.oir = oir;
    this.agache = 1; // baja mientras habla el DJ
    this.bus = audio._gan(0);
    this.filtro = c.createBiquadFilter();
    this.filtro.type = 'lowpass';
    this.filtro.frequency.value = 300;
    this.pan = audio._pan(cerca, 1.5, 120);
    audio._ubicar(this.pan, fiesta.pos);
    this.bus.connect(this.filtro).connect(this.pan).connect(audio.afuera);
    this.banda = banda(audio, this.bus);
    this.turno = 0;
    this._ritmo(c.currentTime + 0.1);

    this.pistas = programar(pistas, fiesta, vuelta);
    this.pista = 0;
    this.fallas = 0;
    if (this.pistas.length) this._abrirArchivo();
  }

  get suena() { return this.elemento ? this.pistas[this.pista].split('/').pop().replace(/\.\w+$/, '') : this.ritmo.nombre; }

  _ritmo(t) {
    this.ritmo = RITMOS[this.fiesta.ritmos[this.turno % this.fiesta.ritmos.length]];
    this.semi = 15 / this.ritmo.bpm;
    this.inicio = t;
    this.paso = 0;
  }

  _abrirArchivo() {
    const e = this.elemento = document.createElement('audio');
    e.preload = 'none';
    this.audio.ctx.createMediaElementSource(e).connect(this.bus);
    e.addEventListener('ended', () => this._siguiente());
    e.addEventListener('playing', () => { this.fallas = 0; });
    e.addEventListener('error', () => {
      if (!this.elemento) return;
      console.info(`[rumba] No se pudo leer ${this.pistas[this.pista]}; paso a la siguiente.`);
      this.fallas++;
      if (this.fallas >= this.pistas.length) { this.elemento = null; this._ritmo(this.audio.ctx.currentTime + 0.1); } else this._siguiente();
    });
    this._cargar();
  }

  _cargar() {
    this.elemento.src = `${import.meta.env.BASE_URL}audio/rumba/${ruta(this.pistas[this.pista])}`;
  }

  _siguiente() { this.pista = (this.pista + 1) % this.pistas.length; this._cargar(); }

  pausar() { this.elemento?.pause(); }

  /** Compás en negras, para luces y bailarines. */
  pulso() { return Math.max(0, (this.audio.ctx.currentTime - this.inicio) / (this.semi * 4)); }

  /** Qué tan lejos está, contado en su propio alcance; la que está callada no compite. */
  lejos(J) { return (this.fiesta.animo ?? 1) > 0 ? Math.hypot(J.x - this.fiesta.pos.x, J.z - this.fiesta.pos.z) / this.oir : 99; }

  /** turno: si es de las que pueden sonar ahora. */
  actualizar(J, turno = true) {
    const t = this.audio.ctx.currentTime, d = Math.hypot(J.x - this.fiesta.pos.x, J.z - this.fiesta.pos.z), animo = this.fiesta.animo ?? 1, cerca = turno && d < this.oir && animo > 0;
    const nivel = animo <= 0 ? 0 : (0.4 + 0.6 * animo) * (this.fiesta.susto > 0 ? 0.06 : 1); // de mañana bajito; tras un peo, casi callada
    this.audio._ir(this.filtro.frequency, 260 + 15000 * clamp(1 - d / (this.oir * 0.457), 0, 1) ** 2, 0.15);
    this.audio._ir(this.bus.gain, turno ? this.volumen * this.agache * nivel * clamp((this.oir - d) / (this.oir * 0.43), 0, 1) : 0, 0.2);
    if (this.elemento) {
      if (cerca && this.elemento.paused && !this.elemento.error) this.elemento.play().catch(() => {});
      else if (!cerca && !this.elemento.paused) this.elemento.pause();
      return;
    }
    const ya = Math.floor((t - this.inicio) / this.semi);
    if (this.paso < ya) this.paso = ya + 1; // tras una pausa, no recuperar notas viejas
    while (this.inicio + this.paso * this.semi < t + 0.16) {
      const compas = Math.floor(this.paso / 16), cuando = this.inicio + this.paso * this.semi;
      if (compas >= COMPASES) { this.turno++; this._ritmo(cuando); continue; }
      const A = this.ritmo.acordes;
      if (cerca) this.ritmo.tocar(this.banda, this.paso % 16, compas, cuando, A[compas % 4], A[(compas + 1) % 4]);
      this.paso++;
    }
  }
}
