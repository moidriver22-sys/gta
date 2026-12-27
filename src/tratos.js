import { clamp, crearAzar, dampAngulo, letrero } from './utils.js';
import { callejonEn } from './map.js';
import { vecino } from './characters.js';

/** Mercancía del puerto que entró sin factura: perfumes, teléfonos y cosas así. Se compra aquí… */
const PROVEEDOR = { nombre: 'El Kike', x: 67.4, z: -84, rumbo: -Math.PI / 2 };
const COSTO = 8, MAXIMO = 5;
/** …y se le vende a estos. Los sitios a la vista de todos pagan más. */
const COMPRADORES = [
  { x: -5.1, z: 44, paga: 22 }, { x: 30.1, z: -95, paga: 23 }, { x: -96, z: -27.1, paga: 24 }, { x: 101, z: 42.4, paga: 26 },
  { x: 53.4, z: -24, paga: 29 }, { x: -44, z: -146, paga: 32 }, { x: -61.4, z: -33, paga: 38 },
];
const DURA = 2.4; // s que toma el trato
const REPOSO = 60; // s para que el mismo comprador vuelva a comprar
const LEJOS = 2.3;

/** Tratos por debajo de cuerda: rápidos y mejor pagados que un puesto, pero cuidado con quién mira. */
export class Tratos {
  constructor(npcs) {
    const r = crearAzar(88);
    this.trato = null; // { c, t }
    this.discrecion = null; // 0..1 mientras hay un comprador cerca; null si no aplica
    this.reloj = 0;
    const plantar = (p, extra) => {
      const n = npcs.agregar(p.x, p.z, 'guion', p.rumbo ?? r() * 6, vecino(r, { falda: false, lentes: true, ...extra }));
      return Object.assign(n, { firme: true, callado: true, guion: (dt, _, { jugador: J }) => { const dx = J.pos.x - n.pos.x, dz = J.pos.z - n.pos.z; if (dx * dx + dz * dz < 36) n.rumbo = dampAngulo(n.rumbo, Math.atan2(dx, dz), 5, dt); } });
    };
    this.proveedor = plantar(PROVEEDOR, { gorra: 0x2f6da8, camisa: 0x3a3f46, cadena: true });
    const t = letrero(PROVEEDOR.nombre, 1.3, 0.3, { fondo: 'rgba(27,21,18,.8)', tinta: '#d7a2ff' });
    t.material.transparent = true;
    t.position.y = 2.15;
    t.rotation.y = 0;
    t.castShadow = t.receiveShadow = false;
    this.proveedor.pj.grupo.add(t);
    this.compradores = COMPRADORES.map((p) => Object.assign(plantar(p, { gorra: 0x23262b }), { paga: p.paga, reposo: 0 }));
  }

  /** A dónde ir ahora: con mercancía, los compradores disponibles; sin ella, el proveedor. */
  sitios(b) { return b.paquetes ? this.compradores.filter((c) => c.reposo <= 0).map((c) => c.pos) : [this.proveedor.pos]; }

  opcion(mundo) {
    const { jugador: J, bolsillo: b, ui, audio, policia } = mundo;
    if (J.vehiculo || this.trato) return null;
    const cerca = (n) => Math.hypot(n.pos.x - J.pos.x, n.pos.z - J.pos.z);
    if (cerca(this.proveedor) < LEJOS) {
      if (policia.estrellas > 0) return { d: 1, texto: 'El Kike: «Vuelve cuando se calme la vaina»', hacer: () => {} };
      if (b.paquetes >= MAXIMO) return { d: 1, texto: 'El Kike: «Vende esos primero»', hacer: () => {} };
      return { d: 1, texto: `Comprar un paquete ($${COSTO}), llevas ${b.paquetes}`, hacer: () => {
        if (!b.pagar(COSTO)) { ui.aviso('No te alcanza. Trabaja un rato en un puesto'); return; }
        b.paquetes++;
        J.gesto('entregar', 0.4, false);
        audio.caja();
        if (b.paquetes === 1) ui.aviso('Véndelo en los puntos morados del mapa, sin que te vean');
      } };
    }
    if (!b.paquetes) return null;
    const c = this.compradores.find((n) => cerca(n) < LEJOS && n.modo === 'guion');
    if (!c) return null;
    if (c.reposo > 0) return { d: 1, texto: 'Ya compró: vuelve más tarde', hacer: () => {} };
    return { d: 1, texto: `Trato discreto (cerca de $${c.paga})`, hacer: () => { this.trato = { c, t: 0 }; J.gesto('entregar', DURA, false); audio.arma('guardar'); } };
  }

  /** Qué tan escondido está el trato: testigos, policía, hierro en mano, hora y sitio. */
  _medir(c, { jugador: J, npcs, colisiones, policia, armas, ciclo }) {
    const ven = Math.max(0, npcs.testigos(c.pos.x, c.pos.z, colisiones, 14) - 1);
    return clamp(0.92 - Math.min(0.55, ven * 0.13) - (policia.ojo > 0 ? 0.35 + policia.ojo * 0.4 : 0) - (armas.enMano ? 0.25 : 0) + (J.agachado ? 0.1 : 0) + ciclo.noche * 0.12 + (callejonEn(c.pos.x, c.pos.z) ? 0.1 : 0), 0.03, 1);
  }

  cancelar(b) { this.trato = null; b.paquetes = 0; }

  marcas(b) { return b.paquetes ? this.compradores.filter((c) => c.reposo <= 0).map((c) => ({ x: c.pos.x, z: c.pos.z, color: '#d7a2ff', r: 8, borde: false })) : []; }

  actualizar(dt, mundo) {
    const { jugador: J, bolsillo: b, policia, ui, audio } = mundo;
    for (const c of this.compradores) c.reposo -= dt;
    if ((this.reloj -= dt) <= 0) {
      this.reloj = 0.2;
      const c = this.trato?.c ?? (b.paquetes && !J.vehiculo && !J.adentro ? this.compradores.find((n) => n.reposo <= 0 && Math.hypot(n.pos.x - J.pos.x, n.pos.z - J.pos.z) < 7) : null);
      this.discrecion = c ? this._medir(c, mundo) : null;
    }
    const q = this.trato;
    if (!q) return;
    const D = this.discrecion ?? 1;
    if (Math.hypot(q.c.pos.x - J.pos.x, q.c.pos.z - J.pos.z) > LEJOS + 0.4 || J.vehiculo || q.c.modo !== 'guion') { this.trato = null; ui.aviso('Se cayó el trato'); return; }
    policia.sospechar(0.38 * (1.2 - D) * dt, 'Te vieron en un trato', mundo);
    if ((q.t += dt) < DURA) return;
    this.trato = null;
    const paga = Math.round(q.c.paga * (0.9 + Math.random() * 0.25));
    b.paquetes--;
    mundo.progreso.ganar(paga, 1, true);
    q.c.reposo = REPOSO;
    audio.caja();
    ui.aviso(`Trato cerrado: +$${paga}`, 'bien');
    if (policia.mirando()) policia.sospechar(0.6, 'Te vieron en un trato', mundo);
    else if (Math.random() > D + 0.15) policia.rumor(0.45, 'Alguien sapeó el trato', mundo);
  }

  /** Avance del trato en curso (0..1). */
  get avance() { return this.trato ? this.trato.t / DURA : 0; }
}
