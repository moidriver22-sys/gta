import { GOLPES } from './robrun.js';
import { zonaDe } from './lugares.js';
import { COLORES_CARTEL, siglas } from './cartel.js';
import { limpio, HAY_RED } from './multiplayer.js';
import { reloj } from './turno.js';
import { MODOS } from './modos.js';
import { ARSENAL, ORDEN } from './arsenal.js';

const RIESGO = ['', 'Riesgo bajo', 'Riesgo medio', 'Riesgo alto'];
const guardado = (k) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } };
const el = (tipo, clase, texto) => { const n = document.createElement(tipo); if (clase) n.className = clase; if (texto !== undefined) n.textContent = texto; return n; };
const boton = (texto, dato, clase = '') => { const b = el('button', clase, texto); b.type = 'button'; Object.assign(b.dataset, dato); return b; };

/** El panel "Movidas" (K o el menú Acciones): escoger golpe, armar el cártel y tomar la guardia. */
export class Movidas {
  constructor(raiz) {
    this.abierto = null; // golpes | modos | armas | cartel | guardia
    this.reloj = 0;
    const p = this.panel = el('section', 'movidas');
    p.setAttribute('aria-label', 'Movidas');
    p.innerHTML = `<header><div class="lengua" role="group" aria-label="Movidas"><button type="button" data-ver="golpes">Golpes</button><button type="button" data-ver="modos">Modos</button><button type="button" data-ver="armas">Armas</button><button type="button" data-ver="cartel">Cártel</button><button type="button" data-ver="guardia">Policía</button></div><button type="button" data-h="cerrar">Cerrar <kbd>K</kbd></button></header>
      <div class="hoja golpes"><p class="dice"></p><ul></ul></div>
      <div class="hoja modos"><p class="dice"></p><ul></ul><div class="fila"></div></div>
      <div class="hoja armas"><p class="dice"></p><ul></ul></div>
      <div class="hoja cartel"><p class="dice"></p>
        <form><label>Nombre del cártel<input name="nombre" maxlength="18" autocomplete="off" enterkeyhint="next"></label><label>Etiqueta<input name="etiqueta" maxlength="4" autocomplete="off" autocapitalize="characters" enterkeyhint="go"></label><button type="submit" class="fuerte">Fundar</button><p class="error" role="alert"></p></form>
        <ul></ul><div class="fila"></div></div>
      <div class="hoja guardia"><p class="dice"></p><ul></ul><div class="fila"></div></div>`;
    raiz.append(p);
    const q = (s) => p.querySelector(s);
    this.h = Object.fromEntries(['golpes', 'modos', 'armas', 'cartel', 'guardia'].map((k) => [k, { caja: q(`.hoja.${k}`), dice: q(`.hoja.${k} .dice`), lista: q(`.hoja.${k} ul`), fila: q(`.hoja.${k} .fila`) }]));
    this.form = q('form');
    this.form.elements.nombre.value = limpio(guardado('santacruz.cartel'), 18);
    this.form.elements.etiqueta.value = limpio(guardado('santacruz.etiqueta'), 4);
    p.addEventListener('click', (e) => { e.stopPropagation(); this._clic(e.target.closest('button')); });
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = this.form.elements, falla = this.mundo.cartel.crear(f.nombre.value, f.etiqueta.value);
      this.form.querySelector('.error').textContent = falla;
      if (!falla) document.activeElement?.blur?.();
      this._pintar(true);
    });
    this.form.elements.nombre.addEventListener('input', () => { this.form.elements.etiqueta.placeholder = siglas(this.form.elements.nombre.value); });
  }

  abrir(cual, mundo) {
    this.mundo = mundo;
    if (!this.abierto) { this.solto = !!document.pointerLockElement; if (this.solto) mundo.liberarCursor(true); }
    this.abierto = cual;
    mundo.cartel.alCambiar = () => this._pintar(true);
    this.panel.classList.add('visible');
    this._pintar(true);
  }

  cerrar() {
    if (!this.abierto) return;
    document.activeElement?.blur?.();
    this.abierto = null;
    this.panel.classList.remove('visible');
    if (this.solto) this.mundo.liberarCursor(false);
  }

  _clic(b) {
    if (!b || b.type === 'submit') return;
    const { mundo: M } = this, d = b.dataset, { cartel, turno, encargos } = M;
    if (d.ver) { this.abrir(d.ver, M); return; }
    if (d.h === 'cerrar') this.cerrar();
    else if (d.golpe) { if (encargos.escoger(+d.golpe, M)) this.cerrar(); }
    else if (d.modo) { if (M.modos.pedir(+d.modo, M)) this.cerrar(); }
    else if (d.h === 'entrar') { M.modos.unirse(M); if (M.modos.voy) this.cerrar(); }
    else if (d.h === 'dejarModo') M.modos.salir(M, 'Dejaste el modo');
    else if (d.h === 'pana') { if (M.rivales.llamarPana(M)) this.cerrar(); }
    else if (d.compra) M.contactos.comprar(d.compra, M);
    else if (d.h === 'dejar') encargos.aceptar(M);
    else if (d.invita) { const r = M.multi.remotos.get(d.invita); if (r) { cartel.invitar(r); b.disabled = true; } }
    else if (d.unirse) { const o = cartel.todos().find((c) => c.cartel.id === d.unirse); if (o) cartel.unirse(o.cartel); }
    else if (d.h === 'aceptar') cartel.aceptar();
    else if (d.h === 'salirse') cartel.salir();
    else if (d.h === 'guardia') { this.cerrar(); turno.entrar(M); }
    else if (d.h === 'entregar') { this.cerrar(); turno.salir(M, 'Entregaste la guardia'); }
    this._pintar(true);
  }

  /** Cada cuadro con el panel abierto: se repinta dos veces por segundo, y solo lo que cambió. */
  actualizar(dt) { if (this.abierto && (this.reloj -= dt) <= 0) this._pintar(); }

  _pintar(ya) {
    if (!this.abierto) return;
    this.reloj = 0.5;
    for (const b of this.panel.querySelectorAll('[data-ver]')) b.setAttribute('aria-pressed', b.dataset.ver === this.abierto);
    for (const k in this.h) this.h[k].caja.hidden = k !== this.abierto;
    this[`_${this.abierto}`](this.h[this.abierto], ya);
  }

  /** Cambia los renglones solo si dicen otra cosa: así un toque no cae sobre un botón que se acaba de rehacer. */
  _filas(h, filas, botones = []) {
    const firma = JSON.stringify([filas, botones]);
    if (h.firma === firma) return;
    h.firma = firma;
    h.lista.replaceChildren(...filas.map(([titulo, nota, b, color]) => {
      const li = el('li'), t = el('div');
      const n = el('b', '', titulo);
      if (color) n.style.color = color;
      t.append(n, el('small', '', nota));
      li.append(t);
      if (b) { const o = boton(...b); if (b[3]) o.disabled = true; li.append(o); }
      return li;
    }));
    h.fila?.replaceChildren(...botones.map((b) => boton(...b)));
  }

  _golpes(h) {
    const { mundo: M } = this, a = M.encargos.actual, no = M.encargos.impide(M);
    h.dice.textContent = no || (a ? (M.encargos.conBotin ? `Llevas el botín: entrega en ${a.destino.nombre}` : `En marcha: ${a.g.nombre}`) : 'Escoge uno, o llega al sitio y dale de una vez. La plata se cobra al entregar.');
    const filas = M.encargos.oferta(M).sort((x, y) => x.g.riesgo - y.g.riesgo || x.d - y.d).map(({ g, i, d, falta }) => [g.nombre, `${RIESGO[g.riesgo]} · $${g.paga[0]} a $${g.paga[1]} · ${zonaDe(g.x, g.z)} · ${falta || `${Math.round(d / 10) * 10} m`}`,
      a?.i === i ? ['Dejar', { h: 'dejar' }] : ['Ir', { golpe: i }, '', !!(no || falta || M.encargos.conBotin)]]);
    this._filas(h, filas);
  }

  _modos(h) {
    const { mundo: M } = this, { modos: G, multi, rivales } = M, A = G.actual, no = G.impide(M), corre = A && !A.fase;
    const van = corre ? multi.lista.filter((r) => r.enModo).map((r) => r.nombre) : [];
    h.dice.textContent = no || (corre ? `${MODOS[A.tipo].nombre} en marcha. Participan: ${[G.voy && 'tú', ...van].filter(Boolean).join(', ') || 'nadie'}` : multi.lista.length ? 'Lo juegan juntos los que se unan. Si nadie anda en cártel, la voz en «Banda» les llega a todos los del modo.' : 'También se juegan solo. Llama a un pana para que te cubra.');
    const filas = MODOS.slice(1).map((m, i) => [m.nombre, `${m.nota}. Hasta $${m.paga}`, corre && A.tipo === i + 1 ? (G.voy ? ['Dejar', { h: 'dejarModo' }] : ['Unirme', { h: 'entrar' }, 'fuerte', !!no]) : ['Jugar', { modo: i + 1 }, '', !!(no || A)]]);
    if (!multi.lista.length) filas.push(['Llamar un pana', rivales.impidePana(M) || 'Te cubre a pie y dispara desde el puesto de atrás. $25', ['Llamar', { h: 'pana' }, '', !!rivales.impidePana(M)]]);
    this._filas(h, filas);
  }

  _armas(h) {
    const { armas: A, bolsillo: b, contactos } = this.mundo, v = contactos.vendedor(this.mundo);
    h.dice.textContent = v ? `${v.nombre} te muestra lo que tiene. Llevas $${b.plata}.` : 'Se compran cara a cara: busca a El Catire en el terreno o a La Morocha al oeste.';
    this._filas(h, ORDEN.map((k) => {
      const e = ARSENAL[k], m = A.mias[k], p = m ? e.cuesta : e.precio;
      return [e.nombre, `${e.nota} · daño ${e.dano}${e.balas > 1 ? `×${e.balas}` : ''} · alcance ${e.alcance} m · ${m ? `${m.balas + m.reserva} balas` : e.mano ? 'una mano' : 'dos manos'}`, [m ? `Balas $${p}` : `$${p}`, { compra: k }, '', !v || b.plata < p]];
    }));
  }

  _cartel(h) {
    const { cartel: C, multi } = this.mundo, { mio } = C, inv = C.invitacion;
    this.form.hidden = !multi.dentro || !!mio;
    if (!multi.dentro) {
      h.dice.textContent = HAY_RED ? 'El cártel se arma con los amigos conectados. Pausa el juego y entra a una sala en «Jugar con amigos».' : 'Esta versión no tiene salas configuradas.';
      this._filas(h, []);
      return;
    }
    h.dice.textContent = mio ? `${mio.n} [${mio.t}]. La voz en «Banda» les llega solo a ustedes, y cada quien cobra su parte cuando uno entrega.` : 'Funda uno o únete al de un amigo.';
    const filas = [];
    if (mio) {
      const color = COLORES_CARTEL[mio.k];
      filas.push([`${multi.yo.nombre} (tú)`, this.mundo.encargos.conBotin ? 'lleva el botín' : 'en la sala', null, color]);
      for (const r of multi.lista) {
        const mismo = r.cartel?.id === mio.id;
        const nota = r.poli ? 'de guardia en PoliCarabobo' : r.preso ? 'preso en La Zulia' : r.golpe ? `${r.golpe[1] === 1 ? 'dando el golpe' : 'huyendo con el botín'}: ${GOLPES[r.golpe[0]].nombre}` : mismo ? zonaDe(r.pos.x, r.pos.z) : r.cartel ? `en ${r.cartel.n}` : 'sin cártel';
        filas.push([r.nombre, nota, mismo || r.poli ? null : ['Invitar', { invita: r.id }], mismo ? color : undefined]);
      }
    } else for (const o of C.todos()) filas.push([`${o.cartel.n} [${o.cartel.t}]`, o.gente.join(', '), ['Unirse', { unirse: o.cartel.id }], COLORES_CARTEL[o.cartel.k]]);
    this._filas(h, filas, [inv && [`Aceptar: ${inv.cartel.n}, de ${inv.de}`, { h: 'aceptar' }, 'fuerte'], mio && ['Salir del cártel', { h: 'salirse' }]].filter(Boolean));
  }

  _guardia(h) {
    const { mundo: M } = this, { turno: T, multi } = M, no = T.activo ? '' : T.impide(M);
    h.dice.textContent = T.activo ? `De guardia. Te quedan ${reloj(T.t)}.` : no || `Un turno de ${multi.lista.length ? '3' : '4'} minutos con uniforme y patrulla. Atiende las alarmas y arresta a los que roban o huyen.`;
    const filas = [['Arrestos', 'Acércate a pie y usa el botón de acción. Si huye en carro, pégale la patrulla 3 segundos para cerrarle el paso.'], ['Sirena', 'Tecla L o el botón Sirena, manejando la patrulla.'], ['La placa', 'Tres faltas con el uniforme puesto y te la quitan.']];
    for (const r of multi.lista) if (r.poli) filas.unshift([r.nombre, 'de guardia', null, '#7fb2ff']);
    this._filas(h, filas, [T.activo ? ['Entregar la guardia', { h: 'entregar' }] : !no && ['Entrar de guardia', { h: 'guardia' }, 'fuerte']].filter(Boolean));
  }
}
