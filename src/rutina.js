import { lerp } from './utils.js';

/**
 * Cuánta vida hay en cada sitio según la hora (0 = nadie, 1 = lleno). Para cambiar la rutina, edita esta tabla.
 *   calle: aceras del barrio · paseo: el malecón · cancha, malecon, licoreria: las rumbas · tertulia: vecinos sentados afuera
 *   trafico: carros y motos · bus: autobuses y gente en las paradas
 */
const SITIOS = ['calle', 'paseo', 'cancha', 'malecon', 'licoreria', 'tertulia', 'trafico', 'bus'];
const TABLA = [
  [0, 0.4, 0.4, 1, 0.7, 0.9, 0.8, 0.5, 0],
  [2.5, 0.14, 0.08, 0.75, 0.15, 0.55, 0.3, 0.3, 0],
  [4.5, 0.1, 0.05, 0.1, 0.05, 0.1, 0.05, 0.25, 0],
  [6, 0.5, 0.35, 0.06, 0.05, 0.06, 0.1, 0.65, 0.8],
  [7.5, 1, 0.55, 0.08, 0.06, 0.08, 0.3, 1, 1],
  [11, 0.85, 0.5, 0.2, 0.25, 0.3, 0.55, 0.85, 0.8],
  [14, 0.7, 0.6, 0.45, 0.5, 0.5, 0.75, 0.8, 0.8],
  [16.5, 1, 0.95, 0.65, 0.8, 0.7, 0.95, 1, 1],
  [19, 1, 1, 0.9, 1, 1, 1, 1, 0.9],
  [21.5, 0.8, 0.9, 1, 1, 1, 1, 0.8, 0.4],
  [23, 0.55, 0.6, 1, 0.9, 1, 0.9, 0.6, 0],
];
/** Lo que se anuncia al cambiar la hora. */
const AVISOS = [
  [5.6, 'Amanece: salen las empanadas y los autobuses'], [12, 'Mediodía: el sol pica y la gente busca sombra'], [16, 'Cae la tarde: se llena la cancha y el malecón'],
  [18.8, 'Se prendió la noche: arrancan las rumbas'], [2.4, 'Madrugada: el barrio se va a dormir'],
];
const CERRADA = 0.1; // por debajo de esto la rumba recogió

/** Valor de un sitio a una hora cualquiera. */
export function actividad(sitio, hora) {
  const c = SITIOS.indexOf(sitio) + 1;
  if (!c) return 1;
  let i = TABLA.length - 1;
  while (i > 0 && TABLA[i][0] > hora) i--;
  const A = TABLA[i], B = TABLA[(i + 1) % TABLA.length], hasta = i + 1 < TABLA.length ? B[0] : 24;
  return lerp(A[c], B[c], (hora - A[0]) / (hasta - A[0]));
}
export const entreHoras = (h, a, b) => (a < b ? h >= a && h < b : h >= a || h < b);

/** Reparte a la gente, los puestos y el tráfico según el reloj. Se revisa una vez por segundo, no por cuadro. */
export class Rutina {
  constructor({ ciclo, npcs, fiestas, trafico, barrio, puestos, mandados, ui }) {
    Object.assign(this, { ciclo, npcs, fiestas, trafico, barrio, puestos, mandados, ui });
    this.reloj = 0;
    this.hora = ciclo.hora;
    npcs.asistencia = (rol) => { const v = this.nivel(rol); return this.esRumba(rol) && v <= CERRADA ? 0 : v; };
    this.aplicar(true);
  }

  esRumba(rol) { return this.fiestas.some((f) => f.id === rol); }
  nivel(sitio) {
    if (sitio === 'mandado') return this.mandados.actual || entreHoras(this.ciclo.hora, 5.5, 23.5) ? 1 : 0; // de madrugada nadie pide nada
    return sitio.startsWith('puesto:') ? this.puestos.clientela(sitio.slice(7), this.ciclo.hora) : actividad(sitio, this.ciclo.hora);
  }

  /** ya: sin esperar a que nadie esté mirando (al arrancar, o mientras se adelanta el reloj). */
  aplicar(ya = false, foco = { x: 0, z: 0 }) {
    const h = this.ciclo.hora;
    for (const f of this.fiestas) { const v = actividad(f.id, h); f.animo = v <= CERRADA ? 0 : v; }
    for (const p of this.barrio.corneticas) p.animo = Math.min(1, this.nivel('tertulia') * 1.4);
    this.puestos.horario(h);
    this.npcs.repartir(ya, foco);
    this.trafico.ajustar(this.nivel('trafico'), foco, ya);
    this.barrio.horario(h, this.nivel('bus'));
  }

  actualizar(dt, foco, hablar = true) {
    if ((this.reloj -= dt) > 0) return;
    const corre = this.ciclo.porAdelantar > 0, antes = this.hora, h = this.hora = this.ciclo.hora;
    this.reloj = corre ? 0.25 : 1;
    this.aplicar(corre, foco);
    if (!hablar || corre || h < antes) return;
    const a = AVISOS.find(([q]) => antes < q && h >= q);
    if (a) this.ui.aviso(a[1]);
  }
}
