import * as THREE from 'three';
import { Malla, MAT, clamp } from './utils.js';
import { alturaSuelo } from './map.js';

/**
 * Los golpes. Para agregar uno basta con otra entrada (siempre al final: el orden es lo que se manda por la red).
 *   riesgo: 1 a 3, lo que se ve en la lista · calor: estrellas al agarrar el botín · tarda: s forzando la cerradura o llenando el bolso
 *   alarma: suena desde que empiezas; sin ella, suena cuando ya tienes el botín · hechos: golpes que hacen falta antes
 */
export const GOLPES = [
  { nombre: 'La caja chica del autolavado', x: -31.2, z: 14.9, paga: [45, 70], riesgo: 1, calor: 1, tarda: 2, pista: 'Está al lado del letrero de AUTO LAVADO' },
  { nombre: 'El bolso del malecón', x: -22, z: -141, paga: [55, 85], riesgo: 1, calor: 1, tarda: 1, pista: 'Alguien lo dejó en El Malecón, al oeste' },
  { nombre: 'La caja de la licorería', x: -77.6, z: 5.5, paga: [70, 110], riesgo: 2, calor: 2, tarda: 3, pista: 'Licorería El Muelle, en la Av. Bartolomé Salom' },
  { nombre: 'El maletín de la avenida', x: -61.9, z: -40, paga: [70, 105], riesgo: 2, calor: 2, tarda: 2, pista: 'En la acera de las rejas panzonas' },
  { nombre: 'Los repuestos de la casa azul', x: 67.4, z: 16, paga: [60, 95], riesgo: 2, calor: 2, tarda: 3, pista: 'Frente a la casa azul, en la calle de tierra' },
  { nombre: 'El contenedor del puerto', x: 80, z: -88, paga: [150, 220], riesgo: 3, calor: 3, tarda: 4, hechos: 1, pista: 'Dentro del patio restringido. Entra y sal volando' },
  { nombre: 'Banco de Venezuela', x: -77.9, z: -35.7, paga: [320, 460], riesgo: 3, calor: 3, tarda: 8, alarma: true, pista: 'En la Av. Bartolomé Salom. La alarma suena apenas empieces' },
  { nombre: 'Supermercado Catania', x: -62.1, z: 53, paga: [190, 280], riesgo: 2, calor: 2, tarda: 6, alarma: true, pista: 'El de la fachada verde, en Rancho Grande' },
  { nombre: 'Bodega La Esquina', x: -62.4, z: -29.4, paga: [50, 80], riesgo: 1, calor: 1, tarda: 2, pista: 'La del aviso de HIELO, en la avenida' },
  { nombre: 'Las cavas del Muelle Pesquero', x: -38.6, z: -168, paga: [65, 100], riesgo: 1, calor: 1, tarda: 3, pista: 'Al final del muelle. Hay una sola salida' },
  { nombre: 'La caja de ERRELUZ', x: -48, z: 141.4, paga: [60, 95], riesgo: 1, calor: 1, tarda: 2, pista: 'La ferretería amarilla de la calle principal, detrás de las motos' },
  { nombre: 'Los rines de la cauchera', x: 23.6, z: 141.4, paga: [75, 115], riesgo: 2, calor: 2, tarda: 3, pista: 'Bajo el toldo negro, en la calle principal' },
  { nombre: 'La nómina de Hidrocentro', x: 31.5, z: 163.4, paga: [150, 220], riesgo: 2, calor: 2, tarda: 5, alarma: true, pista: 'En el portón azul. La alarma suena apenas empieces' },
];

/** Zonas seguras: al llegar escondido bajan las estrellas. */
export const ZONAS = [
  { nombre: 'El fondo del terreno', x: 6, z: -39, r: 5 },
  { nombre: 'El callejón del monte', x: 101, z: 46, r: 6 },
  { nombre: 'El galpón del oeste', x: -122, z: 60, r: 6 },
  { nombre: 'La bajada del sur', x: 40, z: 72, r: 5.5 },
  { nombre: 'El callejón de los escalones', x: -30, z: 130, r: 4 },
];
/** Donde te esperan con la plata. Cada golpe marca una sola. Lo nuevo va al final: el orden es lo que se manda por la red. */
export const ENTREGAS = [
  ...ZONAS.slice(0, 4),
  { nombre: 'El Malecón', x: -58, z: -134, r: 5 },
  { nombre: 'Playa Quizandal', x: 104, z: -135, r: 5 },
  { nombre: 'El callejón de Rancho Grande', x: -4, z: 63, r: 5 },
  { nombre: 'Calle Los Lanceros', x: -122, z: -72, r: 5 },
  ZONAS[4],
  { nombre: 'La redoma', x: 86.5, z: 147.5, r: 5 },
];
const REPOSO = 150; // s antes de que un mismo sitio vuelva a tener algo
const SUENA = 26; // s que dura la alarma
const CERCA = 60; // m: el que acompaña en la entrega cobra completo
const PARTE = [0.3, 0.45]; // lo que le toca a cada quien del cártel: en otro lado, o al lado del que entrega

function bolso() {
  const m = new Malla();
  m.loft([[-0.32, [[0.13, 0.03], [0.17, 0.12], [0.12, 0.27], [0, 0.3]]], [0.32, [[0.13, 0.03], [0.17, 0.12], [0.12, 0.27], [0, 0.3]]]], 0x2b3036);
  m.caja(0.03, 0.02, 0.5, 0, 0.3, 0, 0xd8a927);
  for (const s of [-1, 1]) m.tubo([s * 0.1, 0.24, -0.14], [s * 0.05, 0.42, -0.08], 0.012, 0.012, 0x15171a).tubo([s * 0.05, 0.42, -0.08], [s * 0.05, 0.42, 0.08], 0.012, 0.012, 0x15171a).tubo([s * 0.05, 0.42, 0.08], [s * 0.1, 0.24, 0.14], 0.012, 0.012, 0x15171a);
  return m.malla(MAT.color, true, 0.6);
}

/** El bolso que lleva a la espalda quien tiene el botín. */
export function bolsoEspalda() {
  const b = bolso();
  b.position.set(0, 0.2, -0.24);
  b.rotation.set(0, Math.PI / 2, 0.15);
  b.visible = false;
  return b;
}

/** Rob & Run: llegar, agarrar el botín con la alarma sonando, huir y cobrar en el punto de entrega. */
export class RobRun {
  constructor(escena, jugador) {
    this.jugador = jugador;
    this.actual = null; // { g, i, paso: ir | montar | escapar | entregar, t, lleva, enMoto, paga, destino }
    this.hechos = 0;
    this.previo = -1;
    this.reposo = GOLPES.map(() => 0); // hasta qué hora (this.t) no hay nada en cada sitio
    this.alarmas = []; // { i, hasta, mia, r }
    this.t = 0;
    this.botin = bolso();
    this.espalda = bolsoEspalda();
    jugador.colgar(this.espalda);
    // Columnas de luz: la del sitio o la entrega, y la de la alarma, que alterna rojo y azul
    const columna = (color, r, h) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20, 1, true).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, fog: false })); m.visible = false; escena.add(m); return m; };
    this.faro = columna(0xffc52e, 0.9, 14);
    this.sirena = columna(0xff3b2a, 1.5, 22);
    this.rojo = new THREE.Color(0xff3b2a);
    this.azul = new THREE.Color(0x3a78ff);
    const aro = (z, color) => {
      const a = new THREE.Mesh(new THREE.RingGeometry(z.r - 0.25, z.r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5 }));
      this._aro(a, z);
      escena.add(a);
      return a;
    };
    this.aros = ZONAS.map((z) => aro(z, 0x6fe0b4));
    this.meta = aro(ENTREGAS[4], 0xffc52e);
    this.meta.visible = this.botin.visible = false;
    escena.add(this.botin);
    this.baja = 0;
    this.lista = []; // marcas del mapa, siempre el mismo arreglo
  }

  _aro(a, z) { a.position.set(z.x, Math.max(alturaSuelo(z.x, z.z), alturaSuelo(z.x + z.r, z.z), alturaSuelo(z.x, z.z + z.r)) + 0.05, z.z); }

  /** Zona segura en la que está el jugador. */
  zona(p) { return ZONAS.find((z) => Math.hypot(z.x - p.x, z.z - p.z) < z.r) ?? null; }

  get conBotin() { return !!this.actual && this.actual.paso !== 'ir'; }
  /** Lo que se le cuenta a la sala: [golpe, fase, entrega, paga], o null mientras no ha pasado nada. */
  get ficha() { const a = this.actual; return !a || (a.paso === 'ir' && !a.sonando) ? null : [a.i, a.paso === 'ir' ? 1 : 2, ENTREGAS.indexOf(a.destino), a.paga]; }

  /** Quién de la sala está en ese golpe. */
  _otro(i, mundo) { return mundo.multi.lista.find((r) => r.golpe?.[0] === i); }

  /** Por qué no se puede ahora, o ''. */
  impide(mundo) {
    if (this.jugador.poli) return 'Estás de guardia: tú los atrapas';
    if (mundo.carcel.activa) return 'Desde La Zulia no se puede';
    if (mundo.policia.estrellas > 0) return 'Primero pierde a la policía';
    if (this.jugador.adentro) return 'Sal de la casa primero';
    return '';
  }

  /** La lista de golpes con lo que hace falta saber para escoger. */
  oferta(mundo) {
    const J = this.jugador.pos;
    return GOLPES.map((g, i) => ({ g, i, d: Math.round(Math.hypot(g.x - J.x, g.z - J.z)), falta: this.hechos < (g.hechos ?? 0) ? 'haz otro golpe antes' : this.reposo[i] > this.t ? `vuelve en ${Math.ceil(this.reposo[i] - this.t)} s` : this._otro(i, mundo) ? 'ya hay alguien ahí' : '' }));
  }

  /** La G: acepta uno al azar, o deja el que está. */
  aceptar(mundo) {
    if (this.actual) { this.perder(mundo); mundo.ui.aviso('Dejaste el golpe'); return; }
    const no = this.impide(mundo);
    if (no) { mundo.ui.aviso(no); return; }
    const op = this.oferta(mundo).filter((o) => !o.falta && o.i !== this.previo && o.d > 18);
    if (op.length) this.escoger(op[Math.floor(Math.random() * op.length)].i, mundo); else mundo.ui.aviso('No hay nada por ahora: espera un rato');
  }

  escoger(i, mundo) {
    const no = this.impide(mundo) || (this.conBotin && 'Primero entrega lo que llevas') || this.oferta(mundo)[i].falta;
    if (no) { mundo.ui.aviso(no); return false; }
    this._empezar(i, mundo);
    mundo.ui.aviso(`Golpe: ${GOLPES[i].nombre}`);
    mundo.audio.caja();
    return true;
  }

  _empezar(i, mundo) {
    const g = GOLPES[i], y = alturaSuelo(g.x, g.z), lejos = ENTREGAS.filter((z) => Math.hypot(z.x - g.x, z.z - g.z) > 75);
    this.previo = i;
    this.actual = { g, i, paso: 'ir', t: 0, lleva: 0, enMoto: false, paga: Math.round(g.paga[0] + Math.random() * (g.paga[1] - g.paga[0])), destino: lejos[Math.floor(Math.random() * lejos.length)] };
    this.botin.position.set(g.x, y, g.z);
    this._faro(g, 0xffc52e);
    this.botin.visible = true;
    mundo.multi.tocar();
  }

  _faro(p, color) { this.faro.position.set(p.x, alturaSuelo(p.x, p.z), p.z); this.faro.material.color.setHex(color); this.faro.visible = true; }

  cancelar() { this.actual = null; this.botin.visible = this.faro.visible = this.espalda.visible = this.meta.visible = false; }

  /** Lo dejó o se lo quitaron: el sitio descansa igual, para que no sea gratis volver a intentarlo. */
  perder(mundo) { if (this.actual?.sonando || this.conBotin) this.reposo[this.actual.i] = this.t + REPOSO / 2; this.cancelar(); mundo.multi.tocar(); }

  opcion(mundo) {
    const a = this.actual, J = this.jugador;
    if (J.vehiculo || J.adentro || this.conBotin || (a && a.lleva > 0)) return null;
    const cerca = (g) => Math.hypot(g.x - J.pos.x, g.z - J.pos.z);
    if (a && cerca(a.g) < 1.9) return { d: 0.5, texto: 'Agarrar el botín', hacer: () => this._agarrar(mundo) };
    // También se puede llegar por la calle, sin haberlo escogido antes
    const i = GOLPES.findIndex((g) => cerca(g) < 1.7);
    if (i < 0 || this.impide(mundo) || this.oferta(mundo)[i].falta) return null;
    return { d: 1.3, texto: `Dar el golpe: ${GOLPES[i].nombre}`, hacer: () => { this._empezar(i, mundo); this._agarrar(mundo); } };
  }

  _agarrar(mundo) {
    const a = this.actual;
    if (this._otro(a.i, mundo)) { mundo.ui.aviso('Ya hay alguien en ese golpe'); return; }
    a.lleva = 0.001;
    this.jugador.gesto('recoger', a.g.tarda, true);
    mundo.audio.arma('guardar');
    if (a.g.alarma) { this._alarma(mundo, '¡Sonó la alarma! Llena el bolso y vuela'); if (!mundo.policia.estrellas) mundo.policia.delito(1, 'Le avisaron a PoliCarabobo', mundo); }
  }

  _alarma(mundo, texto) {
    const a = this.actual;
    if (a.sonando) return;
    a.sonando = true;
    this.sonar(a.i, true);
    if (texto) mundo.ui.aviso(texto, 'alerta');
    mundo.multi.tocar();
  }

  /** Suena una alarma en el sitio `i`: la mía, la de alguien de la sala o la que le toca atender a un policía. */
  sonar(i, mia = false) {
    this.alarmas = this.alarmas.filter((o) => o.i !== i);
    this.alarmas.push({ i, mia, hasta: this.t + SUENA });
  }

  /** Lo que dice el tablero del golpe, o null. */
  get tarea() {
    const a = this.actual;
    if (!a) return null;
    const pasos = ['Agarra el botín', 'Móntate en una moto o un carro', 'Piérdele el rastro a la policía', `Entrega en ${a.destino.nombre}`], i = { ir: 0, montar: 1, escapar: 2, entregar: 3 }[a.paso];
    return { titulo: a.g.nombre, paga: a.paga, pasos, i, pista: i === 0 ? a.g.pista : i === 3 ? 'El círculo amarillo del mapa. Llega sin estrellas' : i === 2 ? 'Que no te vean, o métete en un círculo verde' : '', avance: a.lleva ? clamp(a.lleva / a.g.tarda, 0, 1) : 0 };
  }

  marcas(mundo) {
    const L = this.lista, a = this.actual;
    L.length = 0;
    if (!this.jugador.poli) {
      for (const z of ZONAS) L.push({ x: z.x, z: z.z, color: '#6fe0b4', r: 8, borde: this.conBotin && a.paso === 'escapar' });
      if (a?.paso === 'ir') L.push({ x: a.g.x, z: a.g.z, color: '#ffc52e', r: 11, borde: true });
      else if (a) L.push({ x: a.destino.x, z: a.destino.z, color: '#ffc52e', r: 13, borde: true });
      else for (const g of GOLPES) L.push({ x: g.x, z: g.z, color: '#c98f1e', r: 5, borde: false });
      // El golpe de alguien de mi cártel: por dónde va y a dónde lo lleva
      for (const r of mundo.multi.lista) if (r.golpe && mundo.cartel.mio && r.cartel?.id === mundo.cartel.mio.id) { const z = ENTREGAS[r.golpe[2]]; if (r.golpe[0] >= 0 && z) L.push({ x: z.x, z: z.z, color: '#ffc52e', r: 11, borde: true }); }
    }
    const prende = this.t % 0.7 < 0.35;
    for (const o of this.alarmas) L.push({ x: GOLPES[o.i].x, z: GOLPES[o.i].z, color: prende ? '#ff3b2a' : '#3a78ff', r: 12, borde: this.jugador.poli || o.mia });
    return L;
  }

  /** Alguien de mi cártel cobró: me toca mi parte. Se revisa contra la tabla, que lo que llega de fuera no se cree a ciegas. */
  repartir(r, i, mundo) {
    const g = GOLPES[i], mio = mundo.cartel.mio, J = this.jugador;
    if (!g || !mio || J.poli || r.cartel?.id !== mio.id || r.ultimoGolpe !== i || this.t < (r.cobro ?? 0)) return;
    r.cobro = this.t + 20;
    r.ultimoGolpe = -1;
    const cerca = Math.hypot(r.pos.x - J.pos.x, r.pos.z - J.pos.z) < CERCA, n = Math.round(((g.paga[0] + g.paga[1]) / 2) * PARTE[cerca ? 1 : 0]);
    mundo.progreso.ganar(n, 2, true);
    mundo.ui.aviso(`${r.nombre} entregó: te toca $${n}${cerca ? ' por acompañar' : ''}`, 'bien');
    mundo.audio.caja();
  }

  actualizar(dt, entrada, mundo, t) {
    const { policia, ui, multi, cartel } = mundo, J = this.jugador, zona = J.adentro ? null : this.zona(J.pos);
    this.t += dt;
    if (entrada.pulsada('KeyG')) this.aceptar(mundo);
    const a = this.actual, late = 0.45 + Math.sin(t * 3) * 0.2;
    for (const o of this.aros) o.material.opacity = late;
    this.meta.material.opacity = late + 0.2;
    this.faro.material.opacity = 0.18 + Math.sin(t * 4) * 0.07;
    this._luces();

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
      this.botin.visible = false;
      this.espalda.visible = this.meta.visible = true;
      this._aro(this.meta, a.destino);
      this.meta.scale.setScalar(a.destino.r / ENTREGAS[4].r);
      this._faro(a.destino, 0xffc52e);
      const mudo = a.sonando;
      this._alarma(mundo);
      if (policia.estrellas < a.g.calor) policia.delito(a.g.calor - policia.calor, mudo ? '¡Vienen por ti! ¡Vuela!' : '¡Sonó la alarma! ¡Vuela!', mundo);
      mundo.npcs.asustar(J.pos.x, J.pos.z, a.g.riesgo > 1 ? 18 : 12);
      multi.tocar();
      return;
    }
    if (J.vehiculo) a.enMoto = true;
    a.paso = policia.estrellas > 0 ? (a.enMoto ? 'escapar' : 'montar') : 'entregar';
    const D = a.destino;
    if (a.paso !== 'entregar' || J.adentro || J.rapidez > 6 || Math.hypot(D.x - J.pos.x, D.z - J.pos.z) > D.r) return;
    const rapido = a.t < 90 ? Math.round(a.paga * 0.25) : 0, fama = Math.round(a.paga * (mundo.progreso.bono - 1)), socios = cartel.miembros().length, union = Math.round(a.paga * 0.15 * Math.min(3, socios));
    this.hechos++;
    this.reposo[a.i] = this.t + REPOSO;
    if (socios) multi.mandar('cobro', a.i);
    this.cancelar();
    multi.tocar();
    ui.balance('Golpe cobrado', [`+$${a.paga}`, rapido && `+$${rapido} por rapidez`, fama && `+$${fama} por tu fama`, union && `+$${union} por tu cártel (${socios})`].filter(Boolean), 'bien');
    mundo.progreso.ganar(a.paga + rapido + fama + union, 3 + a.g.riesgo * 2, true);
    mundo.audio.caja();
    J.gesto('celebrar', 1.4, false);
  }

  /** La columna de la alarma más cercana, y su sonido. */
  _luces() {
    const p = this.jugador.pos;
    let mejor = null, dm = Infinity;
    if (this.alarmas.length && this.alarmas.some((o) => o.hasta < this.t)) this.alarmas = this.alarmas.filter((o) => o.hasta >= this.t);
    for (const o of this.alarmas) { const g = GOLPES[o.i], d = Math.hypot(g.x - p.x, g.z - p.z); if (d < dm) { dm = d; mejor = g; } }
    this.suena = mejor; // audio.js la toca
    this.sirena.visible = !!mejor && dm > 16; // de cerca taparía la pantalla con el parpadeo
    if (!mejor) return;
    this.sirena.position.set(mejor.x, 0, mejor.z);
    this.sirena.material.color.copy(this.t % 0.7 < 0.35 ? this.rojo : this.azul);
    this.sirena.material.opacity = 0.3;
  }
}
