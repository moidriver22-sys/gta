import { vecino } from './characters.js';
import { ARSENAL, ORDEN } from './arsenal.js';
import { letrero, crearAzar, dampAngulo } from './utils.js';

/** Los puntos de contacto del barrio: dónde se paran y qué ofrecen. */
const PUESTOS = [
  { id: 'catire', nombre: 'El Catire', x: 9, z: -33.5, rumbo: 1.2, ropa: { camisa: 0x23262b, pantalon: 0x3a4250, gorra: 0x23262b, lentes: true, cadena: true, falda: false, piel: 0xd7a27a } },
  { id: 'catire', nombre: 'La Morocha', x: -88.5, z: -26, rumbo: 1.57, ropa: { camisa: 0x7a2f4a, pantalon: 0x1f2126, gorra: null, largo: true, falda: false, cadena: true } },
  { id: 'quimico', nombre: 'El Químico', x: 27.5, z: -142.5, rumbo: 0, ropa: { camisa: 0x2f8f8a, pantalon: 0x6b5c4a, lentes: true, falda: false, gorra: 0x2f8f8a } },
];
const CHISPA = 10;

/** Gente que consigue cosas. Todo se paga con lo que ganas en los encargos. */
export class Contactos {
  constructor(escena, npcs) {
    const r = crearAzar(31);
    this.lista = PUESTOS.map((p) => {
      const n = npcs.agregar(p.x, p.z, 'guion', p.rumbo, vecino(r, p.ropa));
      const t = letrero(p.nombre, 1.5, 0.3, { fondo: 'rgba(27,21,18,.8)', tinta: p.id === 'quimico' ? '#6fe0d4' : '#ffc52e' });
      t.material.transparent = true;
      t.position.y = 2.15;
      t.castShadow = t.receiveShadow = false;
      n.pj.grupo.add(t);
      Object.assign(n, { firme: true, callado: true, nombre: p.nombre, contacto: p.id, letrero: t, guion: (dt, _, m) => this._pararse(n, dt, m), saludo: 0 });
      return n;
    });
  }

  _pararse(n, dt, { jugador: J, voces }) {
    const dx = J.pos.x - n.pos.x, dz = J.pos.z - n.pos.z, d = Math.hypot(dx, dz);
    if (d < 7) n.rumbo = dampAngulo(n.rumbo, Math.atan2(dx, dz), 5, dt);
    n.letrero.visible = d < 28;
    n.letrero.rotation.y = d < 28 ? Math.atan2(dx, dz) - n.rumbo : 0;
    n.saludo -= dt;
    if (d < 4 && n.saludo <= 0) { n.saludo = 25; voces.vecino(n.contacto, n.pos, n.nombre); }
  }

  opcion(mundo) {
    const { jugador: J, bolsillo: b, armas, encargos, ui, audio, policia } = mundo;
    if (J.vehiculo) return null;
    const n = this.lista.find((o) => o.modo === 'guion' && Math.hypot(o.pos.x - J.pos.x, o.pos.z - J.pos.z) < 2.3);
    if (!n) return null;
    if (policia.conmigo) return { d: 1, texto: `${n.nombre}: «Con la ley encima no hablo»`, hacer: () => {} };
    const venta = (precio, texto, dar) => ({
      d: 1, texto: `${texto} ($${precio})`,
      hacer: () => { if (!b.pagar(precio)) return ui.aviso(`Te faltan $${precio - b.plata}. Haz un encargo`); J.gesto('entregar', 0.7); audio.caja(); return dar(); },
    });
    if (n.contacto === 'quimico') return venta(CHISPA, 'Comprar una chispa', () => { b.chispas++; ui.aviso(ui.segun('Una chispa. Úsala con 3', 'Una chispa: úsala en Acciones')); });
    if (armas.tiene || b.plata >= ARSENAL.glock.precio) return { d: 1, texto: `Ver las armas de ${n.nombre}`, hacer: () => mundo.movidas.abrir('armas', mundo) };
    return { d: 1, texto: encargos.actual ? `La Glock cuesta $${ARSENAL.glock.precio}` : `Pedir un encargo (la Glock cuesta $${ARSENAL.glock.precio})`, hacer: () => { if (!encargos.actual) encargos.aceptar(mundo); } };
  }

  /** El que vende hierro, si está al lado y se puede hablar con él. */
  vendedor({ jugador: J, policia }) { return J.vehiculo || J.adentro || J.poli || policia.conmigo ? null : this.lista.find((o) => o.contacto === 'catire' && o.modo === 'guion' && Math.hypot(o.pos.x - J.pos.x, o.pos.z - J.pos.z) < 5) ?? null; }

  /** Compra el arma `k`, o su caja de balas si ya la tiene. */
  comprar(k, mundo) {
    const { jugador: J, bolsillo: b, armas, ui, audio } = mundo, e = ARSENAL[k], ya = !!armas.mias[k], precio = ya ? e.cuesta : e.precio;
    if (!ORDEN.includes(k) || !this.vendedor(mundo)) return;
    if (!b.pagar(precio)) { ui.aviso(`Te faltan $${precio - b.plata}. Haz un encargo`); return; }
    J.gesto('entregar', 0.7);
    audio.caja();
    armas.dar(k);
    if (ya) ui.aviso(`${e.nombre}: ${e.caja} balas más`);
    else { armas.cual = k; ui.aviso(ui.segun(`Tienes ${e.la}. Q para sacarla, la rueda para cambiar`, `Tienes ${e.la}. Sácala con el botón Arma`), 'bien'); }
  }
}
