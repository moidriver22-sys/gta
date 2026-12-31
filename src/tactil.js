import { clamp } from './utils.js';

const RADIO = 54; // px que recorre la palanca
const MUERTA = 0.14;
const GIRO = [2.5, 1.7]; // cuánto mueve la cámara cada px del dedo, comparado con el ratón

/** Botones: [código, texto, clase, si además gira la cámara al arrastrar]. */
const BOTONES = [
  ['KeyW', 'Acelerar', 'gas grande'], ['KeyS', 'Freno', 'freno'], ['Space', 'Derrape', 'derrape'], ['ShiftLeft', 'Caballito', 'caballito'],
  ['KeyH', 'Corneta', 'corneta'], ['KeyR', 'Provocar', 'provocar'], ['KeyL', 'Sirena', 'sirena'], ['KeyF', 'Bajar', 'subir'],
  ['Clic', 'Disparar', 'fuego grande', true], ['KeyE', 'Acción', 'usar'], ['Space', 'Saltar', 'saltar'], ['Mira', 'Apuntar', 'mirar'], ['KeyR', 'Recargar', 'recargar'], ['Cambiar', 'Arma', 'cambiar'],
];

/** La capa de controles para jugar con los dedos: palanca, cámara, botones y menú de acciones. */
export class Tactil {
  constructor(raiz, entrada, acciones) {
    this.entrada = entrada;
    this.acciones = acciones;
    this.dedos = new Map(); // pointerId → { tipo, x, y, boton }
    this.activo = false;
    const el = this.el = document.createElement('div');
    el.className = 'tactil';
    el.innerHTML = `
      <div class="palanca"><i></i></div>
      <div class="racimo">${BOTONES.map(([c, t, k, g]) => `<button type="button" tabindex="-1" data-codigo="${c}" class="${k}"${g ? ' data-gira' : ''}>${t}</button>`).join('')}<button type="button" tabindex="-1" class="abrir">Acciones</button></div>
      <section class="menu" aria-label="Acciones">${acciones.lista.map((a) => `<button type="button" tabindex="-1" data-accion="${a.id}"><b>${a.texto}</b><small></small></button>`).join('')}</section>`;
    raiz.prepend(el);
    this.palanca = el.querySelector('.palanca');
    this.perilla = this.palanca.firstElementChild;
    this.menu = el.querySelector('.menu');
    this.b = Object.fromEntries([...el.querySelectorAll('.racimo button')].map((b) => [b.classList[0], b]));
    this.memo = {};
    el.addEventListener('pointerdown', (e) => this._baja(e));
    el.addEventListener('pointermove', (e) => this._mueve(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, (e) => this._sube(e));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    entrada.alSoltar = () => this._olvidar();
  }

  _baja(e) {
    e.preventDefault();
    const b = e.target.closest('button'), d = { tipo: 'mira', x: e.clientX, y: e.clientY, boton: null };
    if (b?.dataset.accion) { this.acciones.lista.find((a) => a.id === b.dataset.accion).hacer(); this._abrir(false); return; }
    if (b?.classList.contains('abrir')) { this._abrir(!this.abierto); return; }
    if (this.abierto) { this._abrir(false); if (!b) return; }
    try { this.el.setPointerCapture(e.pointerId); } catch { /* el dedo ya se levantó */ }
    if (b) {
      Object.assign(d, { tipo: 'boton', boton: b, gira: 'gira' in b.dataset });
      b.classList.add('hundido');
      this._codigo(b.dataset.codigo, true);
      navigator.vibrate?.(8);
    } else if (e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.3 && ![...this.dedos.values()].some((o) => o.tipo === 'palanca')) {
      d.tipo = 'palanca'; // la palanca nace donde cae el dedo
      this.palanca.style.left = `${clamp(e.clientX, RADIO + 14, innerWidth)}px`;
      this.palanca.style.top = `${clamp(e.clientY, 0, innerHeight - RADIO - 10)}px`;
      this.palanca.classList.add('viva');
    }
    this.dedos.set(e.pointerId, d);
  }

  _mueve(e) {
    const d = this.dedos.get(e.pointerId);
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (d.tipo === 'palanca') {
      const l = Math.hypot(dx, dy), k = l > RADIO ? RADIO / l : 1, f = Math.min(1, l / RADIO), u = f < MUERTA ? 0 : (f - MUERTA) / (1 - MUERTA) / (l || 1), p = this.entrada.palanca;
      p.x = dx * u;
      p.y = -dy * u;
      this.perilla.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      return;
    }
    if (d.tipo === 'boton' && !d.gira) return;
    d.x = e.clientX;
    d.y = e.clientY;
    const fino = this.entrada.boton[2] ? 0.45 : 1;
    this.entrada.mx += dx * GIRO[0] * fino;
    this.entrada.my += dy * GIRO[1] * fino;
  }

  _sube(e) {
    const d = this.dedos.get(e.pointerId);
    if (!d) return;
    this.dedos.delete(e.pointerId);
    if (d.tipo === 'palanca') this._centrar();
    if (d.boton && ![...this.dedos.values()].some((o) => o.boton === d.boton)) { d.boton.classList.remove('hundido'); this._codigo(d.boton.dataset.codigo, false); }
  }

  _codigo(c, baja) {
    const E = this.entrada;
    if (c === 'Mira') { if (baja) E.boton[2] = !E.boton[2]; } // se queda apuntando hasta el próximo toque
    else if (baja) E.bajar(c); else E.subir(c);
  }

  _centrar() {
    this.entrada.palanca.x = this.entrada.palanca.y = 0;
    this.perilla.style.transform = '';
    this.palanca.style.left = this.palanca.style.top = '';
    this.palanca.classList.remove('viva');
  }

  _olvidar() {
    for (const d of this.dedos.values()) d.boton?.classList.remove('hundido');
    this.dedos.clear();
    this._centrar();
    this._abrir(false);
  }

  _abrir(si) {
    this.abierto = si;
    this.menu.classList.toggle('visible', si);
    this.b.abrir.classList.toggle('on', si);
    if (si) this.acciones.lista.forEach((a, i) => { this.menu.children[i].lastChild.textContent = a.detalle?.() ?? ''; });
  }

  mostrar(si) {
    this.activo = si;
    this.entrada.tactil = si;
    this.entrada.soltar();
    this.el.classList.toggle('visible', si);
  }

  _ver(k, si) { if (this.memo[k] !== si) { this.memo[k] = si; this.b[k].hidden = !si; } }
  _on(k, si) { const m = `on${k}`; if (this.memo[m] !== si) { this.memo[m] = si; this.b[k].classList.toggle('on', si); } }

  /** Solo se ven los botones que sirven en ese momento. */
  actualizar({ vehiculo, deAtras, tiene, conBalon, enMano, hayOpcion, hayVehiculo, jugandoCartas, sirena, sirenaOn }) {
    if (!this.activo) return;
    const m = !!vehiculo;
    if (this.memo.iba !== m) { // al subirse o bajarse, lo que estaba apretado deja de contar
      this.memo.iba = m;
      for (const d of this.dedos.values()) if (d.boton) this._codigo(d.boton.dataset.codigo, false);
    }
    const pie = !m && !jugandoCartas, al = m && !deAtras, moto = al && vehiculo.esMoto, tira = m && !jugandoCartas && enMano;
    for (const k of ['gas', 'freno', 'derrape']) this._ver(k, al);
    this._ver('corneta', al && !tiene); // con arma, ese puesto es para sacarla y cambiarla
    this._ver('provocar', al && !sirena && !tira);
    this._ver('sirena', al && sirena && !tira);
    this._ver('cambiar', tiene && !jugandoCartas && !conBalon);
    if (this.memo.al !== al) { this.memo.al = al; this.el.classList.toggle('al-volante', al); this.b.fuego.classList.toggle('grande', !al); }
    this._on('sirena', sirenaOn);
    this._ver('caballito', moto && !!vehiculo.esp.caballito);
    this._ver('subir', m || (pie && hayVehiculo));
    if (this.memo.deSubir !== m) { this.memo.deSubir = m; this.b.subir.textContent = m ? 'Bajar' : 'Subir'; }
    this._ver('fuego', tira || (pie && (enMano || conBalon)));
    if (this.memo.deFuego !== conBalon) { this.memo.deFuego = conBalon; this.b.fuego.textContent = conBalon ? 'Lanzar' : 'Disparar'; }
    this._ver('usar', pie && !conBalon);
    const grande = !(enMano || conBalon);
    if (this.memo.grande !== grande) { this.memo.grande = grande; this.b.usar.classList.toggle('grande', grande); }
    this._on('usar', hayOpcion);
    this._ver('saltar', pie);
    this._ver('mirar', (pie || deAtras) && enMano);
    this._ver('recargar', (pie || deAtras) && enMano);
    this._on('mirar', this.entrada.boton[2]);
    this._ver('abrir', !jugandoCartas);
    if (!enMano && this.entrada.boton[2]) this.entrada.boton[2] = false;
  }
}
