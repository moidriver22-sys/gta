import * as THREE from 'three';
import { Malla, MAT, clamp, crearAzar, letrero } from './utils.js';
import { alturaSuelo } from './map.js';
import { vecino } from './characters.js';
import { entreHoras } from './rutina.js';

/** Los puestos de la calle. rumbo: hacia dónde mira el mostrador. abre: de qué hora a qué hora. `cosas`: lo que se despacha con 1, 2, 3 y 4. */
const PUESTOS = [
  { nombre: 'Empanadas Doña Carmen', dueno: 'Doña Carmen', abre: [5.5, 15.8], pico: [7, 12.5], x: 38, z: 12.2, rumbo: Math.PI, toldo: 0xd9552c, cosas: ['Carne', 'Queso', 'Pollo', 'Malta'], ropa: { falda: true, camisa: 0xf1efe9, largo: true, gorra: null } },
  { nombre: 'Perros El Gordo', dueno: 'El Gordo', abre: [15.5, 4], pico: [20, 23], x: -61.6, z: 12.9, rumbo: -Math.PI / 2, toldo: 0xf0b52c, cosas: ['Perro', 'Papitas', 'Salsas', 'Refresco'], ropa: { falda: false, camisa: 0xb3261e, gorra: 0xf1efe9 } },
  { nombre: 'Empanadas La Porteña', dueno: 'La Porteña', abre: [7, 21.5], pico: [12, 18.5], x: -66, z: -132, rumbo: 0, toldo: 0x2f9aa0, cosas: ['Cazón', 'Queso', 'Carne', 'Papelón'], ropa: { falda: true, camisa: 0x2f9aa0, largo: true, gorra: null } },
];
const hora = (h) => `${Math.floor((h + 11) % 12) + 1}${h % 1 ? ':30' : ''} ${h < 12 ? 'de la mañana' : 'de la tarde'}`;
const TANDA = 6; // pedidos por turno
const GRACIAS = ['¡Dios se lo pague!', '¡Buenísima esa vaina!', '¡Así es que es!', '¡Quédese con el vuelto!'];

function carrito(p) {
  const m = new Malla(), Y = 0.15;
  m.caja(2, 0.85, 0.8, 0, Y + 0.55, 0, 0xf1ece0).caja(2.1, 0.06, 0.95, 0, Y + 1, 0, 0xc9ccce).caja(2.02, 0.16, 0.82, 0, Y + 0.85, 0, p.toldo);
  for (const s of [-1, 1]) m.cil(0.2, 0.2, 0.08, s * 0.7, Y + 0.2, 0.42, 0x24211f, 12, Math.PI / 2).cil(0.03, 0.03, 1.4, s * 0.95, Y + 1.7, -0.35, 0xe9e4da, 7).cil(0.03, 0.03, 1.25, s * 0.95, Y + 1.62, 0.35, 0xe9e4da, 7);
  for (let k = 0; k < 6; k++) m.caja(0.38, 0.05, 1.5, -0.95 + k * 0.38, Y + 2.36, 0.08, k % 2 ? 0xf7f1e2 : p.toldo, { rx: 0.12 });
  m.caja(0.7, 0.3, 0.5, -0.55, Y + 1.18, 0, 0x9fc4cc).caja(0.6, 0.06, 0.4, -0.55, Y + 1.1, 0, 0xd9a24a); // vitrina
  m.cil(0.2, 0.17, 0.2, 0.25, Y + 1.13, -0.05, 0x3a3c40, 14); // caldero
  for (const [x, c] of [[0.6, 0xc8202a], [0.72, 0xe8b72c], [0.84, 0xf4f1e8]]) m.cil(0.04, 0.045, 0.2, x, Y + 1.13, 0.2, c, 8);
  const g = m.malla(MAT.color, true);
  const t = letrero(p.nombre.toUpperCase(), 1.9, 0.34, { fondo: '#fff4d8', tinta: '#8a1f18' });
  t.position.set(0, Y + 0.45, 0.41);
  g.add(t);
  // Cerrado: una lona tapa el mostrador. Abierto: un bombillo bajo el toldo
  const l = new Malla(), b = new Malla();
  l.caja(2.06, 0.5, 0.9, 0, Y + 1.24, 0, 0x3f6f9a).caja(2.12, 0.05, 0.96, 0, Y + 1.02, 0, 0x2f587d).caja(2.07, 0.03, 0.91, 0, Y + 1.3, 0, 0xe9e4da);
  b.geo(new THREE.SphereGeometry(0.06, 10, 8), 0xffe9b8, 0.1, Y + 2.2, 0);
  g.lona = l.malla(MAT.color, true);
  g.foco = b.malla(MAT.luz, false);
  g.add(g.lona, g.foco);
  return g;
}

/** Trabajar en un puesto: despachar pedidos por turnos o llevar uno a domicilio. Plata poca, pero limpia. */
export class Puestos {
  constructor(escena, colisiones, npcs, puertas, ui) {
    this.puertas = puertas; // a dónde se llevan los pedidos
    this.ui = ui;
    this.abierto = null; // puesto en el que está trabajando
    this.pedido = null; // { x, z, paga, queda, total }
    const r = crearAzar(63);
    this.lista = PUESTOS.map((p, i) => {
      const s = Math.sin(p.rumbo), k = Math.cos(p.rumbo), en = (a, b) => ({ x: p.x + a * k + b * s, z: p.z - a * s + b * k });
      const g = carrito(p);
      g.position.set(p.x, alturaSuelo(p.x, p.z) - 0.15, p.z);
      g.rotation.y = p.rumbo;
      escena.add(g);
      const a = Math.abs(k) > 0.5 ? [1.05, 0.5] : [0.5, 1.05];
      colisiones.agregar(p.x - a[0], p.x + a[0], p.z - a[1], p.z + a[1], 1.4, true);
      const poner = (q, rumbo, pj) => Object.assign(npcs.agregar(q.x, q.z, 'guion', rumbo, pj), { firme: true, guion: () => {} });
      poner(en(-0.55, -0.95), p.rumbo, vecino(r, p.ropa)).nombre = p.dueno;
      const rol = `puesto:${i}`, dueno = npcs.lista.at(-1), fila = [[-0.5, 1.15], [-0.62, 2], [0.45, 2.5]].map(([a, b]) => Object.assign(poner(en(a, b), p.rumbo + Math.PI, vecino(r)), { firme: false, rol, extra: true }));
      Object.assign(dueno, { rol, rango: 0 });
      fila.forEach((n, k) => { n.rango = 0.2 + k * 0.28; });
      return { ...p, g, abierto: true, cliente: fila[0], fila, atras: en(0.55, -0.95), frente: en(0.6, 1.1) };
    });
    const el = this.el = document.createElement('section');
    el.className = 'puesto';
    el.setAttribute('aria-label', 'Puesto de comida');
    ui.raiz.append(el);
    el.addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (b) { e.preventDefault(); this._tocar(b.dataset.que); } });
  }

  /** Cuánta gente hay comprando (0 = cerrado). La hora pico llena la fila. */
  clientela(i, h) { const p = PUESTOS[i]; return !entreHoras(h, ...p.abre) ? 0 : entreHoras(h, ...p.pico) ? 1 : 0.45; }

  horario(h) {
    this.lista.forEach((p, i) => {
      p.abierto = this.clientela(i, h) > 0 || this.abierto === p;
      p.g.lona.visible = !p.abierto;
      p.g.foco.visible = p.abierto && (h > 17.8 || h < 6.4);
    });
  }

  opcion({ jugador: J, policia }) {
    if (J.vehiculo) return null;
    const e = this.pedido;
    if (e) { const d = Math.hypot(e.x - J.pos.x, e.z - J.pos.z); if (d < 2.2) return { d: d * 0.5, texto: 'Entregar el pedido', hacer: () => this._entregar() }; }
    const p = this.lista.find((o) => Math.min(Math.hypot(o.frente.x - J.pos.x, o.frente.z - J.pos.z), Math.hypot(o.atras.x - J.pos.x, o.atras.z - J.pos.z)) < 1.8);
    if (!p) return null;
    if (!p.abierto) return { d: 1.2, texto: `${p.nombre}: abre a las ${hora(p.abre[0])}`, hacer: () => {} };
    if (policia.estrellas > 0) return { d: 1.2, texto: `${p.dueno}: «Así no me traigas problemas»`, hacer: () => {} };
    return { d: 1.2, texto: `Trabajar en ${p.nombre}`, hacer: () => this._abrir(p) };
  }

  _abrir(p) {
    const { jugador: J, camara, liberarCursor } = this.mundo;
    this.abierto = p;
    this.turno = null;
    J.pos.set(p.atras.x, alturaSuelo(p.atras.x, p.atras.z), p.atras.z);
    J.vel.set(0, 0, 0);
    J.rumbo = p.rumbo;
    J.agachado = false;
    J._colocar();
    camara.reiniciar(p.rumbo);
    liberarCursor(true);
    this._pintar();
    this.el.classList.add('visible');
  }

  cerrar() {
    if (!this.abierto) return;
    this.abierto = this.turno = null;
    this.el.classList.remove('visible');
    this.mundo.liberarCursor(false);
  }

  _tocar(que) {
    if (!this.abierto) return;
    if (que === 'salir') { this.cerrar(); return; }
    const i = +que;
    if (this.turno) this._despachar(i);
    else if (i === 0) { this.turno = { hechos: 0, ganado: 0 }; this._otro(); }
    else if (i === 1) this._llevar();
  }

  _otro() {
    const t = this.turno, n = 1 + (t.hechos > 0) + (t.hechos > 3), l = [0, 1, 2, 3].sort(() => Math.random() - 0.5).slice(0, n);
    Object.assign(t, { faltan: l, pide: [...l], error: false, dura: 7 + n * 2.2 });
    t.queda = t.dura;
    this._pintar();
  }

  _despachar(i) {
    const t = this.turno, { audio } = this.mundo;
    if (!t.faltan.includes(i)) { t.error = true; t.queda -= 1.5; audio.arma('seco'); this._pintar('mal'); return; }
    t.faltan = t.faltan.filter((o) => o !== i);
    audio.carta();
    this.mundo.jugador.gesto('entregar', 0.4, false);
    if (t.faltan.length) { this._pintar(); return; }
    const propina = !t.error && t.queda > t.dura * 0.45 ? 2 : 0, paga = 2 + t.pide.length + propina;
    t.ganado += paga;
    this.mundo.progreso.ganar(paga);
    audio.caja();
    this.ui.dialogo('Cliente', propina ? GRACIAS[t.hechos % GRACIAS.length] : 'Gracias, vale.', 1.6);
    this._sigue();
  }

  _sigue() {
    if (++this.turno.hechos < TANDA) { this._otro(); return; }
    this.ui.aviso(`Turno terminado: ganaste $${this.turno.ganado}`, 'bien');
    this.turno = null;
    this.mundo.progreso.sumar(2);
    this._pintar();
  }

  _llevar() {
    const { jugador: J } = this.mundo, op = this.puertas.map((p) => ({ p, d: Math.hypot(p.x - J.pos.x, p.z - J.pos.z) })).sort((a, b) => a.d - b.d).filter((o) => o.d > 25).slice(0, 5), { p, d } = op[Math.floor(Math.random() * op.length)];
    const total = Math.round(22 + d * 0.5);
    this.pedido = { x: p.x, z: p.z, paga: Math.round(6 + d * 0.13), queda: total, total };
    this.cerrar();
    this.ui.aviso('Lleva el pedido: es el punto naranja del mapa');
  }

  _entregar() {
    const e = this.pedido, propina = e.queda > e.total * 0.4 ? Math.round(e.paga * 0.35) : 0;
    this.mundo.progreso.ganar(e.paga + propina, 2);
    this.pedido = null;
    this.mundo.jugador.gesto('entregar', 0.7);
    this.mundo.audio.caja();
    this.ui.aviso(`Pedido entregado: +$${e.paga}${propina ? ` y $${propina} de propina` : ''}`, 'bien');
  }

  cancelar() { this.pedido = null; this.cerrar(); }

  marcas() { return this.pedido ? [{ x: this.pedido.x, z: this.pedido.z, color: '#ff8a3c', r: 12, borde: true }] : []; }

  /** Lo que falta para entregar. */
  texto({ jugador: J }) { const e = this.pedido; return e && !J.adentro ? `Pedido caliente: ${Math.round(Math.hypot(e.x - J.pos.x, e.z - J.pos.z))} m, ${Math.ceil(e.queda)} s` : ''; }

  actualizar(dt, entrada, mundo) {
    this.mundo = mundo;
    const e = this.pedido;
    if (e && (e.queda -= dt) <= 0) { this.pedido = null; this.ui.aviso('Se enfrió el pedido: no te pagaron'); }
    if (!this.abierto) return;
    if (entrada.pulsada('Escape') || entrada.pulsada('KeyF') || mundo.policia.estrellas > 0) { this.cerrar(); return; }
    for (const i of [0, 1, 2, 3]) if (entrada.pulsada(`Digit${i + 1}`)) { this._tocar(String(i)); if (!this.abierto) return; }
    const t = this.turno;
    if (!t) return;
    t.queda -= dt;
    this.barra.style.transform = `scaleX(${clamp(t.queda / t.dura, 0, 1)})`;
    if (t.queda <= 0) { this.ui.dialogo('Cliente', '¡Se me hizo tarde, vale!', 1.8); this._sigue(); }
  }

  _pintar(clase = '') {
    const p = this.abierto, t = this.turno, boton = (i, texto, k = '') => `<button type="button" data-que="${i}" class="${k}">${texto}<kbd>${i + 1}</kbd></button>`;
    this.el.innerHTML = `<header><h2>${p.nombre}</h2><button type="button" data-que="salir">Salir <kbd>F</kbd></button></header>${t
      ? `<p class="pide ${clase}"><span>Pide:</span> ${t.pide.map((i) => `<b class="${t.faltan.includes(i) ? '' : 'listo'}">${p.cosas[i]}</b>`).join(' ')}<small>${t.hechos + 1} de ${TANDA} · $${t.ganado}</small></p><div class="tiempo"><i></i></div><div class="cosas">${p.cosas.map((c, i) => boton(i, c)).join('')}</div>`
      : `<div class="cosas dos">${boton(0, 'Despachar pedidos')}${boton(1, 'Llevar un pedido')}</div>`}`;
    this.barra = this.el.querySelector('.tiempo i');
    if (this.barra) this.barra.style.transform = `scaleX(${clamp(t.queda / t.dura, 0, 1)})`;
  }
}
