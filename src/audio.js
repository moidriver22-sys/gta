import archivos from 'virtual:archivos';
import { clamp } from './utils.js';
import { PERFILES, VozMotor, sintetizarLazo } from './motores.js';
import { Rumba, informar, ruta, MIAS } from './rumba.js';

const hz = (n) => 440 * 2 ** ((n - 69) / 12);

/** Todo el sonido del juego. Se sintetiza con Web Audio API; motores y rumbas aceptan archivos locales. */
export class Audio {
  constructor() {
    this.ctx = null;
    this.mudo = false;
    this.rumbas = [];
    this.corneticas = [];
    this.reloj = 0;
  }

  /** Llamar desde un gesto del usuario (los navegadores lo exigen). */
  iniciar(fiestas) {
    if (this.ctx) return this.ctx.resume();
    // En iPhone: que suene aunque esté activado el modo silencio, como cualquier juego
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return undefined;
    const c = this.ctx = new AC();
    this.maestro = c.createGain();
    this.maestro.gain.value = 0.75;
    const comp = c.createDynamicsCompressor();
    this.maestro.connect(comp).connect(c.destination);

    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.ruido = n;

    // La calle devuelve los tiros: rebote en las paredes de enfrente y una cola corta
    this.calle = c.createConvolver();
    this.calle.buffer = this._eco(0.95, [[0.045, 0.5], [0.09, 0.34], [0.17, 0.2]]);
    this.calle.connect(this.maestro);
    this.muestras = { armas: {}, voces: {} };
    this._cargarMuestras('armas', archivos.armas, 'audio/armas/');
    this._cargarMuestras('voces', archivos.rumba.filter((f) => f.startsWith('voces/')).map((f) => f.slice(6)), 'audio/rumba/voces/');

    // Motores: uno para el jugador y dos posicionales para los que pasan cerca
    this.lazos = {};
    for (const [k, p] of Object.entries(PERFILES)) {
      this.lazos[k] = { lazo: sintetizarLazo(c, p), deArchivo: false };
      this._cargarLazo(k, p.archivo);
    }
    this.motor = new VozMotor(this, false);
    this.vecinos = [new VozMotor(this, true), new VozMotor(this, true)];

    // Caucho chillando y mar de fondo: ruido filtrado en bucle
    this.caucho = this._lazo('bandpass', 1350, 3.5);
    this.mar = this._lazo('lowpass', 480, 0.4);

    // Sirenas: tres voces que se asignan a las patrullas más cercanas
    this.sirenas = [0, 1, 2].map((i) => {
      const o = c.createOscillator(), lfo = c.createOscillator(), prof = this._gan(380), f = c.createBiquadFilter(), vol = this._gan(0), pan = this._pan(9, 1.3, 150);
      o.type = 'sawtooth';
      o.frequency.value = 940;
      lfo.type = 'triangle';
      lfo.frequency.value = 0.42 + i * 0.13;
      f.type = 'bandpass';
      f.frequency.value = 1250;
      f.Q.value = 0.8;
      lfo.connect(prof).connect(o.frequency);
      o.connect(f).connect(vol).connect(pan).connect(this.maestro);
      o.start();
      lfo.start();
      return { vol, pan };
    });

    this.rumbas = fiestas.map((f, i) => new Rumba(this, f, archivos.rumba, { vuelta: i }));
    informar(this.rumbas, archivos.rumba);
    this.corneticas = (this.puestos ?? []).map((p, i) => new Rumba(this, { pos: p, genero: 'cornetica', id: 'cornetica', ritmos: p.ritmos }, ((l) => (l.length ? l : archivos.rumba.filter((f) => f.startsWith(MIAS))))(archivos.rumba.filter((f) => f.startsWith('cornetica/'))), { volumen: 0.42, oir: 34, cerca: 2.6, vuelta: i + 1.5 }));
    // Los teléfonos exigen que cada pista y la voz arranquen dentro de un toque; las que estén lejos se pausan solas
    for (const r of [...this.rumbas, ...this.corneticas]) r.elemento?.play().catch(() => {});
    if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); }
    return c.resume();
  }

  /** Respuesta al impulso de una calle angosta: rebotes sueltos más una cola que se apaga. */
  _eco(dura, rebotes) {
    const c = this.ctx, n = Math.round(c.sampleRate * dura), b = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const d = b.getChannelData(k);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / c.sampleRate;
        lp += ((Math.random() * 2 - 1) * Math.exp(-t * 7) * Math.min(1, t * 40) - lp) * (0.55 - t * 0.35);
        d[i] = lp * 0.5;
      }
      for (const [t, v] of rebotes) {
        const i0 = Math.round((t + k * 0.006) * c.sampleRate);
        for (let i = 0; i < 260 && i0 + i < n; i++) d[i0 + i] += (Math.random() * 2 - 1) * v * Math.exp(-i / 60);
      }
    }
    return b;
  }

  /** Lee los archivos locales de una carpeta y los agrupa por la primera palabra del nombre (glock_1.wav → glock). */
  async _cargarMuestras(grupo, lista, carpeta) {
    await Promise.all(lista.map(async (f) => {
      try {
        const r = await fetch(`${import.meta.env.BASE_URL}${carpeta}${ruta(f)}`), b = await this.ctx.decodeAudioData(await r.arrayBuffer());
        (this.muestras[grupo][f.split('/').pop().toLowerCase().match(/^[a-zñáéíóú]+/)?.[0] ?? 'otro'] ??= []).push(b);
      } catch { console.info(`[${grupo}] No se pudo leer ${f}; se usa el sonido sintetizado.`); }
    }));
  }

  /** Toca una muestra local si la hay. Devuelve su duración, o 0 si no existe. */
  _muestra(grupo, nombre, dest, vol = 1) {
    const l = this.muestras[grupo][nombre];
    if (!l?.length) return 0;
    const s = this.ctx.createBufferSource(), g = this._gan(vol);
    s.buffer = l[Math.floor(Math.random() * l.length)];
    s.connect(g).connect(dest);
    s.start();
    return s.buffer.duration;
  }

  /** Cambia el motor sintetizado por la grabación de public/audio/motos/, si existe. */
  async _cargarLazo(perfil, nombre) {
    const archivo = archivos.motos.find((f) => f.replace(/\.\w+$/, '').toLowerCase() === nombre);
    if (!archivo) return;
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}audio/motos/${ruta(archivo)}`);
      this.lazos[perfil] = { lazo: await this.ctx.decodeAudioData(await r.arrayBuffer()), deArchivo: true };
    } catch {
      console.info(`[motores] No se pudo leer ${archivo}; se usa el motor sintetizado.`);
    }
  }

  _gan(v) { const g = this.ctx.createGain(); g.gain.value = v; return g; }

  _pan(ref, caida, max) {
    const p = this.ctx.createPanner();
    Object.assign(p, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: ref, rolloffFactor: caida, maxDistance: max });
    return p;
  }

  _ubicar(p, v) {
    if (p.positionX) { p.positionX.value = v.x; p.positionY.value = 1.5; p.positionZ.value = v.z; } else p.setPosition(v.x, 1.5, v.z);
  }

  _lazo(tipo, frec, q) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), vol = this._gan(0);
    s.buffer = this.ruido;
    s.loop = true;
    f.type = tipo;
    f.frequency.value = frec;
    f.Q.value = q;
    s.connect(f).connect(vol).connect(this.maestro);
    s.start();
    return { f, vol };
  }

  /** Compás en negras de una fiesta; sin audio usa el reloj del juego. */
  pulso(fiesta) {
    const r = this.ctx?.state === 'running' && this.rumbas.find((o) => o.fiesta === fiesta);
    return r ? r.pulso() : this.reloj * 1.6;
  }

  /** Vuelve a prender el sonido si el teléfono lo durmió (llamada, bloqueo de pantalla…). */
  despertar() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }

  silenciar() {
    this.mudo = !this.mudo;
    if (this.ctx) this.maestro.gain.setTargetAtTime(this.mudo ? 0 : 0.75, this.ctx.currentTime, 0.03);
    return this.mudo;
  }

  pausar(si) { if (this.ctx) { if (si) { [...this.rumbas, ...this.corneticas].forEach((r) => r.pausar()); speechSynthesis?.cancel(); this.ctx.suspend(); } else this.ctx.resume(); } }

  // ───────── Efectos sueltos ─────────
  _golpeRuido(dest, t, dur, vol, tipo, frec) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this._gan(0);
    s.buffer = this.ruido;
    f.type = tipo;
    f.frequency.value = frec;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(dest);
    s.start(t, Math.random());
    s.stop(t + dur);
  }

  _tono(dest, t, dur, vol, tipo, f0, f1 = f0, ataque = 0.004) {
    const o = this.ctx.createOscillator(), g = this._gan(0);
    o.type = tipo;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + ataque);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  _en(pos) { // salida posicional desechable
    const p = this._pan(8, 1.4, 120);
    this._ubicar(p, pos);
    p.connect(this.maestro);
    return p;
  }

  choque(pos, fuerza) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, k = clamp(fuerza / 18, 0.12, 1), d = this._en(pos);
    this._golpeRuido(d, t, 0.18 + k * 0.4, k * 1.3, 'lowpass', 900 + k * 2600);
    this._tono(d, t, 0.25, k, 'triangle', 130, 38);
    if (k > 0.4) this._golpeRuido(d, t + 0.05, 0.5, k * 0.4, 'highpass', 4200); // vidrios
  }

  /**
   * Disparo. Pistola tipo Glock 9 mm: golpe seco, chasquido de la corredera y eco corto de la calle.
   * Con archivos glock*.wav o fusil*.wav en public/audio/armas/ suenan esos. mio: lo disparó el jugador.
   */
  disparo(pos, fusil, mio = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this._en(pos), v = fusil ? 1.25 : 1, eco = this._gan(mio ? 0.85 : 0.5);
    d.connect(eco).connect(this.calle);
    if (this._muestra('armas', fusil ? 'fusil' : 'glock', d, 1.3)) return;
    if (!fusil) {
      const k = 0.94 + Math.random() * 0.12; // ningún tiro suena igual al otro
      this._golpeRuido(d, t, 0.018, 2.4, 'highpass', 3200 * k); // la onda: seca y muy corta
      this._golpeRuido(d, t, 0.075, 1.9, 'bandpass', 1150 * k);
      this._golpeRuido(d, t + 0.002, 0.12, 1.2, 'lowpass', 620 * k);
      this._tono(d, t, 0.09, 1.25, 'triangle', 235 * k, 62, 0.001);
      this._tono(d, t, 0.05, 0.5, 'square', 540 * k, 130, 0.001);
      // Corredera: atrás y adelante
      for (const [s, f, q] of [[0.034, 3900, 0.34], [0.071, 2900, 0.42]]) { this._golpeRuido(d, t + s, 0.022, q * (mio ? 1 : 0.5), 'bandpass', f); this._tono(d, t + s, 0.02, q * 0.2, 'square', f * 0.62); }
      if (mio) for (const [s, f] of [[0.42, 5200], [0.5, 6100], [0.55, 5600]]) this._tono(d, t + s + Math.random() * 0.03, 0.05, 0.05, 'sine', f); // casquillo en el piso
      return;
    }
    this._golpeRuido(d, t, 0.05, 1.5 * v, 'highpass', fusil ? 2400 : 1700);
    this._golpeRuido(d, t, fusil ? 0.2 : 0.15, 1.3 * v, 'lowpass', fusil ? 1500 : 1100);
    this._tono(d, t, 0.13, 0.9 * v, 'triangle', fusil ? 210 : 170, 45);
    this._golpeRuido(d, t + 0.13, 0.4, 0.22, 'bandpass', 620);
  }

  /** Manejo del arma: sacar, guardar, recarga y gatillo en seco. */
  arma(que) {
    if (!this.ctx || this._muestra('armas', que, this.maestro, 0.9)) return;
    const t = this.ctx.currentTime, d = this.maestro, clic = (s, f, v) => { this._golpeRuido(d, t + s, 0.03, v, 'bandpass', f); this._tono(d, t + s, 0.025, v * 0.25, 'square', f * 0.5); };
    if (que === 'seco') clic(0, 3400, 0.4);
    else if (que === 'recarga') { clic(0.08, 2100, 0.4); clic(0.55, 1500, 0.55); clic(0.88, 2700, 0.5); clic(0.97, 3600, 0.6); }
    else { this._golpeRuido(d, t, 0.12, 0.14, 'lowpass', 1500); if (que === 'sacar') { clic(0.14, 2600, 0.42); clic(0.21, 3500, 0.5); } }
  }

  // ───────── Vida diaria ─────────
  destapar() { if (this.ctx) { const t = this.ctx.currentTime, d = this.maestro; this._golpeRuido(d, t, 0.03, 0.5, 'bandpass', 3600); this._golpeRuido(d, t + 0.02, 0.35, 0.16, 'highpass', 5200); for (const s of [0.6, 0.85, 1.1]) this._tono(d, t + s, 0.1, 0.14, 'sine', 190, 320); } }
  mordisco() { if (this.ctx) for (const s of [0.25, 0.55, 0.8]) this._golpeRuido(this.maestro, this.ctx.currentTime + s, 0.06, 0.25, 'bandpass', 1300 + Math.random() * 600); }
  caja() { if (this.ctx) { const t = this.ctx.currentTime; this._tono(this.maestro, t, 0.08, 0.12, 'square', 1320); this._tono(this.maestro, t + 0.08, 0.3, 0.14, 'triangle', 1980); } }
  hojas(pos) { if (this.ctx) { const d = this._en(pos); for (let i = 0; i < 5; i++) this._golpeRuido(d, this.ctx.currentTime + i * 0.13, 0.16, 0.3, 'highpass', 2600); } }
  golpe(pos, f = 1) { if (this.ctx) { const t = this.ctx.currentTime, d = this._en(pos); this._tono(d, t, 0.11, clamp(f, 0.05, 1) * 0.8, 'sine', 170, 82); this._golpeRuido(d, t, 0.04, clamp(f, 0.05, 1) * 0.35, 'bandpass', 900); } }
  aro(pos) { if (this.ctx) { const t = this.ctx.currentTime, d = this._en(pos); this._tono(d, t, 0.3, 0.3, 'triangle', 620); this._tono(d, t, 0.2, 0.18, 'triangle', 1130); } }
  malla(pos) { if (this.ctx) this._golpeRuido(this._en(pos), this.ctx.currentTime, 0.22, 0.55, 'bandpass', 2400); }
  carta() { if (this.ctx) this._golpeRuido(this.maestro, this.ctx.currentTime, 0.05, 0.4, 'bandpass', 2200); }
  aire(pos) { if (this.ctx) this._golpeRuido(this._en(pos), this.ctx.currentTime, 0.7, 0.5, 'highpass', 3000); } // frenos del autobús

  /** Bala contra lata. */
  impacto(pos) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this._en(pos);
    this._golpeRuido(d, t, 0.06, 0.7, 'bandpass', 3100);
    this._tono(d, t, 0.16, 0.3, 'square', 1500, 520);
  }

  /** Pitazo de la voz de alto. */
  alto(pos) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this._en(pos);
    for (const [i, l] of [[0, 0.14], [0.2, 0.42]]) { this._tono(d, t + i, l, 0.35, 'square', 2350, 2280, 0.01); this._tono(d, t + i, l, 0.3, 'sine', 2420, 2360, 0.01); }
  }

  corneta(pos, moto) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this._en(pos);
    for (const f of moto ? [640, 652] : [392, 494]) this._tono(d, t, 0.42, 0.3, 'square', f, f, 0.015);
  }

  aviso(bien) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    (bien ? [67, 71, 74] : [62, 58]).forEach((n, i) => this._tono(this.maestro, t + i * 0.09, 0.22, 0.16, 'triangle', hz(n)));
  }

  puerta() { if (this.ctx) this._golpeRuido(this.maestro, this.ctx.currentTime, 0.09, 0.4, 'lowpass', 700); }

  // ───────── Por cuadro ─────────
  actualizar(dt, { jugador, camYaw, vehiculos, patrullas }) {
    this.reloj += dt;
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const t = c.currentTime, J = jugador.pos, L = c.listener, fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    if (L.positionX) {
      L.positionX.value = J.x; L.positionY.value = 1.6; L.positionZ.value = J.z;
      L.forwardX.value = fx; L.forwardY.value = 0; L.forwardZ.value = fz;
    } else { L.setPosition(J.x, 1.6, J.z); L.setOrientation(fx, 0, fz, 0, 1, 0); }
    const ir = (p, v, k = 0.06) => p.setTargetAtTime(v, t, k);

    const v = jugador.vehiculo;
    this.motor.seguir(v);
    ir(this.caucho.vol.gain, !v ? 0 : Math.max(v.derrapando * 0.3, v.ctrl.mano && (v.rapidez > 5 || v.ctrl.gas > 0) ? 0.16 : 0));
    if (v) ir(this.caucho.f.frequency, 1100 + v.rapidez * 25);
    this._vecinos(vehiculos, J);
    ir(this.mar.vol.gain, clamp(1 - (J.z + 122) / 75, 0.03, 1) * (0.1 + 0.05 * Math.sin(t * 0.7)), 0.3);

    const cerca = patrullas.filter((p) => !p.retira).sort((a, b) => (a.d ?? 99) - (b.d ?? 99));
    this.sirenas.forEach((s, i) => {
      ir(s.vol.gain, cerca[i] ? 0.34 : 0, 0.12);
      if (cerca[i]) this._ubicar(s.pan, cerca[i].v.pos);
    });

    for (const r of [...this.rumbas, ...this.corneticas]) r.actualizar(J);
  }

  /** Los dos vehículos ajenos más cercanos también se oyen; cada voz se queda con el suyo mientras siga cerca. */
  _vecinos(vehiculos, J) {
    const dist = (v) => Math.hypot(v.pos.x - J.x, v.pos.z - J.z);
    const lista = vehiculos.lista.filter((v) => (v.conductor === 'npc' || v.conductor === 'policia') && dist(v) < 45).sort((a, b) => dist(a) - dist(b)).slice(0, 2);
    for (const voz of this.vecinos) if (!lista.includes(voz.v)) voz.v = null;
    for (const v of lista) {
      if (this.vecinos.some((voz) => voz.v === v)) continue;
      const libre = this.vecinos.find((voz) => !voz.v);
      if (libre) libre.v = v;
    }
    for (const voz of this.vecinos) voz.seguir(voz.v, 0.8);
  }
}
