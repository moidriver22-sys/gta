import archivos from 'virtual:archivos';
import { clamp } from './utils.js';
import { PERFILES, VozMotor, sintetizarLazo } from './motores.js';
import { Rumba, informar, ruta, MIAS } from './rumba.js';
import { MINITECAS } from './minitecas.js';
import { fabricar } from './sonidos.js';

const hz = (n) => 440 * 2 ** ((n - 69) / 12);

/** Todo el sonido del juego. Se sintetiza con Web Audio API; motores y rumbas aceptan archivos locales. */
export class Audio {
  constructor() {
    this.ctx = null;
    this.mudo = false;
    this.rumbas = [];
    this.corneticas = [];
    this.reloj = 0;
    this.pend = 0; // s desde el último ajuste de volúmenes y posiciones
    this.vivos = 0; // sonidos sueltos sonando ahora
    this.ligero = false; // en el teléfono, menos voces a la vez
    this.salidas = [];
    this.nSal = 0;
    this.ajenos = []; // vehículos de otros jugadores: también se oyen
    this.enSala = false; // con gente en la sala, la pausa no corta las voces
    this.pausado = this.charla = false;
    this.sesion = 'playback';
  }

  /** Llamar desde un gesto del usuario (los navegadores lo exigen). */
  iniciar(fiestas, celular) {
    if (this.ctx) return this.ctx.resume();
    // En iPhone: que suene aunque esté activado el modo silencio, como cualquier juego
    this.usarMicro(this.sesion !== 'playback');
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return undefined;
    const c = this.ctx = new AC();
    this.maestro = c.createGain();
    this.maestro.gain.value = 0.75;
    const comp = c.createDynamicsCompressor();
    this.maestro.connect(comp).connect(c.destination);
    this.voces = this._gan(1.25); // los demás jugadores: aparte, para poder bajar el juego sin bajarlos a ellos
    this.voces.connect(c.destination);

    // Todo lo de la calle pasa por aquí: dentro de una casa se oye apagado, como detrás de la pared
    this.afuera = this._gan(1);
    this.pared = c.createBiquadFilter();
    this.pared.type = 'lowpass';
    this.pared.frequency.value = 20000;
    this.afuera.connect(this.pared).connect(this.maestro);

    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.ruido = n;

    // La calle devuelve los tiros: rebote en las paredes de enfrente y una cola corta
    this.calle = c.createConvolver();
    this.calle.buffer = this._eco(0.95, [[0.045, 0.5], [0.09, 0.34], [0.17, 0.2]]);
    this.calle.connect(this.afuera);
    this.muestras = { armas: {}, voces: {} };
    this.banco = {}; // tiros, recargas, impactos y sirenas ya calculados (sonidos.js)
    fabricar(c, (k, l) => { this.banco[k] = l; if (k.startsWith('sirena')) this._montarSirena(k, l[0]); });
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
    this.mar = this._lazo('lowpass', 480, 0.4, this.afuera);
    this._fondo();

    // Sirenas: voces que se asignan a las patrullas más cercanas. Lejos ululan; encima de ti, la corta
    this.sirenas = Array.from({ length: this.ligero ? 2 : 3 }, () => {
      const pan = this._pan(9, 1.3, 150), filtro = c.createBiquadFilter();
      filtro.type = 'lowpass';
      filtro.frequency.value = 5000;
      filtro.connect(pan).connect(this.afuera);
      return { pan, filtro, fuentes: {}, corta: false };
    });

    this.rumbas = fiestas.map((f, i) => new Rumba(this, f, archivos.rumba, { vuelta: i }));
    this.celular = new Rumba(this, celular, archivos.rumba, { volumen: 0.34, vuelta: 3, encima: true });
    informar(MINITECAS, archivos.rumba);
    // Corneticas de los vecinos: lo de su carpeta o los temas propios; la de Rancho Grande se queda con el vallenato
    this.corneticas = (this.puestos ?? []).map((p, i) => new Rumba(this, { pos: p, ritmos: p.ritmos, carpetas: p.ritmos[0] === 'vallenato' ? ['cornetica/', 'vallenato/', MIAS] : ['cornetica/', MIAS] }, archivos.rumba, { volumen: 0.42, oir: 34, cerca: 2.6, vuelta: i + 0.5 }));
    this.musica = [...this.rumbas, ...this.corneticas, this.celular];
    // Los teléfonos exigen que cada pista y la voz arranquen dentro de un toque; las que estén lejos se pausan solas
    for (const r of this.musica) r.tocar();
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

  _montarSirena(k, buffer) {
    this.sirenas.forEach((s, i) => {
      const f = this.ctx.createBufferSource(), vol = this._gan(0);
      f.buffer = buffer;
      f.loop = true;
      f.connect(vol).connect(s.filtro);
      f.start(0, i * 0.7 % buffer.duration);
      s.fuentes[k] = { f, vol, ritmo: 1 + i * 0.03 };
    });
  }

  /** Un sonido del banco: una fuente y un volumen. Devuelve false si todavía no está listo o no cabe. */
  _toca(nombre, dest, vol = 1, ritmo = 1, espera = 0) {
    const l = this.banco?.[nombre];
    if (!l || this.lleno) return false;
    const s = this.ctx.createBufferSource(), g = this._gan(vol);
    s.buffer = l[Math.floor(Math.random() * l.length)];
    s.playbackRate.value = ritmo;
    s.connect(g).connect(dest);
    this._soltar(s, g);
    s.start(this.ctx.currentTime + espera);
    return true;
  }

  /** m entre un punto y quien oye. */
  _lejos(pos) { return this.oye ? Math.hypot(pos.x - this.oye.x, pos.z - this.oye.z) : 0; }

  /** Al terminar un sonido suelto se desconecta todo lo que usó: Safari no siempre lo recoge solo. */
  _soltar(fuente, ...nodos) {
    this.vivos++;
    fuente.onended = () => { this.vivos--; fuente.disconnect(); for (const n of nodos) n.disconnect(); };
  }

  /** ¿Cabe otro sonido? Con demasiados a la vez el teléfono chasquea; el que sobra no se nota. */
  get lleno() { return this.vivos >= (this.ligero ? 44 : 120); }

  /** Lleva un parámetro a `v` sin repetir órdenes: cada una queda anotada en la línea de tiempo del parámetro. */
  _ir(p, v, k) {
    const a = p.previo;
    if (a !== undefined && Math.abs(v - a) <= Math.abs(a) * 0.012 && !(v === 0 && a !== 0)) return;
    p.previo = v;
    p.setTargetAtTime(v, this.ctx.currentTime, k);
  }

  /** Toca una muestra local si la hay. Devuelve su duración, o 0 si no existe. */
  _muestra(grupo, nombre, dest, vol = 1) {
    const l = this.muestras[grupo][nombre];
    if (!l?.length) return 0;
    const s = this.ctx.createBufferSource(), g = this._gan(vol);
    s.buffer = l[Math.floor(Math.random() * l.length)];
    s.connect(g).connect(dest);
    this._soltar(s, g);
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

  /** Fondos fijos de cada ambiente. Son pocos nodos y siempre los mismos: en el teléfono no se acumulan. */
  _fondo() {
    const c = this.ctx, osc = (tipo, f) => { const o = c.createOscillator(); o.type = tipo; o.frequency.value = f; o.start(); return o; };
    this.brisa = this._lazo('bandpass', 420, 0.5, this.afuera);
    this.orilla = this._lazo('bandpass', 1500, 0.5, this.afuera); // la espuma, encima del rumor del mar
    this.murmullo = this._lazo('bandpass', 720, 1.2, this.afuera); // gente hablando a la vez
    this.ventilador = this._lazo('lowpass', 260, 0.6);
    // Grillos: un pito agudo picado por dos ondas
    const trino = this._gan(0.5), pausa = this._gan(0.5), pica = this._gan(0.5), corta = this._gan(0.5);
    this.grillos = this._gan(0);
    osc('square', 21).connect(pica).connect(trino.gain);
    osc('sine', 0.9).connect(corta).connect(pausa.gain);
    osc('sine', 4350).connect(trino).connect(pausa).connect(this.grillos).connect(this.afuera);
    this.nevera = this._gan(0); // zumbido de la nevera
    osc('triangle', 119).connect(this.nevera).connect(this.maestro);
    this.suelto = 3;
    this.andado = 0;
  }

  _lazo(tipo, frec, q, salida = this.maestro) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), vol = this._gan(0);
    s.buffer = this.ruido;
    s.loop = true;
    f.type = tipo;
    f.frequency.value = frec;
    f.Q.value = q;
    s.connect(f).connect(vol).connect(salida);
    s.start(0, Math.random());
    return { f, vol };
  }

  /** El reproductor de una rumba o del celular; nada si el sonido no ha arrancado. */
  rumbaDe(fiesta) { return this.musica?.find((r) => r.fiesta === fiesta); }

  /** Compás en negras de una fiesta; sin audio usa el reloj del juego. */
  pulso(fiesta) {
    const r = this.ctx?.state === 'running' && this.rumbas.find((o) => o.fiesta === fiesta);
    return r ? r.pulso() : this.reloj * 1.6;
  }

  /** Vuelve a prender el sonido si el teléfono lo durmió (llamada, bloqueo de pantalla…). */
  despertar() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }

  silenciar() {
    this.mudo = !this.mudo;
    this._nivel();
    return this.mudo;
  }

  /** Volumen general: baja mientras alguien habla, para que se entienda y la música no se cuele por el micrófono. */
  _nivel(k = 0.03) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.maestro.gain.setTargetAtTime(this.mudo || this.pausado ? 0 : this.charla ? 0.34 : 0.75, t, k);
    this.voces.gain.setTargetAtTime(this.mudo ? 0 : 1.25, t, 0.03);
  }

  charlar(si) { if (this.charla !== si) { this.charla = si; this._nivel(si ? 0.08 : 0.4); } }

  /** iPhone: con el micrófono prendido el sonido tiene que ir en modo llamada; si no, Safari no deja grabar. */
  usarMicro(si) { this.sesion = si ? 'play-and-record' : 'playback'; if (navigator.audioSession) try { navigator.audioSession.type = this.sesion; } catch { /* Safari viejo */ } }

  pausar(si) {
    this.pausado = si;
    if (!this.ctx) return;
    this._nivel();
    if (!si) { this.ctx.resume(); return; }
    this.musica.forEach((r) => r.pausar());
    window.speechSynthesis?.cancel();
    if (!this.enSala) this.ctx.suspend();
  }

  // ───────── Efectos sueltos ─────────
  _golpeRuido(dest, t, dur, vol, tipo, frec) {
    if (this.lleno) return;
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this._gan(0);
    s.buffer = this.ruido;
    f.type = tipo;
    f.frequency.value = frec;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(dest);
    this._soltar(s, f, g);
    s.start(t, Math.random());
    s.stop(t + dur);
  }

  _tono(dest, t, dur, vol, tipo, f0, f1 = f0, ataque = 0.004) {
    if (this.lleno) return;
    const o = this.ctx.createOscillator(), g = this._gan(0);
    o.type = tipo;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + ataque);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(dest);
    this._soltar(o, g);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** Salida posicional para un sonido suelto. Son unas pocas que se turnan; `eco` la manda también al rebote de la calle. */
  _en(pos, eco = 0) {
    const i = this.nSal = (this.nSal + 1) % (this.ligero ? 8 : 16);
    let s = this.salidas[i];
    if (!s) {
      s = this.salidas[i] = { pan: this._pan(8, 1.4, 120), eco: this._gan(0) };
      s.pan.connect(this.afuera);
      s.pan.connect(s.eco).connect(this.calle);
    }
    s.eco.gain.value = eco;
    this._ubicar(s.pan, pos);
    return s.pan;
  }

  choque(pos, fuerza) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, k = clamp(fuerza / 18, 0.12, 1), d = this._en(pos);
    this._golpeRuido(d, t, 0.18 + k * 0.4, k * 1.3, 'lowpass', 900 + k * 2600);
    this._tono(d, t, 0.25, k, 'triangle', 130, 38);
    if (k > 0.4) this._golpeRuido(d, t + 0.05, 0.5, k * 0.4, 'highpass', 4200); // vidrios
  }

  /**
   * Un tiro de `que` (ver arsenal.js). De cerca trae el golpe, el mecanismo y el rebote de la calle; a dos cuadras,
   * solo el retumbo, y llega más tarde. Con archivos glock*.wav, uzi*.wav… en public/audio/armas/ suenan esos.
   */
  disparo(pos, que = 'glock', mio = false) {
    if (!this.ctx) return;
    const l = mio ? 0 : this._lejos(pos);
    if (l > 170) return;
    const d = this._en(pos, mio ? 0.7 : this.ligero ? 0 : 0.4), k = 0.95 + Math.random() * 0.1, tarda = Math.min(0.4, l / 343);
    if (this._muestra('armas', que, d, 1.3)) return;
    if (l > 48) { this._toca(`${que}_lejos`, d, 2.6, k, tarda); return; }
    if (this._toca(que, d, mio ? 1.5 : 1.9, k, tarda)) { if (mio && !this.ligero && que !== 'revolver') this._toca('casquillo', this.maestro, 0.07, k, 0.42 + Math.random() * 0.1); return; }
    if (this.banco?.[que]) return; // está listo, pero ya hay demasiados sonando
    const t = this.ctx.currentTime; // el banco todavía se está armando
    this._golpeRuido(d, t, 0.09, 1.9, 'bandpass', 1150 * k);
    this._tono(d, t, 0.09, 1.2, 'triangle', 220 * k, 60, 0.001);
  }

  /** Manejo del arma: sacar, guardar, gatillo en seco y la recarga de cada una. */
  arma(que, cual = 'glock') {
    if (!this.ctx || this._muestra('armas', que, this.maestro, 0.9)) return;
    this._toca(que === 'recarga' ? `recarga_${cual}` : que, this.maestro, 0.5);
  }

  /** Una bala que pasó cerca de la cabeza. */
  silbido(pos) { if (this.ctx) this._toca('silbido', this._en(pos), 1.2, 0.85 + Math.random() * 0.4); }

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

  /** Lata raspando contra pared u otro carro. */
  roce(pos, fuerza) {
    if (!this.ctx || this.ctx.currentTime < (this.proximoRoce ?? 0)) return;
    const t = this.ctx.currentTime, d = this._en(pos), k = clamp(fuerza / 20, 0.15, 0.6);
    this.proximoRoce = t + 0.09;
    this._golpeRuido(d, t, 0.16, k, 'bandpass', 2300 + Math.random() * 1400);
    this._tono(d, t, 0.12, k * 0.12, 'sawtooth', 720 + Math.random() * 300);
  }

  /** Una pisada según el piso. */
  _paso(piso, v) {
    const [tipo, frec, dura, vol] = { asfalto: ['bandpass', 1700, 0.05, 0.13], acera: ['bandpass', 2100, 0.045, 0.13], tierra: ['bandpass', 850, 0.08, 0.17], pasto: ['highpass', 2600, 0.09, 0.08], arena: ['lowpass', 900, 0.12, 0.2], casa: ['lowpass', 620, 0.06, 0.22] }[piso] ?? ['bandpass', 1700, 0.05, 0.13];
    this._golpeRuido(this.maestro, this.ctx.currentTime, dura, vol * v, tipo, frec * (0.88 + Math.random() * 0.24));
  }

  /** Sonidos sueltos del ambiente, puestos en algún punto alrededor. */
  _suelto(zona, hora, J) {
    const t = this.ctx.currentTime, a = Math.random() * 6.283, l = 16 + Math.random() * 20, d = zona === 'casa' ? this.maestro : this._en({ x: J.x + Math.cos(a) * l, z: J.z + Math.sin(a) * l });
    const noche = hora < 5 || hora > 19, r = Math.random();
    const perro = () => { for (let i = 0, n = 2 + Math.floor(Math.random() * 3); i < n; i++) { const s = t + i * (0.24 + Math.random() * 0.1); this._tono(d, s, 0.13, 0.34, 'sawtooth', 430, 210, 0.01); this._golpeRuido(d, s, 0.08, 0.3, 'bandpass', 900); } };
    if (zona === 'casa') { // un plato, o la olla de presión
      if (r < 0.6) this._tono(d, t, 0.18, 0.035, 'triangle', 2100 + Math.random() * 900); else for (let i = 0; i < 5; i++) this._golpeRuido(d, t + i * 0.22, 0.14, 0.035, 'highpass', 5200);
    } else if (zona === 'malecon' && !noche) { // gaviotas
      for (let i = 0; i < 3; i++) this._tono(d, t + i * 0.34, 0.28, 0.2, 'triangle', 1650 + Math.random() * 200, 980, 0.03);
    } else if (hora > 4.6 && hora < 7.2 && r < 0.6) { // gallo
      for (const [s, f0, f1, q] of [[0, 620, 780, 0.16], [0.2, 780, 800, 0.16], [0.4, 860, 1040, 0.3], [0.74, 1040, 560, 0.7]]) this._tono(d, t + s, q, 0.26, 'sawtooth', f0, f1, 0.02);
    } else if (noche) perro();
    else if (hora > 14 && hora < 18.5 && r < 0.25) { for (let i = 0; i < 6; i++) this._tono(d, t + i * 0.3, 0.26, 0.13, 'sine', i % 2 ? 1760 : 2093); } // la campana del heladero
    else if (r < 0.35) perro();
    else for (let i = 0, f = 2500 + Math.random() * 1200; i < 4; i++) this._tono(d, t + i * 0.13, 0.09, 0.12, 'sine', f, f * 1.3, 0.01); // pajaritos
  }

  /** Mezcla el fondo según dónde está el jugador y qué hora es. Los cambios entran suaves, sin cortes. */
  _ambiente(dt, { jugador, J, adentro, ciclo, fiestas, gente, piso }) {
    const t = this.ctx.currentTime, ir = (p, v, k = 0.5) => this._ir(p, v, k), casa = !!adentro, N = ciclo.noche;
    const mar = clamp(1 - (J.z + 122) / 75, 0.03, 1), ola = 0.5 + 0.5 * Math.sin(t * 0.62) * Math.sin(t * 0.23 + 1), rumba = fiestas.reduce((m, f) => (f.suena ? Math.max(m, f.animo * clamp(1 - Math.hypot(J.x - f.pos.x, J.z - f.pos.z) / 26, 0, 1)) : m), 0);
    this.zona = casa ? 'casa' : rumba > 0.25 ? 'rumba' : J.z < -108 ? 'malecon' : 'calle';
    ir(this.pared.frequency, casa ? 480 : 20000, casa ? 0.12 : 0.3);
    ir(this.afuera.gain, casa ? 0.5 : 1, 0.2);
    ir(this.mar.vol.gain, mar * (0.08 + 0.07 * ola), 0.3);
    ir(this.orilla.vol.gain, clamp((-122 - J.z) / 26, 0, 1) * 0.055 * ola ** 2, 0.4);
    ir(this.brisa.vol.gain, (0.012 + 0.03 * mar) * (0.7 + 0.5 * Math.sin(t * 0.31)) * (1 - rumba));
    ir(this.murmullo.vol.gain, 0.055 * rumba * (0.75 + 0.25 * Math.sin(t * 3.1)) + 0.008 * clamp(gente / 6, 0, 1) * (1 - rumba));
    ir(this.grillos.gain, casa ? N * 0.01 : N * 0.022 * (1 - rumba) * (1 - mar * 0.8));
    ir(this.ventilador.vol.gain, casa && adentro.ventilador !== false ? 0.075 : 0);
    ir(this.nevera.gain, casa ? 0.013 : 0);
    if ((this.suelto -= dt) <= 0) { this.suelto = (this.ligero ? 9 : 5) + Math.random() * 8; if (rumba < 0.3) this._suelto(this.zona, ciclo.hora, J); }
    if (jugador.vehiculo || jugador.salva || jugador.enSuelo > 0.1) return;
    const v = Math.hypot(jugador.vel.x, jugador.vel.z);
    this.andado = v < 0.4 ? 0.5 : this.andado + v * dt;
    if (this.andado > (v < 3.2 ? 0.78 : 1.45)) { this.andado = 0; this._paso(casa ? 'casa' : piso, jugador.agachado ? 0.25 : v > 4 ? 1 : 0.6); }
  }

  /** Bala contra 'lata', 'pared' o 'cuerpo'. */
  impacto(pos, que = 'lata') { if (this.ctx && this._lejos(pos) < 60) this._toca(que, this._en(pos), que === 'cuerpo' ? 1.2 : 0.8, 0.9 + Math.random() * 0.25); }

  /** Pitazo de la voz de alto. */
  alto(pos) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this._en(pos);
    for (const [i, l] of [[0, 0.14], [0.2, 0.42]]) { this._tono(d, t + i, l, 0.35, 'square', 2350, 2280, 0.01); this._tono(d, t + i, l, 0.3, 'sine', 2420, 2360, 0.01); }
  }

  /** La alarma de un golpe: dos tonos que se repiten mientras suene, desde el sitio. */
  _alarma(dt, pos) {
    if ((this.pendAlarma = (this.pendAlarma ?? 0) - dt) > 0) return;
    this.pendAlarma = 0.5;
    this._toca('alarma', this._en(pos, this.ligero ? 0 : 0.4), 0.9);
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
  actualizar(dt, { jugador, camYaw, vehiculos, patrullas, ambiente, alarma }) {
    this.reloj += dt;
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.pausado) return;
    // Los volúmenes ya entran suaves: ajustarlos 30 veces por segundo (20 en el teléfono) suena igual que en cada cuadro
    if ((this.pend += dt) < (this.ligero ? 0.048 : 0.031)) return;
    dt = this.pend;
    this.pend = 0;
    const J = this.oye = jugador.pos, L = c.listener, fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    if (L.positionX) {
      L.positionX.value = J.x; L.positionY.value = 1.6; L.positionZ.value = J.z;
      L.forwardX.value = fx; L.forwardY.value = 0; L.forwardZ.value = fz;
    } else { L.setPosition(J.x, 1.6, J.z); L.setOrientation(fx, 0, fz, 0, 1, 0); }
    const ir = (p, v, k = 0.06) => this._ir(p, v, k);

    if (alarma) this._alarma(dt, alarma);
    const v = jugador.vehiculo;
    this.motor.seguir(v);
    ir(this.caucho.vol.gain, !v ? 0 : Math.max(v.derrapando * 0.3, v.ctrl.mano && (v.rapidez > 5 || v.ctrl.gas > 0) ? 0.16 : 0));
    if (v) ir(this.caucho.f.frequency, 1100 + v.rapidez * 25);
    this.miVel = v ? v.vel : jugador.vel;
    this._vecinos(vehiculos, J);
    if (ambiente) this._ambiente(dt, { J, ...ambiente });

    const cerca = patrullas.filter((p) => !p.retira).sort((a, b) => this._lejos(a.v.pos) - this._lejos(b.v.pos));
    const vj = v ? v.vel : jugador.vel;
    this.sirenas.forEach((s, i) => {
      const p = cerca[i], larga = s.fuentes.sirena_larga, corta = s.fuentes.sirena_corta;
      if (!larga || !corta) return;
      const l = p ? this._lejos(p.v.pos) : 99;
      if (p) s.corta = l < (s.corta ? 30 : 22);
      ir(larga.vol.gain, p && !s.corta ? 0.4 : 0, 0.12);
      ir(corta.vol.gain, p && s.corta ? 0.3 : 0, 0.12);
      if (!p) return;
      this._ubicar(s.pan, p.v.pos);
      ir(s.filtro.frequency, l > 60 ? 1500 : 5000, 0.3); // de lejos llega apagada
      const D = this._doppler(p.v, J, vj);
      ir(larga.f.playbackRate, larga.ritmo * D, 0.08);
      ir(corta.f.playbackRate, corta.ritmo * D, 0.08);
    });

    // Cada canción que suena es un MP3 descomprimiéndose: en el teléfono, solo las dos más cercanas
    let a = Infinity, b = Infinity;
    if (this.ligero) for (const r of this.musica) { const d = r.lejos(J); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    for (const r of this.musica) r.actualizar(J, !this.ligero || r.lejos(J) <= b);
  }

  /** Los dos vehículos ajenos más cercanos también se oyen; cada voz se queda con el suyo mientras siga cerca. */
  _vecinos(vehiculos, J) {
    const dist = (v) => Math.hypot(v.pos.x - J.x, v.pos.z - J.z);
    const lista = (this.ajenos.length ? [...vehiculos.lista, ...this.ajenos] : vehiculos.lista).filter((v) => (v.conductor === 'npc' || v.conductor === 'policia' || v.conductor === 'rival') && dist(v) < 45).sort((a, b) => dist(a) - dist(b)).slice(0, 2);
    for (const voz of this.vecinos) if (!lista.includes(voz.v)) voz.v = null;
    for (const v of lista) {
      if (this.vecinos.some((voz) => voz.v === v)) continue;
      const libre = this.vecinos.find((voz) => !voz.v);
      if (libre) libre.v = v;
    }
    for (const voz of this.vecinos) voz.seguir(voz.v, 0.8, voz.v ? this._doppler(voz.v, J, this.miVel) : 1);
  }

  /** Lo que viene suena más agudo y lo que se va, más grave. */
  _doppler(v, J, vj) {
    const dx = v.pos.x - J.x, dz = v.pos.z - J.z, d = Math.hypot(dx, dz) || 1;
    return 343 / (343 + clamp(((v.vel.x - (vj?.x ?? 0)) * dx + (v.vel.z - (vj?.z ?? 0)) * dz) / d, -45, 45));
  }
}
