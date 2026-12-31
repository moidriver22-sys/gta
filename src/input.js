/** Teclado y ratón. `pulsada` es true solo en el cuadro en que se presiona. */
export class Entrada {
  constructor(lienzo) {
    this.teclas = new Set();
    this.nuevas = new Set();
    this.mx = 0;
    this.my = 0;
    this.activa = false;
    this.suelto = false; // el cursor está libre para tocar los botones de la pantalla
    this.tactil = false; // se está jugando con los controles de la pantalla
    this.palanca = { x: 0, y: 0 }; // -1..1, derecha y adelante
    this.boton = [false, false, false]; // izquierdo, medio, derecho
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input')) return; // escribiendo no se juega
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.nuevas.add(e.code);
      this.teclas.add(e.code);
    });
    addEventListener('keyup', (e) => this.teclas.delete(e.code));
    addEventListener('blur', () => this.soltar());
    addEventListener('mousemove', (e) => {
      if (!this.activa || (this.suelto && !this.boton[2])) return;
      // Algunos navegadores mandan saltos enormes al capturar el puntero
      if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return;
      this.mx += e.movementX;
      this.my += e.movementY;
    });
    // El clic cuenta como la tecla 'Clic', salvo el que solo sirve para volver a capturar el puntero
    lienzo.addEventListener('mousedown', (e) => {
      if (!this.activa) return;
      this.boton[e.button] = true;
      if (e.button === 0 && !this.suelto) { this.nuevas.add('Clic'); this.teclas.add('Clic'); }
    });
    addEventListener('mouseup', (e) => { this.boton[e.button] = false; if (e.button === 0) this.teclas.delete('Clic'); });
    // La rueda cambia de arma; un panel táctil manda decenas de avisos por gesto, así que cuenta uno cada tanto
    lienzo.addEventListener('wheel', (e) => { if (!this.activa || Math.abs(e.deltaY) < 4 || e.timeStamp - (this.rodo ?? 0) < 160) return; this.rodo = e.timeStamp; this.nuevas.add(e.deltaY > 0 ? 'Rueda' : 'RuedaAtras'); }, { passive: true });
    lienzo.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  tecla(...c) { return c.some((k) => this.teclas.has(k)); }
  pulsada(c) { return this.nuevas.has(c); }
  eje(neg, pos) { return (this.tecla(...pos) ? 1 : 0) - (this.tecla(...neg) ? 1 : 0); }
  /** Mantener y soltar una tecla desde un botón táctil. */
  bajar(c) { this.nuevas.add(c); this.teclas.add(c); }
  subir(c) { this.teclas.delete(c); }
  /** Presiona una tecla desde un botón de la pantalla. */
  tocar(c) { this.nuevas.add(c); }
  soltar() { this.boton.fill(false); this.teclas.clear(); this.nuevas.clear(); this.mx = this.my = 0; this.alSoltar?.(); }
  finCuadro() { this.nuevas.clear(); this.mx = this.my = 0; }
}
