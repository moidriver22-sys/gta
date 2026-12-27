// ───────────────────────── Reglas ─────────────────────────
// Caída a dos manos, versión sencilla: cuarenta cartas, tres por mano, se gana con 24 puntos.
const ORDEN = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];
const PALOS = ['oros', 'copas', 'espadas', 'bastos'];
export const META = 24;
/** Lo que vale una caída o una ronda según la carta. */
const vale = (n) => (n < 10 ? 1 : n - 8);
const pos = (n) => ORDEN.indexOf(n);

/** Canto de una mano de tres cartas, o null. */
export function canto(mano) {
  const p = mano.map((c) => pos(c.n)).sort((a, b) => a - b), [a, b, c] = p;
  if (a === c) return { nombre: 'Trivilín', puntos: 5, fuerza: 500 + c };
  if (a + 1 === b && b + 1 === c) return { nombre: 'Patrulla', puntos: 6, fuerza: 400 + c };
  if (a === b || b === c) {
    const par = b, otra = a === b ? c : a;
    return Math.abs(par - otra) === 1 ? { nombre: 'Vigía', puntos: 7, fuerza: 450 + par } : { nombre: 'Ronda', puntos: vale(ORDEN[par]), fuerza: 100 + par };
  }
  return null;
}

export class Partida {
  constructor(azar = Math.random) {
    this.azar = azar;
    this.puntos = [0, 0]; // 0 tú, 1 el rival
    this.mano = 1; // quién reparte
    this.sucesos = [];
    this.repartir();
  }

  _di(texto, quien = null, suma = 0) { if (suma) this.puntos[quien] += suma; this.sucesos.push({ texto, quien, suma }); }

  repartir() {
    const m = this.mazo = PALOS.flatMap((palo) => ORDEN.map((n) => ({ n, palo })));
    for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(this.azar() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
    this.mesa = [];
    while (this.mesa.length < 4) { // la mesa arranca sin cartas repetidas
      const i = m.findIndex((c) => !this.mesa.some((o) => o.n === c.n));
      this.mesa.push(...m.splice(i, 1));
    }
    this.llevadas = [0, 0];
    this.ultima = null; // la carta que acaba de poner el otro
    this.ultimoLleva = 0;
    this.vistas = this.mesa.map((c) => c.n);
    this.mano = 1 - this.mano;
    this._dar();
  }

  _dar() {
    this.manos = [this.mazo.splice(0, 3), this.mazo.splice(0, 3)];
    this.turno = 1 - this.mano;
    const [a, b] = this.manos.map(canto);
    if (a || b) { const q = !b || (a && a.fuerza >= b.fuerza) ? 0 : 1, c = q ? b : a; this._di(`${c.nombre}`, q, c.puntos); }
  }

  /** Cartas que se llevaría `c` de la mesa: su igual y la escalera que sigue. */
  lleva(c) {
    const i = this.mesa.find((o) => o.n === c.n);
    if (!i) return [];
    const l = [i];
    for (let k = pos(c.n) + 1; k < 10; k++) { const s = this.mesa.find((o) => o.n === ORDEN[k]); if (!s) break; l.push(s); }
    return l;
  }

  jugar(q, i) {
    if (this.turno !== q || this.ganador !== undefined || !this.manos[q][i]) return false;
    const [c] = this.manos[q].splice(i, 1), l = this.lleva(c);
    this.vistas.push(c.n);
    if (l.length) {
      if (this.ultima?.n === c.n) this._di('¡Caída!', q, vale(c.n));
      this.mesa = this.mesa.filter((o) => !l.includes(o));
      this.llevadas[q] += l.length + 1;
      this.ultimoLleva = q;
      this.ultima = null;
      if (!this.mesa.length && (this.mazo.length || this.manos.some((m) => m.length))) this._di('¡Mesa limpia!', q, 4);
    } else { this.mesa.push(c); this.ultima = c; }
    this.turno = 1 - q;
    if (this._gano()) return true;
    if (!this.manos[0].length && !this.manos[1].length) {
      if (this.mazo.length) this._dar();
      else {
        this.llevadas[this.ultimoLleva] += this.mesa.length;
        this.mesa = [];
        this.llevadas.forEach((n, k) => { if (n > 20) this._di(`${n} cartas llevadas`, k, n - 20); });
        if (!this._gano()) { this._di('Se baraja otra vez'); this.repartir(); }
      }
      this._gano();
    }
    return true;
  }

  _gano() {
    if (this.ganador === undefined && Math.max(...this.puntos) >= META) this.ganador = this.puntos[0] >= this.puntos[1] ? 0 : 1;
    return this.ganador !== undefined;
  }

  /** Jugada del rival: caída, lo que más lleve o botar la más quemada. */
  pensar(q) {
    const m = this.manos[q], nota = (c) => {
      const l = this.lleva(c);
      if (l.length) return 10 + l.length * 2 + (this.ultima?.n === c.n ? 5 + vale(c.n) : 0) + (l.length === this.mesa.length ? 8 : 0);
      return this.vistas.filter((n) => n === c.n).length * 2 - vale(c.n) + (m.filter((o) => o.n === c.n).length > 1 ? 1 : 0);
    };
    return m.map((c, i) => [nota(c), i]).sort((a, b) => b[0] - a[0])[0][1];
  }
}

// ───────────────────────── Mesa en pantalla ─────────────────────────
const SIGNO = { oros: '●', copas: '♥', espadas: '♠', bastos: '♣' };
const FIGURA = { 10: 'sota', 11: 'caballo', 12: 'rey' };
const naipe = (c, extra = '') => `<span class="naipe ${c.palo} ${extra}" aria-label="${c.n} de ${c.palo}"><b>${c.n}</b><i>${SIGNO[c.palo]}</i><small>${FIGURA[c.n] ?? c.palo}</small></span>`;

const CHUY = {
  suma: ['¡Esa es mía, papá!', '¡Caíste, muchacho!', 'Por viejo sé más que por diablo.', '¡Así se juega en Santa Cruz!'],
  pierde: ['¡Ah, malaya!', 'Tuviste suerte, nada más.', 'Bien jugada, no lo niego.', 'Déjame ver esas cartas…'],
  gano: ['¡Eso es pa que aprendas!', '¡Otra, que estoy caliente!', 'Treinta años en esta mesa, mijo.'],
  perdio: ['¡Me ganaste! Yajaira, una fría pa el pana.', 'Me estoy poniendo viejo…', '¡Revancha, revancha!'],
};

/** La interfaz por turnos: cartas con clic o con 1, 2 y 3. */
export class MesaCaida {
  constructor(raiz) {
    this.el = document.createElement('section');
    this.el.className = 'caida';
    this.el.setAttribute('aria-label', 'Partida de caída');
    raiz.append(this.el);
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.carta) this._mia(+b.dataset.carta);
      else if (b.dataset.que === 'otra') this._nueva();
      else this.cerrar();
    });
    this.abierta = false;
    this.cuenta = { jugadas: 0, ganadas: 0, seguidas: 0 };
    this.gesto = 0;
  }

  abrir(mundo, alCerrar) {
    this.mundo = mundo;
    this.alCerrar = alCerrar;
    this.abierta = true;
    this.el.classList.add('visible');
    this._nueva();
  }

  /** Don Chuy comenta la partida. */
  _chuy(que, siempre = false) {
    if (!siempre && Math.random() < 0.45) return;
    const l = CHUY[que];
    this.gesto = 1.1; // manotea en la mesa; lo dibuja cancha.js
    this.mundo.voces.frase('Don Chuy', l[Math.floor(Math.random() * l.length)]);
  }

  cerrar() {
    if (!this.abierta) return;
    this.abierta = false;
    this.el.classList.remove('visible');
    this.alCerrar?.(this.p.ganador === 0);
  }

  _nueva() { this.p = new Partida(); this.dicho = []; this.espera = 1.1; this.premio = false; this._contar(); this._pintar(); }

  _mia(i) {
    if (this.p.turno !== 0 || !this.p.jugar(0, i)) return;
    this.mundo.audio.carta();
    this.espera = 1.2;
    this._contar();
    this._pintar();
  }

  _contar() {
    for (const s of this.p.sucesos.splice(0)) {
      this.dicho.unshift(`${s.quien === null ? '' : s.quien ? 'Don Chuy: ' : 'Tú: '}${s.texto}${s.suma ? ` +${s.suma}` : ''}`);
      if (s.suma && s.quien === 0) this.mundo.audio.aviso(true);
      if (s.suma) this._chuy(s.quien ? 'suma' : 'pierde');
    }
    this.dicho.length = Math.min(4, this.dicho.length);
    if (this.p.ganador === undefined || this.premio) return;
    this.premio = true;
    const gane = this.p.ganador === 0, C = this.cuenta;
    C.jugadas++;
    if (gane) { C.ganadas++; C.seguidas++; this.mundo.bolsillo.birras++; this.mundo.progreso.sumar(2 + Math.min(3, C.seguidas), 'caída'); } else C.seguidas = 0;
    this._chuy(gane ? 'perdio' : 'gano', true);
  }

  actualizar(dt, entrada) {
    if (!this.abierta) return;
    if (entrada.pulsada('Escape') || entrada.pulsada('KeyF')) { this.cerrar(); return; }
    for (const i of [0, 1, 2]) if (entrada.pulsada(`Digit${i + 1}`)) this._mia(i);
    const { p } = this;
    if (p.ganador !== undefined || p.turno !== 1 || (this.espera -= dt) > 0) return;
    p.jugar(1, p.pensar(1));
    this.espera = 1.2;
    this.mundo.audio.carta();
    this._contar();
    this._pintar();
  }

  _pintar() {
    const { p } = this, fin = p.ganador !== undefined;
    this.el.innerHTML = `
      <header><h2>Caída</h2><p>Tú <b>${p.puntos[0]}</b> · Don Chuy <b>${p.puntos[1]}</b> <small>a ${META}${this.cuenta.jugadas ? ` · llevas ${this.cuenta.ganadas} de ${this.cuenta.jugadas}` : ''}</small></p><button type="button" data-que="salir">Levantarse <kbd>F</kbd></button></header>
      <div class="fila rival">${p.manos[1].map(() => '<span class="naipe tapada"></span>').join('')}</div>
      <div class="fila mesa">${p.mesa.map((c) => naipe(c, c === p.ultima ? 'nueva' : '')).join('') || '<em>Mesa vacía</em>'}</div>
      <div class="fila">${fin ? `<p class="gano">${p.ganador ? 'Ganó Don Chuy' : '¡Ganaste! Don Chuy te brinda una birra'}</p><button type="button" class="otra" data-que="otra">Otra partida</button>`
    : p.manos[0].map((c, i) => `<button type="button" class="carta ${p.lleva(c).length ? 'lleva' : ''}" data-carta="${i}" ${p.turno ? 'disabled' : ''}>${naipe(c)}<kbd>${i + 1}</kbd></button>`).join('')}</div>
      <footer><p>${fin ? '' : p.turno ? 'Juega Don Chuy…' : 'Te toca. Las cartas con borde verde se llevan algo de la mesa.'}</p><ul>${this.dicho.map((d) => `<li>${d}</li>`).join('')}</ul></footer>`;
  }
}
