/** Pantalla completa, giro del teléfono y gestos del navegador que estorban (zoom, menú, selección). */
export class Pantalla {
  /** raiz: donde va el aviso. alGirar: se llama cuando el aviso aparece. */
  constructor(raiz, tactil, alGirar, avisar) {
    this.avisar = avisar;
    this.tactil = tactil;
    this.alGirar = alGirar;
    this.vertical = matchMedia('(orientation: portrait)');
    this.el = document.createElement('section');
    this.el.className = 'girar';
    this.el.innerHTML = `
      <svg viewBox="0 0 96 96" aria-hidden="true"><rect x="32" y="12" width="32" height="56" rx="6"/><path d="M14 58a36 36 0 0 0 26 27M40 85l-9-1M40 85l-4-8"/></svg>
      <h2>Gira el teléfono</h2>
      <p>Santa Cruz se juega en horizontal</p>
      <button type="button">Seguir en vertical</button>`;
    raiz.append(this.el);
    this.el.querySelector('button').addEventListener('click', () => { this.igual = true; this.revisar(); });
    this.vertical.addEventListener('change', () => this.revisar());
    // Safari no respeta el bloqueo de zoom de la etiqueta viewport
    for (const e of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(e, (x) => x.preventDefault(), { passive: false });
    // El dedo no mueve la página, salvo dentro de una lista que no cabe
    const lista = (e) => { const l = e.touches.length === 1 && e.target.closest?.('.hoja, .activas ul, .sala'); return l && (l.scrollHeight > l.clientHeight + 1 || l.matches('ul')); };
    document.addEventListener('touchmove', (e) => { if (e.cancelable && !lista(e)) e.preventDefault(); }, { passive: false });
    this.revisar();
  }

  revisar() {
    const si = this.tactil() && this.vertical.matches && !this.igual;
    if (si && !this.el.classList.contains('visible')) this.alGirar();
    this.el.classList.toggle('visible', si);
  }

  /** El iPhone no deja poner una página en pantalla completa; ahí se usa "Agregar a inicio". */
  get sePuede() { return !!(document.fullscreenEnabled || document.webkitFullscreenEnabled); }
  get completa() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }

  async alternar() {
    const d = document, r = d.documentElement;
    try {
      if (this.completa) { await (d.exitFullscreen ?? d.webkitExitFullscreen).call(d); return; }
      if (r.requestFullscreen) await r.requestFullscreen({ navigationUI: 'hide' }); else await r.webkitRequestFullscreen();
    } catch { this.avisar('El navegador no permite pantalla completa aquí'); return; }
    if (this.tactil()) await screen.orientation?.lock?.('landscape').catch(() => {}); // no todos dejan fijarla
  }

  alCambiar(f) { for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, () => f(this.completa)); }
}
