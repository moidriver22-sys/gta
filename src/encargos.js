import * as THREE from 'three';
import { Malla, MAT, clamp } from './utils.js';
import { alturaSuelo } from './map.js';

/** Los golpes. calor: estrellas al agarrar el botín. tarda: segundos forzando la cerradura o llenando el bolso. */
const GOLPES = [
  { nombre: 'La caja chica del autolavado', x: -31.2, z: 14.9, paga: [45, 70], calor: 1, tarda: 2, pista: 'Está al lado del letrero de AUTO LAVADO' },
  { nombre: 'El bolso del malecón', x: -22, z: -141, paga: [55, 85], calor: 1, tarda: 1, pista: 'Alguien lo dejó en el malecón, al oeste' },
  { nombre: 'La caja de la licorería', x: -77.6, z: 5.5, paga: [70, 110], calor: 2, tarda: 3, pista: 'Licorería El Muelle, en la avenida' },
  { nombre: 'El maletín de la avenida', x: -61.9, z: -40, paga: [70, 105], calor: 2, tarda: 2, pista: 'En la acera de las rejas panzonas' },
  { nombre: 'Los repuestos de la casa azul', x: 67.4, z: 16, paga: [60, 95], calor: 2, tarda: 3, pista: 'Frente a la casa azul, en la calle de tierra' },
  { nombre: 'El contenedor del puerto', x: 80, z: -88, paga: [150, 220], calor: 3, tarda: 4, pista: 'Dentro del patio restringido. Entra y sal volando' },
];

/** Zonas seguras: al llegar escondido bajan las estrellas, y ahí se entrega el botín. */
export const ZONAS = [
  { nombre: 'El fondo del terreno', x: 6, z: -39, r: 5 },
  { nombre: 'El callejón del monte', x: 101, z: 46, r: 6 },
  { nombre: 'El galpón del oeste', x: -122, z: 60, r: 6 },
  { nombre: 'La bajada del sur', x: 40, z: 72, r: 5.5 },
];

function bolso() {
  const m = new Malla();
  m.loft([[-0.32, [[0.13, 0.03], [0.17, 0.12], [0.12, 0.27], [0, 0.3]]], [0.32, [[0.13, 0.03], [0.17, 0.12], [0.12, 0.27], [0, 0.3]]]], 0x2b3036);
  m.caja(0.03, 0.02, 0.5, 0, 0.3, 0, 0xd8a927);
  for (const s of [-1, 1]) m.tubo([s * 0.1, 0.24, -0.14], [s * 0.05, 0.42, -0.08], 0.012, 0.012, 0x15171a).tubo([s * 0.05, 0.42, -0.08], [s * 0.05, 0.42, 0.08], 0.012, 0.012, 0x15171a).tubo([s * 0.05, 0.42, 0.08], [s * 0.1, 0.24, 0.14], 0.012, 0.012, 0x15171a);
  return m.malla(MAT.color, true, 0.6);
}

/** Rob & Run: aceptar, agarrar el botín, montarte en algo, perder a la policía y entregar. */
export class Encargos {
  constructor(escena, jugador) {
    this.jugador = jugador;
    this.actual = null;
    this.hechos = 0;
    this.previo = -1;
    this.botin = bolso();
    this.espalda = bolso();
    this.espalda.position.set(0, 0.2, -0.24);
    this.espalda.rotation.set(0, Math.PI / 2, 0.15);
    jugador.pj.torso.add(this.espalda);
    // Columna de luz que marca el sitio
    this.faro = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 14, 20, 1, true).translate(0, 7, 0), new THREE.MeshBasicMaterial({ color: 0xffc52e, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    this.aros = ZONAS.map((z) => {
      const a = new THREE.Mesh(new THREE.RingGeometry(z.r - 0.25, z.r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6fe0b4, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5 }));
      a.position.set(z.x, Math.max(alturaSuelo(z.x, z.z), alturaSuelo(z.x + z.r, z.z)) + 0.05, z.z);
      escena.add(a);
      return a;
    });
    this.botin.visible = this.faro.visible = this.espalda.visible = false;
    escena.add(this.botin, this.faro);
    this.baja = 0;
  }

  /** Zona segura en la que está el jugador. */
  zona(p) { return ZONAS.find((z) => Math.hypot(z.x - p.x, z.z - p.z) < z.r) ?? null; }

  aceptar(mundo) {
    if (this.actual) { this.cancelar(); mundo.ui.aviso('Dejaste el encargo'); return; }
    if (mundo.policia.estrellas > 0) { mundo.ui.aviso('Primero pierde a la policía'); return; }
    if (this.jugador.adentro) { mundo.ui.aviso('Sal de la casa primero'); return; }
    const J = this.jugador.pos, op = GOLPES.map((g, i) => [g, i]).filter(([g, i]) => i !== this.previo && Math.hypot(g.x - J.x, g.z - J.z) > 18 && (g.calor < 3 || this.hechos > 1));
    const [g, i] = op[Math.floor(Math.random() * op.length)];
    this.previo = i;
    this.actual = { g, paso: 'ir', t: 0, lleva: 0, enMoto: false, paga: Math.round(g.paga[0] + Math.random() * (g.paga[1] - g.paga[0])) };
    const y = alturaSuelo(g.x, g.z);
    this.botin.position.set(g.x, y, g.z);
    this.faro.position.set(g.x, y, g.z);
    this.botin.visible = this.faro.visible = true;
    mundo.ui.aviso(`Encargo: ${g.nombre}`);
    mundo.audio.caja();
  }

  cancelar() { this.actual = null; this.botin.visible = this.faro.visible = this.espalda.visible = false; }

  opcion(mundo) {
    const a = this.actual, J = this.jugador;
    if (!a || a.paso !== 'ir' || J.vehiculo || Math.hypot(a.g.x - J.pos.x, a.g.z - J.pos.z) > 1.9) return null;
    return { d: 0.5, texto: a.lleva > 0 ? 'Agarrando el botín…' : 'Agarrar el botín', hacer: () => { if (!a.lleva) { a.lleva = 0.001; J.gesto('recoger', a.g.tarda, true); mundo.audio.arma('guardar'); } } };
  }

  /** Lo que dice el tablero del encargo, o null. */
  get tarea() {
    const a = this.actual;
    if (!a) return null;
    const pasos = ['Agarra el botín', 'Móntate en una moto o un carro', 'Piérdele el rastro a la policía', 'Entrega en una zona segura'], i = { ir: 0, montar: 1, escapar: 2, entregar: 3 }[a.paso];
    return { titulo: a.g.nombre, paga: a.paga, pasos, i, pista: i === 0 ? a.g.pista : i === 2 ? 'Que no te vean, o métete en un círculo verde' : i === 3 ? 'Los círculos verdes del mapa' : '', avance: a.lleva ? clamp(a.lleva / a.g.tarda, 0, 1) : 0 };
  }

  marcas() {
    const m = ZONAS.map((z) => ({ x: z.x, z: z.z, color: '#6fe0b4', r: 8, borde: !!this.actual && this.actual.paso !== 'ir' }));
    if (this.actual?.paso === 'ir') m.push({ x: this.actual.g.x, z: this.actual.g.z, color: '#ffc52e', r: 11, borde: true });
    return m;
  }

  actualizar(dt, entrada, mundo, t) {
    const { policia, ui } = mundo, J = this.jugador, a = this.actual, zona = J.adentro ? null : this.zona(J.pos);
    if (entrada.pulsada('KeyG')) this.aceptar(mundo);
    this.aros.forEach((o) => { o.material.opacity = 0.45 + Math.sin(t * 3) * 0.2; });
    this.faro.material.opacity = 0.18 + Math.sin(t * 4) * 0.07;

    // Zona segura: las estrellas bajan rápido si nadie te ve, y despacio si te siguieron hasta ahí
    if (zona && policia.estrellas > 0) {
      this.baja += dt;
      if (this.baja > (policia.visto ? 4.5 : 1.4)) {
        this.baja = 0;
        policia.calor = policia.estrellas - 1;
        ui.aviso(policia.calor > 0 ? `${zona.nombre}: baja una estrella` : `${zona.nombre}: aquí no te buscan`, 'bien');
      }
    } else this.baja = 0;
    if (!a) return;
    a.t += dt;
    if (a.paso === 'ir') {
      if (!a.lleva) return;
      if (J.accion?.tipo !== 'recoger' && a.lleva < a.g.tarda - 0.05) { a.lleva = 0; return; } // lo interrumpieron
      a.lleva += dt;
      if (a.lleva < a.g.tarda) return;
      Object.assign(a, { paso: 'montar', t: 0, lleva: 0 });
      this.botin.visible = this.faro.visible = false;
      this.espalda.visible = true;
      if (policia.estrellas < a.g.calor) policia.delito(a.g.calor - policia.calor, '¡Sonó la alarma! ¡Vuela!', mundo);
      mundo.npcs.asustar(J.pos.x, J.pos.z, 12);
      return;
    }
    if (J.vehiculo) a.enMoto = true;
    a.paso = policia.estrellas > 0 ? (a.enMoto ? 'escapar' : 'montar') : 'entregar';
    if (a.paso === 'entregar' && zona && J.rapidez < 6) {
      const rapido = a.t < 90 ? Math.round(a.paga * 0.25) : 0, fama = Math.round(a.paga * (mundo.progreso.bono - 1));
      this.hechos++;
      this.cancelar();
      ui.aviso(`Encargo cumplido: +$${a.paga}${rapido ? ` y $${rapido} por rapidez` : ''}${fama ? ` y $${fama} por tu fama` : ''}`, 'bien');
      mundo.progreso.ganar(a.paga + rapido + fama, 5, true);
      mundo.audio.caja();
      J.gesto('celebrar', 1.4, false);
    }
  }
}
