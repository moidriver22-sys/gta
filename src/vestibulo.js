import { codigoValido, limpio, MAXIMO, PROTOCOLO, clienteRed } from './multiplayer.js';

const CANAL = 'santacruz-vestibulo', CADA = 8; // s entre anuncios de una sala: por ahí solo pasa quién está, no el juego

/**
 * La lista de salas activas. Cada sala la anuncia una sola persona (el anfitrión) mientras sea visible,
 * y la lista se escucha solo con el panel abierto: jugando no gasta nada.
 */
export class Vestibulo {
  constructor() { this.salas = null; this.pend = 0; }

  /** Escucha la lista. al(salas): [{ codigo, nombre, n, zona, golpe }], o null mientras conecta. */
  async mirar(al) {
    if (this.mira) return;
    const yo = this.mira = {};
    al(this.salas = null);
    const red = await clienteRed().catch(() => null);
    if (this.mira !== yo) { red?.disconnect(); return; }
    if (!red) { al([]); return; }
    yo.red = red;
    const c = yo.canal = red.channel(CANAL), lee = () => { if (this.mira === yo) al(this.salas = leer(c.presenceState())); };
    c.on('presence', { event: 'sync' }, lee);
    c.subscribe((e) => { if (e === 'SUBSCRIBED') setTimeout(lee, 1200); }); // si no hay ninguna, el aviso de sincronizar puede no llegar
    setTimeout(() => { if (this.mira === yo && !this.salas) al(this.salas = []); }, 21000);
  }

  dejar() { const m = this.mira; this.mira = null; if (m?.canal) m.canal.unsubscribe().catch(() => {}).finally(() => m.red.disconnect()); }

  /** Cada cuadro, estando en una sala. Solo el anfitrión la anuncia. */
  anunciar(dt, multi, datos, visible) {
    const toca = visible && multi.estado === 'dentro' && multi.anfitrion === null;
    if (!toca) { this.callar(); return; }
    if (!this.canal) {
      const c = this.canal = multi.red.channel(CANAL, { config: { presence: { key: multi.sala } } });
      this.listo = false;
      this.pend = CADA;
      c.subscribe((e) => { if (this.canal === c) this.listo = e === 'SUBSCRIBED'; });
    }
    this.pend += dt;
    const d = { nombre: `Sala de ${multi.yo.nombre}`, n: multi.lista.length + 1, p: PROTOCOLO, ...datos() }, f = JSON.stringify(d);
    if (!this.listo || f === this.dicho || this.pend < (d.n !== this.n ? 2 : CADA)) return;
    this.pend = 0;
    this.dicho = f;
    this.n = d.n;
    this.canal.track(d);
  }

  callar() { const c = this.canal; this.canal = this.dicho = this.n = null; c?.unsubscribe().catch(() => {}); }
}

function leer(estado) {
  return Object.entries(estado).map(([k, v]) => [codigoValido(k), v.at(-1)]).filter(([c, d]) => c && d?.p === PROTOCOLO)
    .map(([codigo, d]) => ({ codigo, nombre: limpio(d.nombre, 24) || 'Sala', n: Math.min(MAXIMO, Math.max(1, d.n | 0)), zona: limpio(d.zona, 24), golpe: !!d.golpe }))
    .sort((a, b) => (a.n >= MAXIMO) - (b.n >= MAXIMO) || b.n - a.n).slice(0, 30);
}
