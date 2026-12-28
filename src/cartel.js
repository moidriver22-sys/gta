import { limpio } from './multiplayer.js';
import { recordar } from './calidad.js';

/** Colores para distinguir una organización de otra en los nombres y en el mapa. */
export const COLORES_CARTEL = ['#ffc52e', '#6fe0b4', '#7cc4ff', '#ff9d86', '#d7a2ff', '#b7e36b'];
const ESPERA = 30; // s que dura una invitación

/** Lo que llega de otro aparato, revisado: { id, n: nombre, t: etiqueta, k: color } o null. */
export function leerCartel(c) {
  if (!c || !/^[A-Z0-9]{8}$/.test(c.id)) return null;
  const n = limpio(c.n, 18), t = limpio(c.t, 4).toUpperCase();
  return n && t ? { id: c.id, n, t, k: Math.abs(c.k | 0) % COLORES_CARTEL.length } : null;
}
/** Las siglas, si no se escribe una etiqueta. */
export const siglas = (n) => { const p = limpio(n, 18).split(' ').filter((s) => s.length > 2 || /^[A-ZÁÉÍÓÚÑ]/.test(s)); return (p.length > 1 ? p.map((s) => s[0]).join('') : (p[0] ?? n)).slice(0, 4).toUpperCase(); };

/** El cártel con los amigos de la sala. Dura lo que dure la sala: cada quien dice en cuál está y con eso basta. */
export class Cartel {
  constructor(multi, ui, audio) {
    Object.assign(this, { multi, ui, audio, mio: null, invitacion: null });
  }

  /** Los demás que están en el mío. Los policías de guardia no cuentan. */
  miembros() { return this.mio ? this.multi.lista.filter((r) => r.cartel?.id === this.mio.id && !r.poli) : []; }

  /** Los que hay en la sala, sin repetir: [{ cartel, gente }]. */
  todos() {
    const m = new Map();
    for (const r of this.multi.lista) if (r.cartel) { const o = m.get(r.cartel.id) ?? { cartel: r.cartel, gente: [] }; o.gente.push(r.nombre); m.set(r.cartel.id, o); }
    return [...m.values()];
  }

  crear(nombre, etiqueta) {
    const n = limpio(nombre, 18), t = (limpio(etiqueta, 4) || siglas(n)).toUpperCase();
    if (!n) return 'Ponle un nombre';
    const usados = this.todos().map((o) => o.cartel.k), id = Array.from(crypto.getRandomValues(new Uint8Array(4)), (v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
    recordar('santacruz.cartel', n);
    recordar('santacruz.etiqueta', t);
    this._poner({ id, n, t, k: Math.max(0, COLORES_CARTEL.findIndex((_, i) => !usados.includes(i))) });
    this.ui.aviso(`Fundaste ${n}`, 'bien');
    return '';
  }

  unirse(c) { this.invitacion = null; this._poner(c); this.ui.aviso(`Ahora eres de ${c.n}`, 'bien'); }
  salir() { if (this.mio) { this.ui.aviso(`Saliste de ${this.mio.n}`); this._poner(null); } }
  _poner(c) { this.mio = c; this.multi.tocar(); this.alCambiar?.(); }

  invitar(r) { if (this.mio) { this.multi.mandar('invita', this.mio, r.id); this.ui.aviso(`Invitaste a ${r.nombre}`); } }

  /** Me invitaron: queda pendiente un rato, sin tapar nada. */
  recibir(r, dato) {
    const c = leerCartel(dato);
    if (!c || r.cartel?.id !== c.id || this.mio?.id === c.id || (r.invito ?? 0) > performance.now()) return;
    r.invito = performance.now() + 8000; // que nadie llene la pantalla de invitaciones
    this.invitacion = { cartel: c, de: r.nombre, hasta: performance.now() + ESPERA * 1000 };
    this.ui.aviso(`${r.nombre} te invita a ${c.n}`, 'bien');
    this.alCambiar?.();
  }

  aceptar() { if (this.invitacion) this.unirse(this.invitacion.cartel); }

  /** Cada cuadro: se vence la invitación, y al salir de la sala se acaba el cártel. */
  actualizar() {
    if (this.invitacion && performance.now() > this.invitacion.hasta) { this.invitacion = null; this.alCambiar?.(); }
    if (this.mio && !this.multi.dentro) { this.mio = null; this.alCambiar?.(); }
  }
}
