import { clamp } from './utils.js';
import { recordar } from './calidad.js';
import { mismoCombo } from './remotos.js';

/**
 * Voz entre los jugadores de la sala. multiplayer.js arma la conexión (RTCPeerConnection) con cada persona y deja
 * un puesto de audio reservado; aquí se abre el micrófono, se decide a quién le llega y se le pone volumen a cada voz.
 */
const CERCA = 4, ALCANCE = 38; // m: hasta CERCA se oye completo; en ALCANCE ya no llega
const AUDIO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
const HABLA = 0.014; // nivel desde el que cuenta como hablar
const leer = (k, si, no) => { try { return localStorage.getItem(k) === si ? si : no; } catch { return no; } };

/** Por qué no abrió el micrófono, con lo que hay que hacer. */
function motivo(e) {
  const iphone = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), n = e?.name;
  if (n === 'NotAllowedError' || n === 'SecurityError') {
    return iphone ? 'Micrófono bloqueado. Ajustes del iPhone, Safari, Micrófono: Permitir. Luego recarga'
      : /Android/i.test(navigator.userAgent) ? 'Micrófono bloqueado. Toca el ícono junto a la dirección, Permisos, Micrófono: Permitir'
        : 'Micrófono bloqueado. Permítelo en el ícono junto a la dirección de la página';
  }
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'No se encontró ningún micrófono';
  if (n === 'NotReadableError' || n === 'AbortError') return 'Otra aplicación está usando el micrófono (¿una llamada?). Ciérrala y prueba otra vez';
  if (n === 'SinSoporte') return iphone ? 'Aquí no se puede usar el micrófono. Abre el enlace en Safari' : 'Aquí no se puede usar el micrófono. Abre el enlace en Chrome';
  return 'No se pudo abrir el micrófono. Prueba otra vez';
}

export class Voz {
  /** al: { cambio(), aviso(texto, tipo) } */
  constructor(audio, al) {
    this.audio = audio;
    this.al = al;
    this.estado = 'apagado'; // apagado | pidiendo | listo
    this.modo = leer('santacruz.voz.modo', 'banda', 'cerca'); // quién me oye
    this.forma = leer('santacruz.voz.forma', 'abierto', 'mantener');
    this.mudo = false; // solo con el micrófono abierto
    this.dedo = this.tecla = false; // lo que mantiene apretado para hablar
    this.hablando = false;
    this.cola = this.calla = this.pend = 0;
    document.addEventListener('visibilitychange', () => { // con el juego tapado no se manda ni se oye nada
      if (document.hidden) { this.dedo = this.tecla = false; this._abrir(); if (audio.enSala) audio.ctx?.suspend(); } else if (audio.enSala) audio.despertar();
    });
  }

  get listo() { return this.estado === 'listo'; }
  /** ¿Está saliendo mi voz en este momento? */
  get transmite() { return this.listo && !document.hidden && (this.forma === 'mantener' ? this.dedo || this.tecla || this.cola > 0 : !this.mudo); }

  /** Pide el micrófono. Tiene que venir de un toque. */
  async activar() {
    if (this.estado !== 'apagado') return;
    const turno = this.turno = {};
    this._poner('pidiendo');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'SinSoporte' });
      this.audio.usarMicro(true);
      const flujo = await navigator.mediaDevices.getUserMedia({ audio: AUDIO }).catch((e) => { if (e.name === 'OverconstrainedError') return navigator.mediaDevices.getUserMedia({ audio: true }); throw e; });
      if (this.turno !== turno) { for (const t of flujo.getTracks()) t.stop(); return; }
      this.flujo = flujo;
      this.pista = flujo.getAudioTracks()[0];
      this.pista.onended = () => { this.apagar(); this.al.aviso('Se cortó el micrófono. Tócalo para prenderlo de nuevo', 'alerta'); };
      this.mudo = false;
      this._abrir();
      this.audio.despertar();
      this._poner('listo');
      this.al.aviso(this.forma === 'mantener' ? 'Micrófono listo: mantén el botón para hablar' : 'Micrófono abierto: te están oyendo', 'bien');
    } catch (e) {
      if (this.turno !== turno) return;
      console.info('[voz]', e?.name, e?.message);
      this.audio.usarMicro(false);
      this._poner('apagado');
      this.al.aviso(motivo(e), 'alerta');
    }
  }

  /** Suelta el micrófono de verdad: se apaga el punto naranja del teléfono. */
  apagar() {
    this.turno = null;
    this.dedo = this.tecla = this.hablando = false;
    if (this.pista) {
      this.pista.onended = null;
      for (const t of this.flujo.getTracks()) t.stop();
      this.medidor?.fuente.disconnect();
      this.medidor?.nivel.disconnect();
      this.medidor?.nada.disconnect();
      this.pista = this.flujo = this.medidor = null;
      this.audio.usarMicro(false);
    }
    this._poner('apagado');
  }

  _poner(e) { if (this.estado !== e) { this.estado = e; this.al.cambio(); } }
  _abrir() { if (this.pista) this.pista.enabled = this.transmite; }

  poner(que, v) {
    this[que] = v;
    if (que !== 'mudo') recordar(`santacruz.voz.${que}`, v);
    this.dedo = false;
    this._abrir();
    this.al.cambio();
  }

  alternarModo() { this.poner('modo', this.modo === 'cerca' ? 'banda' : 'cerca'); }
  alternarForma() { this.poner('forma', this.forma === 'mantener' ? 'abierto' : 'mantener'); }

  // ───────── Cada persona ─────────
  /** Ya hay por dónde mandarle la voz. */
  par(r) { r.manda = null; }

  /** Llegó la voz de alguien. */
  recibir(r, pista) {
    this.soltar(r);
    r.flujo = new MediaStream([pista]);
    // Chrome no le pasa el sonido a Web Audio si la voz no está también en un reproductor; va callado
    r.repro = new Audio();
    r.repro.muted = true;
    r.repro.srcObject = r.flujo;
    r.repro.play().catch(() => {});
  }

  soltar(r) {
    if (r.voz) { r.voz.fuente.disconnect(); r.voz.vol.disconnect(); r.voz.pan.disconnect(); r.voz = null; }
    if (r.repro) { r.repro.pause(); r.repro.srcObject = null; r.repro = null; }
    r.flujo = r.manda = null;
  }

  /** A quién le llega: en "banda", al cártel (o al combo, o a los que están de guardia); en "cerca", a quien esté al alcance. A los demás no se les manda nada. */
  _repartir(r, d, miCombo) {
    if (!r.tx?.sender || !r.directo) return;
    const quiere = this.listo && (this.modo === 'banda' ? mismoCombo(r.grupo, miCombo) : d < (r.manda ? ALCANCE + 6 : ALCANCE)) ? this.pista : null;
    if (r.manda === quiere) return;
    r.manda = quiere;
    r.tx.sender.replaceTrack(quiere).catch(() => { r.manda = undefined; });
    if (quiere && !r.tx.medido) { // voz a 24 kbps: se entiende igual y gasta menos datos
      r.tx.medido = true;
      const p = r.tx.sender.getParameters();
      if (p.encodings?.[0]) { p.encodings[0].maxBitrate = 24000; r.tx.sender.setParameters(p).catch(() => {}); }
    }
  }

  _oir(r, d, J, miCombo) {
    const A = this.audio, c = A.ctx;
    if (!c || !r.flujo) return 0;
    if (!r.voz) {
      const fuente = c.createMediaStreamSource(r.flujo), vol = A._gan(0), pan = A._pan(1, 0, 10000); // el panner solo da el lado; la distancia va en el volumen
      fuente.connect(vol).connect(pan).connect(A.voces);
      r.voz = { fuente, vol, pan };
    }
    const banda = r.modo === 'banda', g = r.callado || (banda && !mismoCombo(r.grupo, miCombo)) ? 0 : banda ? 1 : clamp(1 - (d - CERCA) / (ALCANCE - CERCA), 0, 1) ** 2;
    A._ir(r.voz.vol.gain, g, 0.1);
    A._ubicar(r.voz.pan, banda || d < 1.5 ? J : r.pos); // la banda se oye al centro, como por radio
    return g;
  }

  _medir() {
    const c = this.audio.ctx;
    if (!c || !this.flujo) return 0;
    if (!this.medidor) {
      const fuente = c.createMediaStreamSource(this.flujo), nivel = c.createAnalyser(), nada = this.audio._gan(0);
      nivel.fftSize = 512;
      fuente.connect(nivel).connect(nada).connect(c.destination); // Safari no mide lo que no llega a la salida; va en cero
      this.medidor = { fuente, nivel, nada, datos: new Float32Array(512) };
    }
    const { nivel, datos } = this.medidor;
    nivel.getFloatTimeDomainData(datos);
    let s = 0;
    for (let i = 0; i < 512; i++) s += datos[i] * datos[i];
    return Math.sqrt(s / 512);
  }

  /** Siempre, también en pausa. Mide y reparte unas 15 veces por segundo. */
  actualizar(dt, J, red) {
    this.cola = this.forma === 'mantener' && (this.dedo || this.tecla) ? 0.18 : this.cola - dt; // un pelo más al soltar, para no comerse la última sílaba
    if (this.pista && this.pista.enabled !== this.transmite) this._abrir();
    if ((this.pend += dt) < 0.066) return;
    this.calla -= this.pend;
    this.pend = 0;
    if (this.listo && this.transmite && this._medir() > HABLA) this.calla = 0.35;
    const h = this.listo && this.transmite && this.calla > 0;
    let alguien = h || (this.forma === 'mantener' && this.transmite);
    for (const r of red.lista) {
      const d = r.visto ? Math.hypot(r.pos.x - J.x, r.pos.z - J.z) : Infinity;
      this._repartir(r, d, red.grupo);
      r.oigo = this._oir(r, d, J, red.grupo);
      if (r.hablando && r.oigo > 0.15) alguien = true;
    }
    this.hablando = h;
    this.audio.charlar(alguien);
  }
}
