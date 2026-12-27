import { clamp } from './utils.js';

/** Lo que el jugador carga encima. */
export class Bolsillo {
  constructor() { Object.assign(this, { plata: 20, mangos: 0, birras: 0, chispas: 0, paquetes: 0, basket: 0 }); }

  pagar(n) { if (this.plata < n) return false; this.plata -= n; return true; }
}

const CHISPA = 22; // s que dura
const BAJON = 14; // s de cansancio después

/**
 * Comer, beber y la "chispa" (una sustancia inventada para el juego).
 *   mango:  recupera vida.
 *   birra:  marea la cámara y el paso; se pasa sola. Con muchas encima ves doble.
 *   chispa: corres más y sin cansarte un rato, y después viene el bajón.
 * Hacerlo frente a la policía levanta sospecha; frente a los vecinos, menos.
 */
export class Consumo {
  constructor(jugador, bolsillo) {
    this.jugador = jugador;
    this.b = bolsillo;
    this.alcohol = 0; // 0..1
  }

  limpiar() { this.alcohol = 0; Object.assign(this.jugador.efecto, { mareo: 0, chispa: 0, bajon: 0 }); }

  _usar(que, nada, gesto, dura, efecto) {
    const J = this.jugador;
    if (J.vehiculo) return this.mundo.ui.aviso('Bájate primero');
    if (J.accion?.quieto) return undefined;
    if (!this.b[que]) return this.mundo.ui.aviso(nada);
    this.b[que]--;
    J.gesto(gesto, dura, false, efecto);
    return true;
  }

  mango() {
    if (this._usar('mangos', 'No tienes mangos: túmbale unos a la mata', 'oler', 1, () => { this.jugador.vida = Math.min(100, this.jugador.vida + 18); this.jugador.aire = 1; })) this.mundo.audio.mordisco();
  }

  birra() {
    if (!this._usar('birras', 'No tienes birras: se consiguen en las cavas de la rumba', 'beber', 1.6, () => { this.alcohol = clamp(this.alcohol + 0.3, 0, 1); })) return;
    this.mundo.audio.destapar();
    this._riesgo(0.55, 0, 'Bebiendo frente a la policía');
    if (this.alcohol > 0.55) this.mundo.voces.vecino('trago', this.jugador.pos);
  }

  chispa() {
    if (!this._usar('chispas', 'No tienes chispa: pregúntale al Químico', 'oler', 1.1, () => { Object.assign(this.jugador.efecto, { chispa: CHISPA, bajon: 0 }); this.mundo.ui.aviso('Chispa: corres sin cansarte'); })) return;
    this._riesgo(0.85, 0.25, 'Te vieron con chispa');
  }

  _riesgo(policia, gente, motivo) {
    const { mundo } = this, { x, z } = this.jugador.pos;
    if (this.jugador.adentro) return;
    if (mundo.policia.mirando()) mundo.policia.sospechar(policia, motivo, mundo);
    else if (gente && mundo.npcs.testigos(x, z, mundo.colisiones, 14)) mundo.policia.rumor(gente, 'Los vecinos te echaron paja', mundo);
  }

  actualizar(dt, entrada, mundo) {
    this.mundo = mundo;
    if (entrada.pulsada('Digit1')) this.mango();
    if (entrada.pulsada('Digit2')) this.birra();
    if (entrada.pulsada('Digit3')) this.chispa();
    const E = this.jugador.efecto;
    this.alcohol = Math.max(0, this.alcohol - dt / 75);
    E.mareo += (clamp((this.alcohol - 0.12) * 1.1, 0, 0.9) - E.mareo) * Math.min(1, dt * 0.8);
    if (E.chispa > 0 && (E.chispa -= dt) <= 0) { E.bajon = BAJON; mundo.ui.aviso('Se te pasó la chispa: estás cansado'); }
    if (E.bajon > 0) E.bajon -= dt;
  }
}
