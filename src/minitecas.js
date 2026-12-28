import { recordar } from './calidad.js';
import { MIAS } from './rumba.js';

/**
 * Las tres minitecas. `carpetas`: la primera de public/audio/rumba/ que tenga archivos es la que suena, así que un mix
 * puesto en la carpeta propia reemplaza solo a las pistas de respaldo. `ritmos`: lo sintetizado, si no hay nada.
 * `mix`: a quién se le debe la idea. Solo se enlaza: su audio no se copia ni se pasa por el juego.
 */
export const MINITECAS = {
  salsa: {
    nombre: 'Miniteca Salsa Baúl', corto: 'Salsa Baúl', carpetas: ['salsa_baul/', 'salsa_y_calle/'], genero: 'salsa_y_calle', ritmos: ['salsa'],
    mix: { titulo: '🔥SALSA BAUL PESAO 🔥| VOL2 🚀| DJ DOBLE AA 😎', dj: 'DJ DOBLE AA', url: 'https://youtu.be/r--Tw8PayV4' },
  },
  oldschool: {
    nombre: 'Miniteca Reggaetón Old School', corto: 'Old School', carpetas: ['reggaeton_viejo/', 'reggaeton/'], genero: 'reggaeton', ritmos: ['regueton'],
    mix: { titulo: 'Mix REGGAETON VIEJO (Old School) // Daddy Yankee, Plan B, Don Omar, Calle 13, Y MÁS // Dj RuLoX', dj: 'Dj RuLoX', url: 'https://youtu.be/aBM-571wvhM' },
  },
  moyc: { nombre: 'Miniteca MoyC (Mis Canciones)', corto: 'MoyC', carpetas: [MIAS], genero: 'reggaeton', ritmos: ['regueton', 'tropical'] },
};

const CLAVE = 'santacruz.minitecas';
const DE_FABRICA = { cancha: 'moyc', malecon: 'oldschool', licoreria: 'salsa', celular: 'moyc', prendido: false };
const SITIOS = [['cancha', 'Cancha'], ['malecon', 'Malecón'], ['licoreria', 'Licorería'], ['celular', 'Mi celular']];
const TAPA = 45; // m a los que la rumba le gana al celular

/** Qué miniteca suena en cada rumba y en el celular, y el panel para cambiarlas (I, Acciones o la mesa del DJ). */
export class Minitecas {
  constructor(raiz, fiestas, audio, avisar) {
    Object.assign(this, { fiestas, audio, avisar, abierto: null, reloj: 0 });
    let g = null;
    try { g = JSON.parse(localStorage.getItem(CLAVE)); } catch { /* guardado dañado: valores de fábrica */ }
    this.puesta = { ...DE_FABRICA };
    for (const [s] of SITIOS) if (Object.hasOwn(MINITECAS, g?.[s])) this.puesta[s] = g[s];
    this.puesta.prendido = g?.prendido === true;
    this.radio = { id: 'celular', pos: { x: 0, y: 0, z: 0 }, animo: 0 };
    for (const f of [...fiestas, this.radio]) this._vestir(f);

    const p = this.panel = document.createElement('section');
    p.className = 'movidas minitecas';
    p.setAttribute('aria-label', 'Minitecas');
    p.innerHTML = `<header><div class="lengua" role="group" aria-label="Dónde suena">${SITIOS.map(([k, t]) => `<button type="button" data-sitio="${k}">${t}</button>`).join('')}</div><button type="button" data-h="cerrar">Cerrar <kbd>I</kbd></button></header>
      <div class="hoja"><p class="dice" role="status"></p><ul>${Object.entries(MINITECAS).map(([k, m]) => `<li><div><b>${m.nombre}</b><small>${m.mix ? `Inspirada en: ${m.mix.titulo}` : 'Los temas originales de MOYC'}</small>${m.mix ? `<a href="${m.mix.url}" target="_blank" rel="noopener noreferrer">Oír el mix de ${m.mix.dj} en YouTube</a>` : ''}</div><button type="button" data-poner="${k}"></button></li>`).join('')}</ul><div class="fila"><button type="button" data-h="apagar">Apagar el celular</button></div></div>`;
    raiz.append(p);
    this.dice = p.querySelector('.dice');
    this.apagar = p.querySelector('[data-h=apagar]');
    p.addEventListener('click', (e) => {
      e.stopPropagation();
      const a = e.target.closest('a');
      if (a && !navigator.onLine) { e.preventDefault(); this.avisar('Sin internet no se puede abrir YouTube. La miniteca del juego sigue sonando'); }
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.sitio) this.abierto = b.dataset.sitio;
      else if (b.dataset.poner) this.poner(this.abierto, b.dataset.poner);
      else if (b.dataset.h === 'apagar') this.prender(false);
      else { this.cerrar(); return; }
      this._pintar();
    });
  }

  _vestir(f) {
    const m = MINITECAS[this.puesta[f.id]];
    f.miniteca = m;
    f.genero = m.genero; // lo que dice el DJ
    f.ritmos = m.ritmos;
    f.rotular?.(m.corto);
  }

  /** Va dentro del toque del jugador: el teléfono exige eso para arrancar el sonido. */
  poner(sitio, cual) {
    if (!Object.hasOwn(MINITECAS, cual)) return;
    const f = sitio === 'celular' ? this.radio : this.fiestas.find((o) => o.id === sitio), cambia = this.puesta[sitio] !== cual;
    this.puesta[sitio] = cual;
    this._vestir(f);
    if (sitio === 'celular') this.puesta.prendido = true;
    recordar(CLAVE, JSON.stringify(this.puesta));
    const r = this.audio.rumbaDe(f);
    if (cambia) r?.cambiar();
    if (sitio === 'celular') r?.tocar();
  }

  prender(si) {
    this.puesta.prendido = si;
    if (!si) this.radio.animo = 0;
    recordar(CLAVE, JSON.stringify(this.puesta));
  }

  /** La mesa del DJ: el botón de acción abre el panel en esa rumba. */
  opcion(mundo) {
    const J = mundo.jugador;
    if (J.vehiculo) return null;
    for (const f of this.fiestas) {
      const d = Math.hypot(f.cabina.x - J.pos.x, f.cabina.z - J.pos.z);
      if (d < 1.7) return { d, texto: `Cambiar la miniteca (${f.miniteca.corto})`, hacer: () => this.abrir(mundo, f.id) };
    }
    return null;
  }

  /** Lo que se está oyendo: la rumba de al lado o el celular. */
  oyendo(J) {
    if (this.radio.animo > 0) return this.radio;
    return this.fiestas.find((f) => f.suena && Math.hypot(f.pos.x - J.pos.x, f.pos.z - J.pos.z) < TAPA) ?? null;
  }

  abrir(mundo, sitio) {
    this.mundo = mundo;
    if (!this.abierto && document.pointerLockElement) { this.solto = true; mundo.liberarCursor(true); }
    const J = mundo.jugador.pos;
    this.abierto = sitio ?? this.fiestas.find((f) => Math.hypot(f.pos.x - J.x, f.pos.z - J.z) < TAPA)?.id ?? 'celular';
    this.panel.classList.add('visible');
    this._pintar();
  }

  cerrar() {
    if (!this.abierto) return;
    document.activeElement?.blur?.();
    this.abierto = null;
    this.panel.classList.remove('visible');
    if (this.solto) { this.solto = false; this.mundo.liberarCursor(false); }
  }

  actualizar(dt, J) {
    const { radio } = this;
    radio.pos.x = J.pos.x;
    radio.pos.y = J.pos.y;
    radio.pos.z = J.pos.z;
    // Junto a una rumba el celular se calla: dos músicas a la vez no se entienden y son otro MP3 que descomprimir
    radio.animo = this.puesta.prendido && !this.fiestas.some((f) => f.suena && Math.hypot(f.pos.x - J.pos.x, f.pos.z - J.pos.z) < TAPA) ? 1 : 0;
    if (this.abierto && (this.reloj -= dt) <= 0) this._pintar();
  }

  _pintar() {
    this.reloj = 0.5;
    const s = this.abierto, cel = s === 'celular', f = cel ? this.radio : this.fiestas.find((o) => o.id === s), on = !cel || this.puesta.prendido;
    for (const b of this.panel.querySelectorAll('[data-sitio]')) b.setAttribute('aria-pressed', b.dataset.sitio === s);
    for (const b of this.panel.querySelectorAll('[data-poner]')) {
      const es = on && b.dataset.poner === this.puesta[s], t = es ? 'Puesta' : 'Poner';
      b.setAttribute('aria-pressed', es);
      if (b.textContent !== t) b.textContent = t;
    }
    this.apagar.hidden = !cel || !on;
    const suena = this.audio.rumbaDe(f)?.suena, callada = cel ? !f.animo : !f.suena;
    const t = !on ? 'El celular está apagado. Pon una miniteca y te acompaña por el barrio.' : `${f.miniteca.nombre}${suena ? `: ${suena}` : ''}${callada ? (cel ? '. En silencio mientras estés en una rumba' : '. Ahora está callada') : ''}`;
    if (this.dice.textContent !== t) this.dice.textContent = t;
  }
}
