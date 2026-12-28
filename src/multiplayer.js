import { Remoto } from './remotos.js';
import { leerCartel } from './cartel.js';
import { GOLPES, ENTREGAS } from './robrun.js';
import { clamp } from './utils.js';
import { RED, HAY_TURN, anunciar, vigilar, motivo, porRelevo } from './hielo.js';

/**
 * Jugar en la misma sala. Supabase Realtime solo presenta a los jugadores (quién está y cómo conectarse);
 * las posiciones y la voz van directo de un aparato a otro por WebRTC. Así una sala casi no gasta mensajes:
 * el plan gratis da 100 por segundo, y seis personas mandando su posición por ahí ya se pasarían.
 */
const URL_RED = import.meta.env.VITE_SUPABASE_URL ?? '', CLAVE_RED = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''; // la clave pública ("anon" o "publishable"): está hecha para ir en la página
export const HAY_RED = !!(URL_RED && CLAVE_RED && window.RTCPeerConnection);

export const MAXIMO = 6; // personas por sala: cada teléfono manda su voz a cada uno de los demás
export const PROTOCOLO = 2; // súbelo si cambia lo que se mandan: dos versiones distintas no se mezclan
const CADA = 1 / 12, CADA_LENTO = 1, ESPERA = 18; // s entre estados: directo, y por el servidor cuando no hay camino directo; y lo que se espera una llamada antes de repetirla
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin las que se confunden (I, L, O, 0, 1)
const LARGO = 6;

const PACIENCIA = 20; // s sin conectar para decir que no hay voz con esa persona; se sigue intentando

const azar = (n) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (v) => LETRAS[v % LETRAS.length]).join('');
/** Lo que escriben otros se recorta y se limpia antes de usarlo. */
export const limpio = (s, max = 14) => String(s ?? '').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max);
export const codigoValido = (s) => { const c = String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === LARGO && [...c].every((l) => LETRAS.includes(l)) ? c : null; };

/** Una conexión nueva con el servidor que presenta a los jugadores. */
export async function clienteRed() {
  const { RealtimeClient } = await import('@supabase/realtime-js');
  return new RealtimeClient(`${URL_RED.replace(/^http/, 'ws')}/realtime/v1`, { params: { apikey: CLAVE_RED } });
}

// La ficha es lo que cambia poco: personaje, cártel, guardia, golpe en curso. Va cuando cambia y se repite cada tanto,
// así el que llega tarde se entera, y lo de quien se cayó se vence solo
const REPITE = 5, VENCE = 16; // s
const EVENTOS = new Set(['cobro', 'invita', 'arresto', 'preso', 'intercepta']);
/** Revisa la ficha que manda otro: nada de lo que llega se usa tal cual. */
function leerFicha(d) {
  const h = Array.isArray(d.h) && GOLPES[d.h[0]] && (d.h[1] === 1 || d.h[1] === 2) && ENTREGAS[d.h[2]] ? [d.h[0], d.h[1], d.h[2]] : null;
  return { genero: d.g === 'm' ? 'm' : 'h', poli: d.r === 1, cartel: leerCartel(d.c), golpe: d.r === 1 ? null : h, sirena: d.s === 1 && d.r === 1, preso: d.p === 1, estrellas: clamp(d.e | 0, 0, 5) };
}

const pausa = (ms) => new Promise((r) => { setTimeout(r, ms); });

export class Multijugador {
  /** al: { cambio(), aviso(texto, tipo), par(remoto), pista(remoto, track), seFue(remoto), ficha(): la mía, cambioFicha(remoto, antes), juego(remoto, qué, dato) } */
  constructor(escena, al) {
    this.escena = escena;
    this.al = al;
    this.remotos = new Map(); // id → Remoto
    this.lista = []; // los mismos, para recorrerlos en cada cuadro
    this.sala = null;
    this.estado = 'fuera'; // fuera | entrando | dentro | cortado
    this.pendientes = new Map(); // ofertas que llegaron antes que la presencia de quien las manda
    this.reloj = this.pend = this.pendLento = this.pendFicha = this.pendRepite = 0;
    this.sucia = true; // mi ficha cambió y no se ha mandado
    this.ver = 95; // m a los que se dibujan (lo pone calidad.js)
    this.listo = null;
  }

  /** Con quiénes comparto el canal de voz de Banda. */
  get grupo() { return this.al.grupo(); }
  get dentro() { return this.estado === 'dentro' || this.estado === 'cortado'; }

  /** Entra a una sala (o la crea, sin código). Devuelve null si salió bien, o el motivo en palabras. */
  async entrar(codigo, nombre, combo) {
    if (this.estado !== 'fuera') return null;
    const sala = codigo ?? azar(LARGO), turno = this.turno = {};
    this.id = azar(10);
    this.yo = { nombre: limpio(nombre) || 'Vecino', combo: limpio(combo), desde: Date.now(), p: PROTOCOLO };
    this._poner('entrando');
    const falla = (t) => { if (this.turno === turno) this.salir(); return t; };
    try {
      const red = await clienteRed();
      if (this.turno !== turno) { red.disconnect(); return null; }
      this.red = red;
      const canal = this.canal = red.channel(`santacruz-${sala}`, { config: { broadcast: { self: false }, presence: { key: this.id } } });
      let conocida;
      const primera = new Promise((r) => { conocida = r; });
      canal.on('presence', { event: 'sync' }, () => { conocida(); if (this.sala && this.canal === canal) this._presentes(); });
      canal.on('broadcast', { event: 'senal' }, ({ payload }) => this._senal(payload));
      canal.on('broadcast', { event: 'juego' }, ({ payload: m }) => this._juego(this.remotos.get(m?.de), m));
      canal.on('broadcast', { event: 'estado' }, ({ payload }) => { const r = this.remotos.get(payload?.de); if (r && !r.directo) r.recibir(payload.e, this.reloj); });
      // La primera conexión puede tardar varios segundos (servidor dormido, datos móviles)
      const conecta = new Promise((r) => {
        canal.subscribe((e) => {
          if (this.canal !== canal) return;
          if (e === 'SUBSCRIBED') { r(true); if (this.sala) { this._poner('dentro'); canal.track(this.yo); } } // también al volver de un corte
          else if (this.sala) this._poner('cortado'); // entrando, la biblioteca vuelve a intentarlo sola
        });
      });
      if (!(await Promise.race([conecta, pausa(20000).then(() => false)]))) return falla('No hay conexión con la sala. Revisa el internet y prueba otra vez');
      await Promise.race([primera, pausa(1500)]);
      if (this.turno !== turno) return null;
      const hay = this._leer();
      if (hay.length >= MAXIMO) return falla(`Esa sala está llena (${MAXIMO} personas)`);
      if (hay.some(([, d]) => d.p !== PROTOCOLO)) return falla('Tienen versiones distintas del juego: recarguen la página');
      this.sala = sala;
      this.sucia = true;
      anunciar();
      this._poner('dentro');
      await canal.track(this.yo);
      this._presentes();
      return null;
    } catch (e) {
      console.info('[sala]', e?.message ?? e);
      return falla('No se pudo entrar a la sala. Prueba otra vez');
    }
  }

  salir() {
    this.turno = null;
    for (const r of [...this.lista]) this._quitar(r);
    this.pendientes.clear();
    const { canal, red } = this;
    this.canal = this.red = this.sala = null;
    if (canal) canal.unsubscribe().catch(() => {}).finally(() => red.disconnect());
    this._poner('fuera');
  }

  _poner(e) { if (this.estado !== e) { this.estado = e; this.al.cambio(); } }

  /** Los demás de la sala: [id, datos]. */
  _leer() {
    return Object.entries(this.canal?.presenceState() ?? {}).filter(([k, v]) => k !== this.id && /^[A-Z0-9]{10}$/.test(k) && v[0]).map(([k, v]) => [k, v[0]]);
  }

  _presentes() {
    const hay = new Map(this._leer());
    for (const r of this.lista) { r.ausente = !hay.has(r.id); if (r.ausente && !r.directo) r.ultimo = -99; } // avisó que se iba: no hay que esperarlo
    for (const [id, d] of hay) {
      if (d.p !== PROTOCOLO) continue;
      let r = this.remotos.get(id);
      const desde = Number(d.desde) || 0;
      if (r) { r.presentar(limpio(d.nombre) || 'Vecino', limpio(d.combo), desde); continue; }
      if (this.lista.length >= MAXIMO - 1) break;
      r = new Remoto(this.escena, id);
      r.presentar(limpio(d.nombre) || 'Vecino', limpio(d.combo), desde);
      r.ultimo = this.reloj;
      this.remotos.set(id, r);
      this.lista.push(r);
      this.sucia = true; // que se entere de lo mío
      this.al.aviso(`${r.nombre} llegó al barrio`, 'bien');
      if (this.id < id) this._ofrecer(r); // de cada pareja, siempre llama el mismo
      else { const o = this.pendientes.get(id); this.pendientes.delete(id); if (o) this._contestar(r, o); }
    }
    this.al.cambio();
  }

  _quitar(r) {
    this.remotos.delete(r.id);
    this.lista = this.lista.filter((o) => o !== r);
    this.al.seFue(r);
    this._cerrar(r);
    r.quitar();
  }

  /** El primero que llegó pone la hora del barrio. */
  get anfitrion() { return this.lista.reduce((m, r) => (r.desde < (m?.desde ?? this.yo.desde) ? r : m), null); }

  // ───────── Lo que pasa en el juego ─────────
  /** Cambió algo de mi ficha: sale en el próximo momento libre. */
  tocar() { this.sucia = true; }

  /** Un suceso: 'cobro', 'invita', 'arresto', 'preso', 'intercepta'. Va por el servidor, que no pierde mensajes. */
  mandar(k, d = null, para = undefined) { if (this.estado === 'dentro') this.canal.send({ type: 'broadcast', event: 'juego', payload: { de: this.id, para, k, d } }); }

  _juego(r, m) {
    if (!r || (m.para !== undefined && m.para !== this.id)) return;
    if (!r.cuenta || this.reloj > r.cuenta.hasta) r.cuenta = { n: 0, hasta: this.reloj + 5 };
    if (++r.cuenta.n > 30) return; // nadie necesita mandar tanto
    if (m.k === 'ficha') { if (m.d && typeof m.d === 'object') this._ficha(r, leerFicha(m.d)); } else if (EVENTOS.has(m.k)) this.al.juego(r, m.k, m.d);
  }

  _ficha(r, f) {
    const antes = { poli: r.poli, golpe: r.golpe, cartel: r.cartel, preso: r.preso };
    r.fichar(f, this.reloj);
    this.al.cambioFicha(r, antes);
  }

  _mandarFicha(dt) {
    this.pendFicha += dt;
    this.pendRepite += dt;
    const ya = this.sucia && this.pendFicha > 0.4;
    if (this.estado !== 'dentro' || !this.lista.length || (!ya && this.pendRepite < REPITE)) return;
    this.sucia = false;
    this.pendFicha = this.pendRepite = 0;
    const m = { de: this.id, k: 'ficha', d: this.al.ficha() };
    if (ya || this.lista.some((r) => !r.directo)) { this.canal.send({ type: 'broadcast', event: 'juego', payload: m }); return; }
    const s = JSON.stringify(m); // la repetición va directa y no gasta mensajes
    for (const r of this.lista) try { r.dc.send(s); } catch { /* se está cerrando */ }
  }

  // ───────── Conexión directa ─────────
  _cerrar(r) {
    const { pc, dc } = r;
    r.pc = r.dc = r.tx = null;
    if (dc) dc.onopen = dc.onclose = dc.onmessage = null;
    if (pc) { pc.ontrack = pc.onconnectionstatechange = pc.ondatachannel = null; pc.close(); }
  }

  _par(r) {
    if (r.vueltas) r.causa = motivo(r.pc); // la llamada anterior no sirvió: se anota antes de cerrarla
    this.al.seFue(r); // suelta el audio de la conexión anterior, si había
    this._cerrar(r);
    const pc = r.pc = new RTCPeerConnection(RED);
    vigilar(pc);
    r.vueltas++;
    r.limite = this.reloj + ESPERA;
    pc.ontrack = (e) => { if (r.pc === pc) this.al.pista(r, e.track); };
    pc.onconnectionstatechange = () => {
      if (r.pc !== pc) return;
      const e = pc.connectionState;
      if (e === 'connected') { r.limite = Infinity; r.intentos = r.vueltas = 0; r.causa = null; this._camino(r, pc); } else if (e === 'failed') r.limite = 0; else if (e === 'disconnected') r.limite = this.reloj + 5;
      this.al.cambio();
    };
    return pc;
  }

  /** Ya conectó: ¿directo o por el relevo? */
  async _camino(r, pc) {
    const relevo = await porRelevo(pc).catch(() => false);
    if (r.pc !== pc) return;
    r.relevo = relevo;
    console.info(`[red] ${r.nombre}: conectado ${relevo ? 'por el relevo TURN' : 'directo'}`);
    this.al.cambio();
  }

  /** Avisa una vez si no hay camino con alguien, y otra cuando aparece. El juego sigue: su posición llega por el servidor. */
  _vigilar(r) {
    if (r.directo) {
      r.espera = this.reloj;
      if (r.sinVoz) { r.sinVoz = false; this.al.aviso(`Ya hay voz con ${r.nombre}`, 'bien'); this.al.cambio(); }
    } else if (!r.sinVoz && !r.ausente && this.estado === 'dentro' && this.reloj - (r.espera ??= this.reloj) > PACIENCIA) {
      r.sinVoz = true;
      console.warn(`[red] ${r.nombre}: sin conexión de voz. ${r.causa ?? motivo(r.pc)}`);
      this.al.aviso(`Sin voz con ${r.nombre} por ahora. El juego sigue`, 'alerta');
      this.al.cambio();
    }
  }

  _canal(r, dc) {
    r.dc = dc;
    dc.binaryType = 'arraybuffer';
    dc.onopen = () => this.al.cambio();
    dc.onclose = () => { if (r.dc === dc) { r.limite = Math.min(r.limite, this.reloj + 2); if (r.ausente) r.ultimo = -99; } };
    dc.onmessage = ({ data }) => {
      if (data instanceof ArrayBuffer) { if (data.byteLength === Remoto.BYTES) r.recibir(new Float32Array(data), this.reloj); return; }
      if (typeof data !== 'string' || data.length > 900) return;
      let m = null;
      try { m = JSON.parse(data); } catch { return; }
      if (m?.k === 'ficha') this._juego(r, m); // por aquí solo se repite la ficha; los sucesos van por el servidor
    };
  }

  /** La descripción sale una sola vez, con los caminos ya encontrados: un mensaje por persona en vez de una docena. */
  async _describir(r, pc, d) {
    const busca = HAY_TURN ? 'relay' : 'srflx'; // con la dirección de internet (o la del relevo) ya alcanza; el resto puede tardar mucho
    const caminos = new Promise((r) => {
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') r(); });
      pc.addEventListener('icecandidate', (e) => { if (e.candidate?.candidate.includes(`typ ${busca}`)) setTimeout(r, 200); });
    });
    await pc.setLocalDescription(d);
    // si la primera vuelta no alcanzó, la siguiente espera más: en redes cerradas el relevo entra tarde, por TCP o TLS
    await Promise.race([caminos, pausa(r.vueltas > 1 ? 5000 : HAY_TURN ? 3000 : 1600)]);
    return pc.localDescription?.sdp;
  }

  _mandar(r, tipo, n, sdp) { if (sdp) this.canal?.send({ type: 'broadcast', event: 'senal', payload: { de: this.id, para: r.id, tipo, n, sdp } }); }

  async _ofrecer(r) {
    const n = r.n = azar(6);
    let pc = null;
    try {
      pc = this._par(r);
      this._canal(r, pc.createDataChannel('estado', { ordered: false, maxRetransmits: 0 })); // si una posición se pierde, ya viene otra
      r.tx = pc.addTransceiver('audio', { direction: 'sendrecv' }); // el puesto de la voz queda listo aunque todavía no haya micrófono
      const sdp = await this._describir(r, pc, await pc.createOffer());
      if (r.pc !== pc) return;
      this.al.par(r);
      this._mandar(r, 'oferta', n, sdp);
    } catch (e) { if (!pc || r.pc === pc) console.info('[sala] No se pudo llamar', e?.message); }
  }

  async _contestar(r, { n, sdp }) {
    let pc = null;
    try {
      pc = this._par(r);
      pc.ondatachannel = (e) => { if (r.pc === pc) this._canal(r, e.channel); };
      await pc.setRemoteDescription({ type: 'offer', sdp });
      if (r.pc !== pc) return;
      const tx = pc.getTransceivers().find((t) => t.receiver.track.kind === 'audio');
      if (tx) { tx.direction = 'sendrecv'; r.tx = tx; }
      const mio = await this._describir(r, pc, await pc.createAnswer());
      if (r.pc !== pc) return;
      this.al.par(r);
      this._mandar(r, 'respuesta', n, mio);
    } catch (e) { if (!pc || r.pc === pc) console.info('[sala] No se pudo contestar', e?.message); }
  }

  _senal(m) {
    if (!this.dentro || m?.para !== this.id || typeof m.sdp !== 'string' || m.sdp.length > 60000) return;
    const r = this.remotos.get(m.de);
    if (m.tipo === 'oferta') {
      if (r) { if (this.id > r.id) this._contestar(r, m); } else if (this.pendientes.size < 12 && /^[A-Z0-9]{10}$/.test(m.de)) this.pendientes.set(m.de, m);
    } else if (m.tipo === 'respuesta' && r?.pc?.signalingState === 'have-local-offer' && m.n === r.n) {
      r.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }).catch((e) => console.info('[sala] Respuesta que no sirve', e?.message));
    }
  }

  // ───────── Por cuadro ─────────
  /** Va siempre, también en pausa. yo: lo que se manda (ver Remoto.empacar); voz: { hablando, modo }. */
  actualizar(dt, jugador, ciclo, voz, jugando) {
    if (!this.dentro) return;
    this.reloj += dt;
    this.pend += dt;
    this.pendLento += dt;
    if (this.pend >= CADA) {
      this.pend = 0;
      const e = Remoto.empacar(jugador, ciclo, voz);
      let sinCamino = false;
      for (const r of this.lista) {
        if (r.directo) { if (r.dc.bufferedAmount < 4000) try { r.dc.send(e.buffer); } catch { /* se está cerrando */ } } else if (this.reloj > r.nacio + 6) sinCamino = true;
      }
      if (sinCamino && this.estado === 'dentro' && this.pendLento >= CADA_LENTO) { this.pendLento = 0; this.canal.send({ type: 'broadcast', event: 'estado', payload: { de: this.id, e: Array.from(e, (v) => Math.round(v * 100) / 100) } }); }
    }
    this._mandarFicha(dt);
    for (const r of this.lista) {
      r.nacio ??= this.reloj;
      if (r.fichada && this.reloj - r.fichada > VENCE && (r.golpe || r.poli || r.preso)) this._ficha(r, { genero: r.genero, poli: false, cartel: r.cartel, golpe: null, sirena: false, preso: false, estrellas: 0 }); // se quedó callado: el golpe no puede quedar colgado
      if (r.ausente && this.reloj - r.ultimo > 6) { this.al.aviso(`${r.nombre} se fue`); this._quitar(r); this.al.cambio(); continue; }
      if (this.reloj > r.limite && this.id < r.id && this.estado === 'dentro' && !r.ausente) { // no conectó o se cayó: se llama de nuevo, cada vez con más calma
        r.intentos++;
        this._ofrecer(r);
        r.limite = this.reloj + Math.min(90, ESPERA * 2 ** (r.intentos - 1));
      }
      this._vigilar(r);
      r.actualizar(dt, jugador.pos, this.ver);
    }
    const a = this.anfitrion;
    if (jugando && a?.hora >= 0 && this.reloj - a.ultimo < 3) {
      const d = Math.abs(((a.hora - ciclo.hora + 36) % 24) - 12); // horas de diferencia, contando la vuelta de medianoche
      if (d > 0.25) { ciclo.hora = a.hora; ciclo.porAdelantar = 0; }
    }
  }
}
