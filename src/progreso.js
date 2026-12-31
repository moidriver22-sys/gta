import { ARSENAL } from './arsenal.js';

/** Lo que la cuadra piensa de ti. [respeto que hace falta, nombre]. Cada nivel sube 6 % lo que pagan los encargos y mandados. */
export const NIVELES_RESPETO = [[0, 'Nuevo en la cuadra'], [15, 'Conocido'], [40, 'De confianza'], [80, 'El propio'], [140, 'Leyenda de Santa Cruz']];
const CLAVE = 'santacruz.partida', CADA = 8; // s entre guardados
const VACIO = () => ({ limpia: 0, movida: 0, perdido: 0, preso: 0, salidas: 0, mandados: 0 });
const COSAS = ['plata', 'mangos', 'birras', 'chispas', 'paquetes', 'basket'];

/** Plata, respeto y consecuencias: qué ganaste, qué te quitaron y cómo saliste. Se guarda solo en el aparato. */
export class Progreso {
  constructor({ bolsillo, armas, ciclo, encargos, juegos, ui }) {
    Object.assign(this, { b: bolsillo, armas, ciclo, encargos, juegos, ui, respeto: 0, cuentas: VACIO(), caza: null, reloj: CADA });
    this._cargar();
  }

  get nivel() { let i = 0; while (NIVELES_RESPETO[i + 1]?.[0] <= this.respeto) i++; return i; }
  get rango() { return NIVELES_RESPETO[this.nivel][1]; }
  get bono() { return 1 + this.nivel * 0.06; }
  /** Avance hacia el nivel que sigue (0..1). */
  get avance() { const a = NIVELES_RESPETO[this.nivel][0], b = NIVELES_RESPETO[this.nivel + 1]?.[0]; return b ? (this.respeto - a) / (b - a) : 1; }

  sumar(n) {
    const antes = this.nivel;
    this.respeto = Math.max(0, this.respeto + n);
    if (this.nivel > antes) this.ui.aviso(`Ahora eres «${this.rango}»: te pagan mejor`, 'bien');
    else if (this.nivel < antes) this.ui.aviso(`Perdiste respeto: vuelves a ser «${this.rango}»`);
  }

  /** Entra plata. movida: si viene de algo chueco. */
  ganar(n, respeto = 0, movida = false) {
    this.b.plata += n;
    this.cuentas[movida ? 'movida' : 'limpia'] += n;
    if (respeto) this.sumar(respeto);
  }

  /** Lleva la cuenta de la persecución y premia al que se escapa sin que lo agarren. */
  actualizar(dt, policia) {
    const e = policia.conmigo ? policia.estrellas : 0;
    if (e > 0) { this.caza ??= { max: 0, t: 0 }; this.caza.t += dt; this.caza.max = Math.max(this.caza.max, e); }
    else if (this.caza) {
      const { max, t } = this.caza;
      this.caza = null;
      if (t > 5) {
        this.cuentas.salidas++;
        this.ui.balance('Saliste limpio', [`${max} ${max > 1 ? 'estrellas' : 'estrella'} en ${Math.round(t)} s, sin perder nada`, `Respeto +${max * 3}`], 'bien');
        this.sumar(max * 3);
      }
    }
    if ((this.reloj -= dt) <= 0) { this.reloj = CADA; this.guardar(); }
  }

  /** Se acabó la carrera. Cobra lo que toca y devuelve la lista de lo que perdiste. */
  castigo(como, estrellas, tratos) {
    const b = this.b, L = [], h = como === 'preso' ? 2 + estrellas : 2;
    this.caza = null;
    const cuesta = como === 'preso' ? 0 : Math.min(b.plata, Math.round(6 + b.plata * 0.08)); // al preso le toca la fianza, ver carcel.js
    b.plata -= cuesta;
    this.cuentas.perdido += cuesta;
    if (cuesta) L.push(`Ambulatorio: -$${cuesta}`);
    if (como === 'preso') {
      this.cuentas.preso++;
      if (this.armas.tiene) L.push(`Te quitaron: ${this.armas.lista.map((k) => ARSENAL[k].nombre).join(', ')}`);
      this.armas.quitar();
      const van = [[b.chispas, 'chispa', 'chispas'], [b.paquetes, 'paquete', 'paquetes']].filter(([n]) => n).map(([n, uno, varios]) => `${n} ${n > 1 ? varios : uno}`);
      if (van.length) L.push(`Decomisado: ${van.join(' y ')}`);
      b.chispas = 0;
      tratos.cancelar(b);
      const pierde = Math.min(this.respeto, 2 + estrellas * 2);
      if (pierde >= 1) { L.push(`Respeto -${Math.round(pierde)}`); this.respeto -= pierde; }
    } else { this.armas.guardar(); tratos.trato = null; }
    if (this.encargos.actual) L.push(this.encargos.conBotin ? `Perdiste el botín: $${this.encargos.actual.paga}` : 'Perdiste el golpe');
    L.push(`Pasaron ${h} horas`);
    this.ciclo.hora = (this.ciclo.hora + h) % 24;
    this.guardar();
    return L;
  }

  /** Resumen para la pausa. */
  get resumen() {
    const c = this.cuentas;
    return [[this.rango, 'respeto'], [`$${this.b.plata}`, 'en el bolsillo'], [`$${c.limpia}`, 'trabajando'], [`$${c.movida}`, 'en movidas'], [c.salidas, 'salidas limpias'], [c.preso, c.preso === 1 ? 'vez preso' : 'veces preso']];
  }

  guardar() {
    const { b, armas: a } = this, d = { v: 1, respeto: this.respeto, cuentas: this.cuentas, hora: this.ciclo.hora, hechos: this.encargos.hechos, caida: this.juegos.mesa.cuenta, armas: Object.fromEntries(a.lista.map((k) => [k, [a.mias[k].balas, a.mias[k].reserva]])), cual: a.cual, bolso: Object.fromEntries(COSAS.map((k) => [k, b[k]])) };
    try { if (!this.cerrado) localStorage.setItem(CLAVE, JSON.stringify(d)); } catch { /* sin permiso para guardar */ }
  }

  _cargar() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(CLAVE)); } catch { /* nada guardado */ }
    if (d?.v !== 1) return;
    const n = (x, si = 0) => (Number.isFinite(x) && x >= 0 ? x : si);
    for (const k of COSAS) this.b[k] = Math.floor(n(d.bolso?.[k], this.b[k]));
    this.respeto = n(d.respeto);
    for (const k in this.cuentas) this.cuentas[k] = n(d.cuentas?.[k]);
    for (const k in this.juegos.mesa.cuenta) this.juegos.mesa.cuenta[k] = n(d.caida?.[k]);
    this.ciclo.hora = n(d.hora, this.ciclo.hora) % 24;
    this.encargos.hechos = n(d.hechos);
    // Las partidas viejas solo tenían una Glock
    const armas = d.armas ?? (Array.isArray(d.arma) ? { glock: d.arma } : {});
    for (const k in ARSENAL) if (Array.isArray(armas[k])) { this.armas.dar(k); Object.assign(this.armas.mias[k], { balas: Math.min(ARSENAL[k].cargador, Math.floor(n(armas[k][0]))), reserva: Math.min(999, Math.floor(n(armas[k][1]))) }); }
    if (this.armas.mias[d.cual]) this.armas.cual = d.cual;
    this.retomada = true;
  }

  /** Borra la partida guardada y empieza otra. */
  empezarDeCero() { this.cerrado = true; try { localStorage.removeItem(CLAVE); } catch { /* nada que borrar */ } location.reload(); }
}
