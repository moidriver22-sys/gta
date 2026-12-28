/** Botón "Instalar" de la portada: diálogo nativo donde lo hay (Android, PC) y pasos cortos donde no (iPhone y otros). */
const COMPARTIR = '<svg viewBox="0 0 24 24" role="img" aria-label="Compartir"><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg>';
const APP = '(display-mode: standalone), (display-mode: minimal-ui)';

const ua = navigator.userAgent;
const esIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1); // el iPad se presenta como Mac
const dentroDeOtraApp = esIOS && !/Safari\//.test(ua); // Instagram, Facebook…: ahí no se puede agregar a inicio

// Pantalla completa solo cuenta si no la puso el propio jugador desde el menú
const instalada = () => navigator.standalone === true || matchMedia(APP).matches || (matchMedia('(display-mode: fullscreen)').matches && !document.fullscreenElement && !document.webkitFullscreenElement);

function pasos() {
  if (dentroDeOtraApp) return [['Abre este enlace en Safari', `Toca Compartir ${COMPARTIR}`, 'Escoge <b>Agregar a inicio</b>'], ''];
  if (esIOS) return [[`Toca Compartir ${COMPARTIR} (si no lo ves, está en el menú •••)`, 'Baja y escoge <b>Agregar a inicio</b>', 'Toca <b>Agregar</b>'], 'La app guarda su propia partida: empieza desde cero.'];
  if (/Android/.test(ua)) return [['Abre el menú ⋮ del navegador', 'Escoge <b>Instalar app</b> o <b>Agregar a pantalla de inicio</b>'], 'Si ya la instalaste, ábrela desde tu pantalla de inicio.'];
  if (/Macintosh/.test(ua) && !/Chrome|Firefox/.test(ua)) return [['Abre el menú <b>Archivo</b>', 'Escoge <b>Agregar al Dock</b>'], ''];
  return [['Abre el juego en Chrome o Edge', 'Toca el ícono de instalar en la barra de direcciones'], 'Si ya la instalaste, ábrela desde tus aplicaciones.'];
}

export class Instalar {
  /** portada: donde vive el botón. avisar(texto): para cuando ya se está jugando. */
  constructor(portada, avisar) {
    this.portada = portada;
    this.avisar = avisar;
    if (instalada()) return;
    const [lista, nota] = pasos();
    const b = this.boton = document.createElement('button'), d = this.dice = document.createElement('p'), g = this.guia = document.createElement('section');
    b.type = 'button';
    b.className = 'instalar';
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></svg>Instalar';
    d.className = 'instalar-dice';
    d.setAttribute('role', 'status');
    g.className = 'guia';
    g.setAttribute('role', 'dialog');
    g.setAttribute('aria-label', 'Instalar Santa Cruz');
    g.innerHTML = `<div><h2>Instalar Santa Cruz</h2><ol>${lista.map((t) => `<li><span>${t}</span></li>`).join('')}</ol>${nota ? `<p>${nota}</p>` : ''}<button type="button">Entendido</button></div>`;
    portada.append(b, d, g);

    b.addEventListener('click', (e) => { e.stopPropagation(); this._instalar(); }); // sin esto, el toque arranca el juego
    g.addEventListener('click', (e) => { e.stopPropagation(); if (e.target === g || e.target.closest('button')) this._ver(false); });
    g.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this._ver(false); } else if (e.key === 'Tab') e.preventDefault(); }); // un solo botón: el foco no se sale

    // El aviso del navegador puede llegar antes que este módulo: index.html lo guarda
    addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.pedirInstalar = e; });
    addEventListener('appinstalled', () => { this._quitar(); this._decir('Santa Cruz quedó instalada'); });
    matchMedia(APP).addEventListener('change', () => { if (instalada()) this._quitar(); }); // en PC, la pestaña pasa a ser la app
  }

  async _instalar() {
    const pedido = window.pedirInstalar;
    if (!pedido) { this._ver(true); return; }
    window.pedirInstalar = null; // cada pedido sirve una sola vez
    try {
      await pedido.prompt();
      const { outcome } = await pedido.userChoice;
      if (!this.lista) this._decir(outcome === 'accepted' ? 'Instalando…' : 'Instalación cancelada');
    } catch { this._ver(true); }
  }

  _ver(si) { this.guia.classList.toggle('visible', si); (si ? this.guia.querySelector('button') : this.boton).focus(); }
  _quitar() { this.lista = true; this.boton.hidden = true; this.guia.classList.remove('visible'); window.pedirInstalar = null; }

  _decir(texto) {
    if (this.portada.classList.contains('oculta')) { this.avisar(texto); return; }
    this.dice.textContent = texto;
    clearTimeout(this.fin);
    this.fin = setTimeout(() => { this.dice.textContent = ''; }, 4000);
  }
}
