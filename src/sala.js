import { codigoValido, limpio, MAXIMO } from './multiplayer.js';
import { recordar } from './calidad.js';
import { generoGuardado } from './player.js';

const MICRO = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/><path class="tacha" d="M4 4l16 16"/></svg>';
const guardado = (k) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } };

/** Lo que se ve de la sala: el panel "Jugar con amigos" de la portada y los botones de voz durante el juego. */
export class Sala {
  /** raiz: #ui · portada: donde va el panel · red: Multijugador · voz: Voz */
  constructor(raiz, portada, opciones, red, voz, avisar, vestibulo, alPersonaje) {
    Object.assign(this, { red, voz, avisar, vestibulo, alPersonaje });
    this.visible = guardado('santacruz.visible') !== 'no'; // si mi sala sale en la lista
    this.memo = {};
    // ── Botón de la portada
    const abre = this.abre = document.createElement('button');
    abre.type = 'button';
    abre.className = 'amigos';
    abre.textContent = 'Jugar con amigos';
    abre.addEventListener('click', (e) => { e.stopPropagation(); this.ver(true); });
    opciones.prepend(abre);

    // ── Panel
    const p = this.panel = document.createElement('section');
    p.className = 'sala';
    p.setAttribute('aria-label', 'Jugar con amigos');
    p.innerHTML = `<div class="caja">
      <header><h2>Jugar con amigos</h2><button type="button" data-h="cerrar">Cerrar</button></header>
      <div class="fuera">
      <form>
        <div class="par personaje" role="group" aria-label="Personaje"><button type="button" data-genero="h">Hombre</button><button type="button" data-genero="m">Mujer</button></div>
        <label>Tu nombre<input name="nombre" maxlength="14" autocomplete="off" enterkeyhint="next" placeholder="Vecino"></label>
        <label>Tu combo o banda<input name="combo" maxlength="14" autocomplete="off" enterkeyhint="next"></label>
        <label>Código de la sala<input name="codigo" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="Si te invitaron"></label>
        <div class="fila"><button type="submit" class="fuerte">Entrar</button><button type="button" data-h="crear">Crear una sala</button><button type="button" data-h="lista" class="lista"></button></div>
        <p class="error" role="alert"></p>
        <p class="chica">Hasta ${MAXIMO} personas. Una sala «en la lista» la ve cualquiera que abra el juego; las demás, solo quien tenga el código. Las posiciones y la voz van directo entre los aparatos: juega solo con gente en la que confíes.</p>
      </form>
      <div class="activas"><p>Salas activas</p><ul class="gente"></ul><p class="chica"></p></div></div>
      <div class="dentro">
        <div>
          <p>Código de la sala</p><p class="codigo"></p>
          <div class="fila"><button type="button" class="fuerte" data-h="invitar">Invitar</button><button type="button" data-h="salir">Salir de la sala</button><button type="button" data-h="lista" class="lista"></button></div>
          <ul class="gente"></ul>
        </div>
        <div>
          <p>Micrófono</p><button type="button" data-h="micro" class="ancho"></button>
          <p>Quién me oye</p><div class="par"><button type="button" data-modo="cerca">Proximidad</button><button type="button" data-modo="banda">Banda</button></div>
          <p>Cómo hablo</p><div class="par"><button type="button" data-forma="mantener">Mantener</button><button type="button" data-forma="abierto">Abierto</button></div>
          <p class="chica explica"></p>
        </div>
      </div></div>`;
    portada.append(p);
    const q = (s) => p.querySelector(s), f = this.f = q('form').elements;
    this.e = { fuera: q('.fuera'), dentro: q('.dentro'), codigo: q('.codigo'), gente: q('.dentro .gente'), micro: q('[data-h=micro]'), explica: q('.explica'), error: q('.error'), activas: q('.activas ul'), nota: q('.activas .chica') };
    for (const b of p.querySelectorAll('[data-genero]')) b.setAttribute('aria-pressed', b.dataset.genero === generoGuardado());
    f.nombre.value = limpio(guardado('santacruz.nombre'));
    f.combo.value = limpio(guardado('santacruz.combo')) || 'Santa Cruz';
    p.addEventListener('click', (e) => { e.stopPropagation(); this._clic(e.target.closest('button')); });
    p.addEventListener('submit', (e) => { e.preventDefault(); this._entrar(true); });

    // ── Botones durante el juego
    const v = this.hud = document.createElement('div');
    v.className = 'voz';
    v.innerHTML = `<p><b></b><span></span></p>
      <button type="button" tabindex="-1" class="forma" aria-label="Mantener para hablar o micrófono abierto"><small>Hablar <kbd>O</kbd></small><b></b></button>
      <button type="button" tabindex="-1" class="modo" aria-label="Quién me oye: proximidad o banda"><small>Me oyen <kbd>U</kbd></small><b></b></button>
      <button type="button" tabindex="-1" class="micro">${MICRO}<small></small><kbd>Y</kbd></button>`;
    raiz.append(v);
    this.h = { sala: v.querySelector('p b'), quien: v.querySelector('p span'), forma: v.querySelector('.forma'), modo: v.querySelector('.modo'), micro: v.querySelector('.micro') };
    v.addEventListener('mousedown', (e) => e.preventDefault()); // sin quedarse con el foco: Espacio no debe dispararlos
    v.addEventListener('contextmenu', (e) => e.preventDefault());
    this.h.forma.addEventListener('click', () => voz.alternarForma());
    this.h.modo.addEventListener('click', () => voz.alternarModo());
    const m = this.h.micro;
    m.addEventListener('pointerdown', (e) => {
      if (!voz.listo || voz.forma !== 'mantener') return;
      try { m.setPointerCapture(e.pointerId); } catch { /* el dedo ya se levantó */ }
      this.apretado = true; // el clic que viene al soltar no cuenta
      voz.dedo = true;
      navigator.vibrate?.(8);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) m.addEventListener(t, () => { voz.dedo = false; setTimeout(() => { this.apretado = false; }, 60); }); // si soltó fuera del botón no hay clic que lo borre
    m.addEventListener('click', () => { if (this.apretado) this.apretado = false; else this.tocarMicro(); });

    // Con el enlace de una invitación, el código ya viene puesto. Al recargar para actualizar, también
    const c = codigoValido(new URLSearchParams(location.search).get('sala'));
    if (c) { f.codigo.value = c; this.ver(true); }
    this.refrescar();
  }

  ver(si) { this.panel.classList.toggle('visible', si); this.e.error.textContent = ''; this._mirar(); }

  /** La lista de salas se escucha solo mientras se está viendo. */
  _mirar() {
    if (this.panel.classList.contains('visible') && this.red.estado === 'fuera') this.vestibulo.mirar((l) => this._activas(l)); else this.vestibulo.dejar();
  }

  _activas(salas) {
    const { activas, nota } = this.e;
    nota.textContent = !salas ? 'Buscando salas…' : salas.length ? 'Toca una para entrar' : 'Ahora mismo no hay ninguna. Crea la tuya y aparece aquí';
    activas.replaceChildren(...(salas ?? []).map((s) => {
      const li = document.createElement('li'), b = document.createElement('button'), t = document.createElement('b'), n = document.createElement('small');
      b.type = 'button';
      b.dataset.sala = s.codigo;
      b.disabled = s.n >= MAXIMO;
      t.textContent = `${s.nombre} · ${s.n}/${MAXIMO}`;
      n.textContent = [s.codigo, s.zona, s.n >= MAXIMO ? 'llena' : s.golpe ? 'golpe en curso' : ''].filter(Boolean).join(' · ');
      b.append(t, n);
      li.append(b);
      return li;
    }));
  }

  /** El botón (o la Y): prende el micrófono, y en "Abierto" lo silencia o lo vuelve a abrir. */
  tocarMicro() {
    const v = this.voz;
    if (v.estado === 'apagado') v.activar();
    else if (v.listo && v.forma === 'abierto') v.poner('mudo', !v.mudo);
  }

  _clic(b) {
    if (!b || b.type === 'submit') return;
    const { red, voz } = this, h = b.dataset.h;
    if (b.dataset.genero) this.alPersonaje(b.dataset.genero);
    else if (b.dataset.sala) { this.f.codigo.value = b.dataset.sala; this._entrar(true); }
    else if (h === 'lista') { this.visible = !this.visible; recordar('santacruz.visible', this.visible ? 'si' : 'no'); this.refrescar(); }
    else if (b.dataset.modo) voz.poner('modo', b.dataset.modo);
    else if (b.dataset.forma) voz.poner('forma', b.dataset.forma);
    else if (b.dataset.id) { const r = red.remotos.get(b.dataset.id); if (r) { r.callado = !r.callado; this.refrescar(); } }
    else if (h === 'cerrar') { this.ver(false); if (red.dentro) this.panel.parentElement.querySelector('button').click(); }
    else if (h === 'crear') this._entrar(false);
    else if (h === 'invitar') this._invitar();
    else if (h === 'salir') { voz.apagar(); red.salir(); this._direccion(null); }
    else if (h === 'micro') { if (voz.listo) voz.apagar(); else voz.activar(); }
  }

  async _entrar(conCodigo) {
    const { f, red } = this, { error } = this.e, codigo = conCodigo ? codigoValido(f.codigo.value) : undefined;
    if (conCodigo && !codigo) { error.textContent = f.codigo.value ? 'Ese código no es válido: son 6 letras o números' : 'Escribe el código, o crea una sala nueva'; return; }
    document.activeElement?.blur?.();
    recordar('santacruz.nombre', limpio(f.nombre.value));
    recordar('santacruz.combo', limpio(f.combo.value));
    error.textContent = '';
    const falla = await red.entrar(codigo, f.nombre.value, f.combo.value);
    if (falla) error.textContent = falla; else if (red.sala) this._direccion(red.sala);
  }

  /** La sala queda en la dirección: al recargar (o actualizar la versión) se vuelve a la misma. */
  _direccion(sala) {
    const u = new URL(location.href);
    if (sala) { u.searchParams.set('sala', sala); this.f.codigo.value = sala; } else { u.searchParams.delete('sala'); this.f.codigo.value = ''; }
    history.replaceState(null, '', u);
  }

  async _invitar() {
    const u = new URL(location.origin + location.pathname);
    u.searchParams.set('sala', this.red.sala);
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Santa Cruz', text: `Entra a mi sala en Santa Cruz: ${this.red.sala}`, url: u.href });
      else { await navigator.clipboard.writeText(u.href); this.avisar('Enlace copiado: mándaselo a tu gente', 'bien'); this._pon('copiado', this.panel.querySelector('[data-h=invitar]'), 'Enlace copiado'); setTimeout(() => this._pon('copiado', this.panel.querySelector('[data-h=invitar]'), 'Invitar'), 2500); }
    } catch (e) { if (e.name !== 'AbortError') this.e.explica.textContent = `Copia este enlace: ${u.href}`; }
  }

  /** Cambió algo de la sala o de la voz. */
  refrescar() {
    const { red, voz, e, h } = this, d = red.dentro;
    this._mirar();
    for (const b of this.panel.querySelectorAll('.lista')) { b.textContent = `En la lista: ${this.visible ? 'sí' : 'no'}`; b.setAttribute('aria-pressed', this.visible); }
    e.fuera.hidden = d;
    e.dentro.hidden = !d;
    for (const b of e.fuera.querySelectorAll('button:not([data-sala])')) b.disabled = red.estado === 'entrando';
    e.fuera.querySelector('.fuerte').textContent = red.estado === 'entrando' ? 'Entrando…' : 'Entrar';
    this.abre.textContent = d ? `Sala ${red.sala} · ${red.lista.length + 1}` : 'Jugar con amigos';
    this.hud.classList.toggle('visible', d);
    this.hud.classList.toggle('cortada', red.estado === 'cortado');
    if (d) {
      e.codigo.textContent = red.sala;
      const quien = (r) => (r.poli ? 'de guardia' : r.cartel ? `${r.cartel.n} [${r.cartel.t}]` : r.combo), fila = (texto, combo, nota, r) => {
        const li = document.createElement('li'), t = document.createElement('span'), s = document.createElement('small');
        t.textContent = texto;
        s.textContent = [combo, nota].filter(Boolean).join(' · ');
        li.append(t, s);
        if (r) { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = r.id; b.textContent = r.callado ? 'Oír' : 'Callar'; li.append(b); }
        return li;
      };
      e.gente.replaceChildren(fila(`${red.yo.nombre} (tú)`, red.yo.combo, red.estado === 'cortado' ? 'reconectando' : ''), ...red.lista.map((r) => fila(r.nombre, quien(r), r.directo ? (r.relevo ? 'por relevo' : '') : r.sinVoz ? 'sin voz todavía, reintentando' : 'conectando la voz…', r)));
    }
    this.panel.querySelector('[data-h=cerrar]').textContent = d ? 'Jugar' : 'Cerrar';
    e.micro.textContent = { apagado: 'Prender el micrófono', pidiendo: 'Esperando el permiso…', listo: 'Apagar el micrófono' }[voz.estado];
    for (const b of this.panel.querySelectorAll('[data-modo]')) b.setAttribute('aria-pressed', b.dataset.modo === voz.modo);
    for (const b of this.panel.querySelectorAll('[data-forma]')) b.setAttribute('aria-pressed', b.dataset.forma === voz.forma);
    e.explica.textContent = `${voz.modo === 'cerca' ? 'Te oye quien esté cerca en el barrio.' : 'Te oye solo tu cártel (o tu combo, o los de guardia), a cualquier distancia.'} ${voz.forma === 'mantener' ? 'Hablas mientras aprietas el botón.' : 'Hablas sin apretar nada; el botón te silencia.'}`;
    h.modo.lastChild.textContent = voz.modo === 'cerca' ? 'Cerca' : 'Banda';
    h.forma.lastChild.textContent = voz.forma === 'mantener' ? 'Mantener' : 'Abierto';
    h.sala.textContent = red.sala ?? '';
  }

  _pon(k, el, v) { if (this.memo[k] !== v) { this.memo[k] = v; el.textContent = v; } }

  /** Cada cuadro: solo toca la página si algo cambió. */
  actualizar() {
    const { red, voz, h } = this;
    if (!red.dentro) return;
    const abierto = voz.transmite, clase = voz.estado === 'apagado' ? 'apagado' : voz.estado === 'pidiendo' ? 'pidiendo' : voz.hablando ? 'on hablando' : abierto ? 'on' : 'mudo';
    if (this.memo.clase !== clase) {
      this.memo.clase = clase;
      h.micro.className = `micro ${clase}`;
    }
    this._pon('micro', h.micro.children[1], voz.estado === 'apagado' ? 'Activar' : voz.estado === 'pidiendo' ? 'Permiso…' : voz.forma === 'mantener' ? (abierto ? 'Hablando' : 'Mantén') : abierto ? 'Abierto' : 'Silencio');
    let quien = '';
    for (const r of red.lista) if (r.hablando && r.oigo > 0.02) quien += `${quien ? ', ' : ''}${r.nombre}`;
    this._pon('quien', h.quien, red.estado === 'cortado' ? 'Reconectando…' : quien ? `Habla ${quien}` : `${red.lista.length + 1} en la sala${red.lista.some((r) => r.sinVoz) ? ' · sin voz con ' + red.lista.filter((r) => r.sinVoz).length : ''}`);
    if (this.memo.oye !== !!quien) { this.memo.oye = !!quien; this.hud.classList.toggle('oye', !!quien); }
  }
}
