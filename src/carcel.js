import { clamp } from './utils.js';
import { ZULIA } from './lugares.js';

const TOPE = 250; // $ de fianza, por mucho que debas
const reloj = (s) => `${Math.floor(s / 60)}:${String(Math.ceil(s % 60) % 60).padStart(2, '0')}`;

/** La Zulia: patio cerrado, motivo, fianza y tiempo. El reloj siempre corre, así que nadie se queda preso para siempre. */
export class Carcel {
  constructor(raiz) {
    this.activa = false;
    this.t = this.fianza = 0;
    const p = this.panel = document.createElement('section');
    p.className = 'carcel';
    p.setAttribute('aria-label', 'Retén La Zulia');
    p.innerHTML = '<header><h2>Retén La Zulia</h2><b class="falta"></b></header><p class="motivo"></p><div class="tiempo"><i></i></div><div class="fila"><button type="button" tabindex="-1" class="fuerte"></button><p class="nota"></p></div>';
    raiz.append(p);
    const q = (s) => p.querySelector(s);
    this.e = { falta: q('.falta'), motivo: q('.motivo'), barra: q('.tiempo i'), paga: q('button'), nota: q('.nota') };
    p.addEventListener('mousedown', (e) => e.preventDefault());
    this.e.paga.addEventListener('click', () => this.mundo && this.pagar(this.mundo));
    this.memo = {};
  }

  /** estrellas: lo grave del asunto · botin: lo que llevaba encima (sube la fianza). */
  entrar(mundo, { motivo, estrellas = 1, botin = 0 }) {
    this.mundo = mundo;
    this.activa = true;
    this.fianza = Math.min(TOPE, Math.round(20 + estrellas * 25 + botin * 0.15));
    this.total = this.t = Math.min(85, 25 + estrellas * 12);
    this.memo = {};
    this._pon('motivo', this.e.motivo, 'textContent', `PoliCarabobo: ${motivo}`);
    this.panel.classList.add('visible');
    mundo.multi.tocar();
  }

  opcion(mundo) { return this.activa && mundo.bolsillo.plata >= this.fianza ? { d: 0, texto: `Pagar la fianza: $${this.fianza}`, hacer: () => this.pagar(mundo) } : null; }

  pagar(mundo) {
    if (!this.activa) return;
    if (!mundo.bolsillo.pagar(this.fianza)) { mundo.ui.aviso('No te alcanza: te toca cumplir el tiempo'); return; }
    mundo.audio.caja();
    this._salir(mundo, `Pagaste $${this.fianza} de fianza: quedas libre`);
  }

  _salir(mundo, texto) {
    this.activa = false;
    this.panel.classList.remove('visible');
    mundo.multi.tocar();
    mundo.audio.puerta();
    mundo.ui.fundido(() => {
      mundo.policia.limpiar();
      mundo.jugador.reaparecer(ZULIA.salida);
      mundo.camara.reiniciar(ZULIA.salida.rumbo);
      mundo.ui.aviso(texto, 'bien');
    });
  }

  _pon(k, el, prop, v) { if (this.memo[k] !== v) { this.memo[k] = v; el[prop] = v; } }

  actualizar(dt, mundo) {
    if (!this.activa) return;
    const J = mundo.jugador, P = ZULIA.patio, { e } = this;
    this.t -= dt;
    J.agarrado = false;
    if (J.vehiculo || J.adentro || J.pos.x < P.x0 - 1 || J.pos.x > P.x1 + 1.2 || J.pos.z < P.z0 - 1 || J.pos.z > P.z1 + 1) J.reaparecer(ZULIA.celda); // no hay forma de quedar afuera sin haber salido
    else { J.pos.x = clamp(J.pos.x, P.x0, P.x1); J.pos.z = clamp(J.pos.z, P.z0, P.z1); }
    if (this.t <= 0) { this._salir(mundo, 'Cumpliste tu tiempo: quedas libre'); return; }
    const alcanza = mundo.bolsillo.plata >= this.fianza;
    this._pon('falta', e.falta, 'textContent', reloj(this.t));
    this._pon('paga', e.paga, 'textContent', `Pagar fianza: $${this.fianza}`);
    this._pon('puede', e.paga, 'disabled', !alcanza);
    this._pon('nota', e.nota, 'textContent', alcanza ? 'O espera a que se cumpla el tiempo' : `Tienes $${mundo.bolsillo.plata}: no te alcanza. Sales al cumplir el tiempo`);
    const x = `scaleX(${(1 - this.t / this.total).toFixed(2)})`;
    if (this.memo.x !== x) { this.memo.x = x; e.barra.style.transform = x; }
  }
}
