import './style.css';
import { RUMBAS } from './party.js';
import { NIVELES } from './calidad.js';
import { ESCONDITE } from './police.js';
import { HAY_RED } from './multiplayer.js';
import { reloj as relojTurno } from './turno.js';
import { TEXTO, vigilarVersion } from './version.js';

const ESTRELLA = '<svg viewBox="0 0 24 24"><path d="M12 1.6l3.1 6.8 7.4.8-5.5 5 1.5 7.3L12 17.8l-6.5 3.7L7 14.2 1.500 9.200l7.4-.8z"/></svg>';
const CONTROLES = [
  ['A pie', [['WASD', 'caminar'], ['Shift', 'correr'], ['Espacio', 'saltar o trepar'], ['C', 'agacharse (sigilo)'], ['V', 'saludar o celebrar'], ['E', 'acción (o clic)'], ['F', 'subir a moto o carro']]],
  ['Hierro', [['Q', 'sacar o guardar'], ['Rueda', 'cambiar (o 4 a 8)'], ['Clic', 'disparar'], ['Clic der.', 'apuntar'], ['R', 'recargar']]],
  ['Manejando', [['WASD', 'acelerar y girar'], ['Espacio', 'freno de mano'], ['Shift', 'caballito (KLR / DR)'], ['H', 'corneta'], ['L', 'sirena (de guardia)'], ['R', 'provocar'], ['F', 'bajarse']]],
  ['General', [['K', 'golpes, modos y más'], ['G', 'un golpe al azar'], ['I', 'minitecas y celular'], ['N', 'mandado o pasajero'], ['B', 'trabajar en un puesto'], ['X', 'trato discreto'], ['1 2 3', 'mango, birra, chispa'], ['Z', 'soltar el ratón'], ['M', 'silenciar'], ['P', 'calidad gráfica'], ...(HAY_RED ? [['J', 'cártel (en sala)'], ['Y', 'hablar (en sala)'], ['U', 'voz: cerca o banda'], ['O', 'mantener o abierto']] : []), ['Tab', 'ocultar ayuda']]],
];
/** Botones de la pantalla: [tecla, código, texto, dónde ('pie' | 'manejo' | '' en ambos), dato que muestra]. */
const BOTONES = [
  ['F', 'KeyF', 'Bajarse', 'manejo'], ['H', 'KeyH', 'Corneta', 'manejo'], ['R', 'KeyR', 'Provocar', 'manejo', null, true],
  ['E', 'KeyE', 'Acción', 'pie', 'accion'], ['Q', 'KeyQ', 'Arma', '', 'glock'], ['K', 'KeyK', 'Movidas', '', 'encargo'],
  ['N', 'KeyN', 'Mandado', '', 'mandado'], ['B', 'KeyB', 'Trabajar', 'pie'], ['X', 'KeyX', 'Trato', 'pie', 'paquetes'],
  ['1', 'Digit1', 'Mango', 'pie', 'mangos'], ['2', 'Digit2', 'Birra', 'pie', 'birras'], ['3', 'Digit3', 'Chispa', 'pie', 'chispas'],
  ['C', 'KeyC', 'Agachar', 'pie', 'agachado'], ['V', 'KeyV', 'Saludar', 'pie'], ['T', 'KeyT', 'Hora', ''], ['Z', 'KeyZ', 'Ratón', '', 'raton'],
];
const MEDIO = 160; // medio lado del plano, en metros
const SUR = 250; // hasta dónde llega el plano hacia el sur
const ESCALA = 3; // px por metro del plano guardado

export class UI {
  constructor(mapa) {
    const raiz = this.raiz = document.getElementById('ui');
    raiz.innerHTML = `
      <section class="ayuda" aria-label="Controles">
        ${CONTROLES.map(([t, l]) => `<div class="${{ 'A pie': 'pie', Hierro: 'hierro', Manejando: 'manejo' }[t] ?? ''}"><h2>${t}</h2><dl>${l.map(([k, d]) => `<dt><kbd>${k}</kbd></dt><dd>${d}</dd>`).join('')}</dl></div>`).join('')}
      </section>
      <div class="calor">
        <div class="estrellas" role="img" aria-label="Nivel de búsqueda">${ESTRELLA.repeat(5)}</div>
        <div class="escondite"><i></i></div>
        <p class="cuerpo">POLICARABOBO</p>
        <p class="estado"></p>
      </div>
      <div class="datos"><b class="hora"></b><span class="momento"></span><b class="plata"></b><b class="gana"></b><b class="balas"></b></div>
      <div class="bolso"><p class="zona"></p><p class="respeto"><b></b><i><u></u></i></p><p class="lleva"></p></div>
      <div class="balance" role="status"><h2></h2><ul></ul></div>
      <section class="encargo" aria-label="Encargo"><h2></h2><ol></ol><p></p><div class="avance"><i></i></div></section>
      <div class="viaje"></div>
      <div class="mira"><i></i></div>
      <div class="discrecion"><p></p><div><i></i></div></div>
      <div class="medidor"><i></i><b></b></div>
      <p class="dialogo"></p>
      <nav class="botones" aria-label="Acciones">${BOTONES.map(([k, c, t, d]) => `<button type="button" tabindex="-1" data-tecla="${c}" class="${d}"><kbd>${k}</kbd><span>${t}</span><small></small></button>`).join('')}</nav>
      <div class="avisos" aria-live="polite"></div>
      <p class="accion"></p>
      <div class="tablero"><p class="nombre"></p><p class="vel"><b>0</b><span>km/h</span></p><div class="aguja"><i></i></div></div>
      <div class="sangre"></div>
      <div class="vida" role="img" aria-label="Vida"><i></i></div>
      <div class="aire" role="img" aria-label="Aire para correr"><i></i></div>
      <canvas class="mini" width="360" height="360"></canvas>
      <div class="preso"><p></p><span></span><ul></ul></div>
      <div class="sistema"><button type="button" data-que="pausa" aria-label="Pausa"><svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg></button><button type="button" data-que="completa" aria-label="Pantalla completa"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg></button><button type="button" data-que="tocar" aria-label="Mostrar u ocultar los controles"><svg viewBox="0 0 24 24"><circle cx="8" cy="14" r="4"/><circle cx="17" cy="9" r="2.5"/><circle cx="18" cy="17" r="1.5"/></svg></button><button type="button" data-que="graficos" class="graficos" aria-label="Cambiar la calidad gráfica"></button></div>
      <div class="telon"></div>
      <div class="portada">
        <h1>Santa Cruz</h1>
        <p class="lugar">Puerto Cabello, Venezuela</p>
        <button type="button">Arrancar</button>
        <p class="nota">Usa teclado, ratón y audífonos</p>
        <div class="opciones">
          <div class="calidad personaje" role="group" aria-label="Personaje"><button type="button" data-genero="h">Hombre</button><button type="button" data-genero="m">Mujer</button></div>
          <p class="rotulo">Calidad gráfica (cambia al instante)</p>
          <div class="calidad" role="group" aria-label="Calidad gráfica">${Object.entries(NIVELES).map(([k, n]) => `<button type="button" data-calidad="${k}">${n.nombre}</button>`).join('')}</div>
          <button type="button" class="tocar"></button>
          <button type="button" class="completa"></button>
          <button type="button" class="nueva" hidden>Partida nueva</button>
        </div>
        <dl class="resumen"></dl>
        <p class="version"><span>${TEXTO}</span></p>
      </div>`;
    const q = (s) => raiz.querySelector(s);
    this.el = {
      ayuda: q('.ayuda'), estrellas: [...raiz.querySelectorAll('.estrellas svg')], cajaE: q('.estrellas'), cuerpo: q('.cuerpo'), escondite: q('.escondite'), barra: q('.escondite i'), estado: q('.estado'),
      avisos: q('.avisos'), accion: q('.accion'), tablero: q('.tablero'), nombre: q('.nombre'), vel: q('.vel b'), aguja: q('.aguja i'), portada: q('.portada'), boton: q('.portada button'), titulo: q('.portada h1'), preso: q('.preso'), finT: q('.preso p'), finS: q('.preso span'), finL: q('.preso ul'), resT: q('.respeto b'), resI: q('.respeto u'), lleva: q('.lleva'), balance: q('.balance'), nueva: q('.nueva'), resumen: q('.resumen'), vida: q('.vida'), vidaI: q('.vida i'), sangre: q('.sangre'),
      hora: q('.hora'), zona: q('.zona'), momento: q('.momento'), plata: q('.plata'), gana: q('.gana'), discrecion: q('.discrecion'), disT: q('.discrecion p'), disI: q('.discrecion i'), balas: q('.balas'), encargo: q('.encargo'), encT: q('.encargo h2'), encL: q('.encargo ol'), encP: q('.encargo p'), encA: q('.encargo .avance'), viaje: q('.viaje'),
      mira: q('.mira'), medidor: q('.medidor'), medI: q('.medidor i'), medB: q('.medidor b'), dialogo: q('.dialogo'), aire: q('.aire'), aireI: q('.aire i'), telon: q('.telon'), nota: q('.nota'), opciones: q('.opciones'), tocar: q('.opciones .tocar'), completa: q('.opciones .completa'), sistema: q('.sistema'), botones: q('.botones'),
    };
    raiz.classList.add('en-portada');
    vigilarVersion(() => {
      const p = q('.version');
      if (p.children[1]) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = 'Hay una versión nueva: actualizar';
      b.addEventListener('click', (e) => { e.stopPropagation(); location.reload(); });
      p.append(b);
    });
    this.g = q('.mini').getContext('2d');
    this.plano = document.createElement('canvas');
    this.plano.width = MEDIO * 2 * ESCALA;
    this.plano.height = (MEDIO + SUR) * ESCALA;
    mapa.dibujarPlano(this.plano.getContext('2d'), ESCALA, MEDIO);
    this.memo = {};
    this.cadaMapa = 2; // cada cuántos cuadros se redibuja el minimapa
    this.cadaPanel = 2; // y cada cuántos se revisan los textos y las barras
    this.cuadro = 0;
    this.boton = Object.fromEntries(BOTONES.map(([, c,, , dato], i) => [dato ?? c, this.el.botones.children[i]]));
    // Los botones hacen lo mismo que su tecla; no se quedan con el foco para que Espacio no los dispare
    this.el.botones.addEventListener('mousedown', (e) => e.preventDefault());
    this.el.botones.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) this.alTocar?.(b.dataset.tecla); });
  }

  /** Texto para teclado o para pantalla táctil. */
  segun(teclado, dedos) { return this.tactil ? dedos : teclado; }

  /** al: { calidad(nivel), tocar(), completa(), pausa(), nueva() } */
  conectar(al) {
    this.el.opciones.addEventListener('click', (e) => {
      e.stopPropagation(); // tocar una opción no arranca el juego
      const b = e.target.closest('button');
      if (!b) return;
      if (b === this.el.nueva) { // hay que tocarlo dos veces: borra lo ganado
        if (b.classList.contains('seguro')) return al.nueva();
        b.classList.add('seguro');
        b.textContent = '¿Seguro? Toca otra vez';
        setTimeout(() => { b.classList.remove('seguro'); b.textContent = 'Partida nueva'; }, 3500);
        return undefined;
      }
      if (b.dataset.genero) al.personaje(b.dataset.genero); else if (b.dataset.calidad) al.calidad(b.dataset.calidad); else if (b === this.el.tocar) al.tocar(); else al.completa();
      return undefined;
    });
    this.el.sistema.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) al[b.dataset.que](); });
  }

  /** Refleja las opciones de la portada. completa: true, false o null si el navegador no la permite. */
  opciones({ calidad, tactil, genero, completa, aparato }) {
    const { opciones, tocar, completa: c, nota, sistema } = this.el;
    this.tactil = tactil;
    document.body.classList.toggle('con-tactil', tactil || aparato);
    for (const b of opciones.querySelectorAll('[data-calidad]')) b.setAttribute('aria-pressed', b.dataset.calidad === calidad);
    for (const b of this.raiz.querySelectorAll('[data-genero]')) b.setAttribute('aria-pressed', b.dataset.genero === genero);
    tocar.textContent = `Controles táctiles: ${tactil ? 'sí' : 'no'}`;
    c.hidden = sistema.children[1].hidden = completa === null;
    sistema.lastElementChild.textContent = { movil: 'Fluido', normal: 'Normal', alto: 'Alto' }[calidad];
    c.textContent = completa ? 'Salir de pantalla completa' : 'Pantalla completa';
    sistema.classList.toggle('visible', tactil || aparato);
    nota.textContent = tactil ? 'Palanca a la izquierda, botones a la derecha. Desliza para mirar' : 'Usa teclado, ratón y audífonos';
  }

  /** El resumen de la partida guardada, en la portada y en la pausa. */
  partida(p) {
    const hay = p.retomada || Object.values(p.cuentas).some(Boolean);
    this.el.nueva.hidden = this.el.resumen.hidden = !hay;
    if (p.retomada && this.raiz.classList.contains('en-portada')) this.el.boton.textContent = 'Seguir la partida';
    this.el.resumen.innerHTML = p.resumen.map(([v, t]) => `<div><dt>${v}</dt><dd>${t}</dd></div>`).join('');
  }

  /** Un cartel corto con las cuentas de lo que acaba de pasar. */
  balance(titulo, lineas, tipo = '') {
    const b = this.el.balance;
    b.firstChild.textContent = titulo;
    b.lastChild.innerHTML = lineas.map((l) => `<li>${l}</li>`).join('');
    b.className = `balance visible ${tipo}`;
    clearTimeout(this.finBalance);
    this.finBalance = setTimeout(() => b.classList.remove('visible'), 4600);
    this.alAvisar?.(tipo);
  }

  /** Se va a negro, corre `hacer` y vuelve. */
  fundido(hacer) {
    if (this.enFundido) return;
    this.enFundido = true;
    this.el.telon.classList.add('visible');
    setTimeout(() => { hacer(); this.el.telon.classList.remove('visible'); this.enFundido = false; }, 260);
  }

  dialogo(quien, texto, dura = 3) {
    const d = this.el.dialogo;
    d.replaceChildren(Object.assign(document.createElement('b'), { textContent: texto ? `${quien}: ` : quien }), texto);
    d.classList.add('visible');
    clearTimeout(this.finDialogo);
    this.finDialogo = setTimeout(() => d.classList.remove('visible'), dura * 1000);
  }

  /** Medidor de fuerza del tiro; null lo esconde. */
  medidor(v, [a, b]) {
    this._clase('medidor', 'visible', v !== null);
    if (v === null) return;
    Object.assign(this.el.medB.style, { left: `${a * 100}%`, width: `${(b - a) * 100}%` });
    this.el.medI.style.transform = `scaleX(${v})`;
    this._clase('medidor', 'bien', v >= a && v <= b);
  }

  /** Escribe un estilo solo si cambió: en el teléfono cada escritura obliga a recomponer la página. */
  _estilo(k, prop, v) { const m = `${k}:${prop}`; if (this.memo[m] !== v) { this.memo[m] = v; this.el[k].style[prop] = v; } }

  _clase(k, c, si) { const m = `${k}.${c}`; if (this.memo[m] !== si) { this.memo[m] = si; this.el[k].classList.toggle(c, si); } }

  /** Datos, encargo, mira y botones. */
  _extras({ jugador: J, bolsillo: b, armas, encargos, ciclo, hayOpcion, suelto, tratos, progreso, mandados }) {
    const e = this.el, m = !!J.vehiculo, t = encargos.tarea, u = this.boton;
    this._texto('hora', ciclo.reloj);
    this._texto('momento', ciclo.momento);
    if (this.plata !== b.plata) { // lo que entró o salió se ve un momento al lado
      const d = b.plata - (this.plata ?? b.plata);
      this.plata = b.plata;
      if (d) {
        e.gana.textContent = d > 0 ? `+${d}` : `${d}`;
        e.gana.className = `gana ${d > 0 ? 'sube' : 'baja'}`;
        clearTimeout(this.finGana);
        this.finGana = setTimeout(() => { e.gana.className = 'gana'; e.gana.textContent = ''; }, 1800);
      }
    }
    this._texto('plata', `$${b.plata}`);
    this._texto('resT', progreso.rango);
    this._estilo('resI', 'transform', `scaleX(${progreso.avance.toFixed(3)})`);
    const L = [[b.mangos, 'mango'], [b.birras, 'birra'], [b.chispas, 'chispa'], [b.paquetes, 'paquete']].filter(([n]) => n).map(([n, s]) => `${n} ${s}${n > 1 ? 's' : ''}`);
    if (armas.tiene) L.push(`${armas.esp.nombre} ${armas.balas + armas.reserva}`);
    this._texto('lleva', L.join(' · '));
    const D = tratos.discrecion;
    this._clase('discrecion', 'visible', D !== null);
    if (D !== null) {
      const nivel = D > 0.66 ? 'bien' : D > 0.38 ? 'medio' : 'mal';
      this._texto('disT', { bien: 'Discreto', medio: 'Hay gente mirando', mal: 'Muy expuesto' }[nivel]);
      for (const k of ['bien', 'medio', 'mal']) this._clase('discrecion', k, k === nivel);
      this._clase('discrecion', 'trato', tratos.avance > 0);
      this._estilo('disI', 'transform', `scaleX(${(tratos.avance || D).toFixed(2)})`);
    }
    this._texto('balas', armas.enMano ? `${armas.esp.nombre} ${armas.balas} / ${armas.reserva}` : '');
    this._clase('encargo', 'visible', !!t);
    const firma = t ? `${t.titulo}|${t.i}|${t.pasos[t.i]}|${t.pista}` : '';
    if (t && this.memo.firma !== firma) {
      e.encT.textContent = `${t.titulo} · $${t.paga}`;
      e.encL.innerHTML = t.pasos.map((p, i) => `<li class="${i < t.i ? 'hecho' : i === t.i ? 'ahora' : ''}">${p}</li>`).join('');
      e.encP.textContent = t.pista;
    }
    this.memo.firma = firma;
    if (t) { this._clase('encA', 'visible', t.avance > 0); e.encA.firstChild.style.transform = `scaleX(${t.avance})`; }
    this._clase('mira', 'visible', armas.enMano);
    this._clase('mira', 'fina', J.apuntando);
    this._clase('aire', 'visible', !m && J.aire < 0.98);
    this._estilo('aireI', 'transform', `scaleX(${J.aire.toFixed(2)})`);
    const E = J.efecto;
    this._estilo('viaje', 'opacity', Math.min(0.85, Math.max(E.mareo * 0.8, E.chispa > 0 ? 0.55 : E.bajon > 0 ? 0.35 : 0)).toFixed(2));
    this._clase('viaje', 'chispa', E.chispa > 0);
    this._clase('botones', 'manejando', m);
    this._clase('ayuda', 'manejando', m);
    this._clase('ayuda', 'armado', armas.enMano);
    this._clase('botones', 'suelto', suelto);
    const pon = (k, texto, on, off = false) => { const q = `${k}|${texto}|${on}|${off}`; if (this.memo[`b${k}`] === q) return; this.memo[`b${k}`] = q; u[k].lastChild.textContent = texto; u[k].classList.toggle('on', on); u[k].classList.toggle('nada', off); };
    pon('glock', armas.tiene ? armas.esp.nombre : 'no tienes', armas.enMano, !armas.tiene);
    pon('mandado', mandados.actual ? 'en curso' : mandados.viaje ? 'carrera' : 'buscar', !!(mandados.actual || mandados.viaje));
    pon('encargo', t ? 'activo' : 'golpes', !!t);
    for (const k of ['mangos', 'birras', 'chispas']) pon(k, `${b[k]}`, false, !b[k]);
    pon('paquetes', b.paquetes ? `${b.paquetes}` : 'buscar'); // sin mercancía guía a donde se consigue
    pon('agachado', '', J.agachado);
    pon('raton', suelto ? 'capturar' : 'soltar', suelto);
    pon('accion', '', hayOpcion, !hayOpcion);
  }

  /** La mira avisa que el tiro pegó; en rojo, que lo tumbó. */
  acierto(cayo) {
    const { mira } = this.el;
    mira.classList.add('pego');
    mira.classList.toggle('cayo', !!cayo);
    clearTimeout(this.finAcierto);
    this.finAcierto = setTimeout(() => mira.classList.remove('pego', 'cayo'), cayo ? 320 : 130);
  }

  _texto(k, v) { if (this.memo[k] !== v) { this.memo[k] = v; this.el[k].textContent = v; } }

  alternarAyuda() { this.el.ayuda.classList.toggle('oculta'); }

  portada(visible, pausa = false) {
    this.el.portada.classList.toggle('oculta', !visible);
    this.raiz.classList.toggle('en-portada', visible);
    if (pausa) { this.el.titulo.textContent = 'En pausa'; this.el.boton.textContent = 'Seguir'; }
    if (visible) this.el.boton.focus(); else this.el.boton.blur();
  }

  /** Pantalla de cierre: 'preso', 'herido' o '' para quitarla. */
  fin(como, perdido = []) {
    const { preso, finT, finS, finL } = this.el;
    if (como) finL.innerHTML = perdido.map((l) => `<li>${l}</li>`).join('');
    preso.classList.toggle('visible', !!como);
    preso.classList.toggle('herido', como === 'herido');
    if (como === 'preso') { finT.textContent = 'Te agarraron'; finS.textContent = 'PoliCarabobo te lleva para La Zulia'; }
    if (como === 'herido') { finT.textContent = 'Te tumbaron'; finS.textContent = 'Los vecinos te llevaron al ambulatorio'; }
  }

  aviso(texto, tipo = '') {
    const { avisos } = this.el;
    if (avisos.lastChild?.textContent === texto) avisos.lastChild.remove();
    const p = document.createElement('p');
    p.textContent = texto;
    p.className = tipo;
    avisos.append(p);
    while (avisos.children.length > 3) avisos.firstChild.remove();
    setTimeout(() => p.remove(), 3600);
    this.alAvisar?.(tipo);
  }

  /** datos.marcas es una función: los puntos del minimapa solo se juntan cuando toca dibujarlo. */
  actualizar(datos) {
    const q = this.cuadro++;
    if (q % this.cadaPanel === 0) this._panel(datos);
    if (q % this.cadaMapa === 0) this._minimapa(datos.jugador, datos.policia, datos.camYaw, datos.t, datos.marcas());
  }

  _panel(datos) {
    const { jugador, policia, accion, turno, carcel } = datos;
    this._extras(datos);
    this._texto('zona', datos.zona);
    const e = this.el, n = policia.estrellas, mia = policia.conmigo, oculto = n > 0 && mia && !policia.visto && policia.sinVer > 0.4;
    if (this.memo.nE !== n) { this.memo.nE = n; e.estrellas.forEach((s, i) => s.classList.toggle('on', i < n)); }
    this._clase('cajaE', 'perdiendo', oculto);
    const S = mia ? 0 : policia.sospecha;
    this._clase('escondite', 'visible', oculto || S > 0.03);
    this._clase('escondite', 'sospecha', S > 0.03);
    this._estilo('barra', 'transform', `scaleX(${(S > 0.03 ? S : Math.min(1, policia.sinVer / ESCONDITE)).toFixed(2)})`);
    this._texto('cuerpo', turno.activo ? `DE GUARDIA ${relojTurno(turno.t)}` : carcel.activa ? 'DETENIDO EN LA ZULIA' : !n ? 'POLICARABOBO' : policia.visto ? 'EN PERSECUCIÓN - POLICARABOBO' : 'EN BÚSQUEDA - POLICARABOBO');
    this._clase('cuerpo', 'activo', n > 0 || turno.activo);
    this._texto('estado', !n ? (S <= 0.03 ? '' : policia.ojo > 0 ? 'Sospecha: te están mirando' : 'Sospecha') : policia.arresto > 0.15 ? (jugador.vehiculo ? '¡Arranca, que te bajan!' : this.segun('¡Suéltate! Dale a Espacio', '¡Suéltate! Dale a Saltar')) : oculto ? 'Escondido' : 'Te están viendo');
    if (n && !mia) this._texto('estado', S > 0.03 ? 'Buscan a otro, y te están mirando' : 'Buscan a otro de la sala');
    else if (n && !policia.visto && !oculto) this._texto('estado', 'Te están buscando');
    this._texto('accion', accion);
    this._clase('accion', 'visible', !!accion);
    this._clase('vida', 'visible', jugador.vida < 99.5 || n > 1);
    this._clase('vida', 'baja', jugador.vida < 35);
    this._estilo('vidaI', 'transform', `scaleX(${(jugador.vida / 100).toFixed(2)})`);
    this._estilo('sangre', 'opacity', Math.max(jugador.herida * 0.8, jugador.vida < 35 ? 0.3 : 0).toFixed(2));
    const v = jugador.vehiculo;
    this._clase('tablero', 'visible', !!v);
    if (v) {
      this._texto('nombre', v.nombre);
      this._texto('vel', String(Math.round(v.kmh)));
      this._estilo('aguja', 'transform', `scaleX(${Math.min(1, v.rapidez / (v.esp.vmax * 1.14)).toFixed(2)})`);
    }
  }

  _minimapa(jugador, policia, yaw, t, marcas) {
    const g = this.g, R = 180, z = jugador.enVehiculo ? 2.35 : 3.1, J = jugador.pos, a = yaw + Math.PI, ca = Math.cos(a), sa = Math.sin(a);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, 360, 360);
    g.save();
    g.beginPath();
    g.arc(R, R, R - 6, 0, 7);
    g.clip();
    g.fillStyle = '#4a4436';
    g.fillRect(0, 0, 360, 360);
    g.translate(R, R);
    g.rotate(a);
    g.scale(z / ESCALA, z / ESCALA);
    g.drawImage(this.plano, -(J.x + MEDIO) * ESCALA, -(J.z + MEDIO) * ESCALA);
    g.restore();

    // Puntos: los que quedan fuera del círculo se pegan al borde
    const punto = (x, y, color, r, max = R - 20, pega = true) => {
      const dx = (x - J.x) * z, dy = (y - J.z) * z;
      let px = dx * ca - dy * sa, py = dx * sa + dy * ca;
      const d = Math.hypot(px, py);
      if (d > max && !pega) return;
      if (d > max) { px *= max / d; py *= max / d; }
      g.beginPath();
      g.arc(R + px, R + py, r, 0, 7);
      g.fillStyle = color;
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = '#1b1512';
      g.stroke();
    };
    for (const { lugar: l } of RUMBAS) punto(l.x, l.z, t % 0.8 < 0.4 ? '#a24bff' : '#ffd12e', 11);
    for (const m of marcas) punto(m.x, m.z, m.color, m.r, undefined, m.borde);
    for (const p of policia.patrullas) if (!p.retira) punto(p.v.pos.x, p.v.pos.z, (t * 2.5 + p.fase) % 1 < 0.5 ? '#ff3b2a' : '#3a78ff', p.v.esMoto ? 7 : 10);
    // Jugador
    g.save();
    g.translate(R, R);
    g.rotate(yaw - jugador.rumbo);
    g.beginPath();
    g.moveTo(0, -15); g.lineTo(10, 11); g.lineTo(0, 5); g.lineTo(-10, 11);
    g.closePath();
    g.fillStyle = '#fff6e0';
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = '#1b1512';
    g.stroke();
    g.restore();
    // Aro y norte
    g.beginPath();
    g.arc(R, R, R - 6, 0, 7);
    g.lineWidth = 8;
    g.strokeStyle = '#1b1512';
    g.stroke();
    const nx = R + sa * (R - 22), ny = R - ca * (R - 22);
    g.fillStyle = '#1b1512';
    g.beginPath(); g.arc(nx, ny, 15, 0, 7); g.fill();
    g.fillStyle = '#ffd12e';
    g.font = '700 20px Bahnschrift, "Arial Narrow", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('N', nx, ny + 1);
  }
}
