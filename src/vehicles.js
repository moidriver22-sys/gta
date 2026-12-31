import * as THREE from 'three';
import { Malla, MAT, clamp, damp, fundirPiezas, letrero, soloVisible } from './utils.js';
import { detras } from './vista.js';
import { motoCalle, motoAlta, carroAveo, carroCorolla, autobus, camionAseo, bicicleta, NEGRO } from './modelos.js';
import { pickup, buseta, camionReparto, suv, van, carroViejo } from './camionetas.js';
import { alturaSuelo, superficieEn } from './map.js';
import { ZULIA } from './lugares.js';

// ───────────────────────── Catálogo ─────────────────────────
// Unidades: m, s, kg. vmax en m/s (x3.6 = km/h). agarre: qué tan rápido muere el derrape lateral.
// motor: perfil de sonido (ver src/motores.js). marchas: cambios de la caja.
export const CATALOGO = {
  bera: {
    tipo: 'moto',
    variantes: [
      { nombre: 'Bera SBR', color: 0xc4261d }, { nombre: 'Bera SBR', color: 0x1f4fc4 }, { nombre: 'Empire 150', color: 0x2c2f34 },
      { nombre: 'Bera BRF 150', color: 0x1c1d20, rack: 0x8d9296, tapa: 0x5d6166 }, { nombre: 'Bera SBR', color: 0x1f5fc0, rack: 0x9aa0a4 },
    ],
    vmax: 29, acel: 14, freno: 24, giro: 2.9, agarre: 7.5, derrape: 1.7, masa: 150, radio: 0.42, largo: 1.95, susp: 0.35,
    asiento: [0.79, -0.26], motor: 'calle', marchas: 5,
    armar: (col, v) => motoCalle(col, 'bera', v),
  },

  ek: {
    tipo: 'moto',
    variantes: [
      { nombre: 'EK Xpress', color: 0xc01a1a }, { nombre: 'Empire Horse', color: 0x22252a }, { nombre: 'EK Xpress', color: 0x1d4b7f },
    ],
    vmax: 25, acel: 11.5, freno: 20, giro: 2.6, agarre: 7, derrape: 1.9, masa: 165, radio: 0.43, largo: 2.05, susp: 0.4,
    asiento: [0.79, -0.24], motor: 'calle', marchas: 5,
    armar: (col) => motoCalle(col, 'ek'),
  },

  klr: {
    tipo: 'moto', caballito: true,
    variantes: [
      { nombre: 'KLR 650', color: 0x24402f, trail: true }, { nombre: 'DR 650', color: 0xf2f1ec, trail: false }, { nombre: 'KLR 650', color: 0xa8431f, trail: true },
    ],
    vmax: 32, acel: 16, freno: 22, giro: 2.55, agarre: 6.2, derrape: 1.4, masa: 195, radio: 0.45, largo: 2.2, susp: 1,
    asiento: [0.98, -0.24], motor: 'alta', marchas: 5,
    armar: (col, v) => motoAlta(col, v.trail),
  },

  aveo: {
    tipo: 'carro',
    variantes: [
      { nombre: 'Aveo', color: 0x3f5fa8 }, { nombre: 'Aveo', color: 0x8f1f1f }, { nombre: 'Aveo', color: 0xece9e1 }, { nombre: 'Aveo LT', color: 0xb9bdc0 }, { nombre: 'Aveo', color: 0xf0c413 },
    ],
    vmax: 30, acel: 10.5, freno: 24, giro: 2.15, agarre: 6, derrape: 1.25, masa: 1050, radio: 0.86, largo: 4.05, susp: 0.4,
    asiento: [0.4, 0], motor: 'carro', marchas: 5,
    armar: carroAveo,
  },

  corolla: {
    tipo: 'carro',
    variantes: [
      { nombre: 'Corolla Ojo de Gato', color: 0xf0eeea }, { nombre: 'Corolla Ojo de Gato', color: 0x1f4a3f }, { nombre: 'Corolla Ojo de Gato', color: 0x9f8c66 }, { nombre: 'Corolla Ojo de Gato', color: 0x232833 },
    ],
    vmax: 34, acel: 12, freno: 26, giro: 2.1, agarre: 5.4, derrape: 1.0, masa: 1150, radio: 0.87, largo: 4.45, susp: 0.35,
    asiento: [0.35, 0], motor: 'carro', marchas: 5,
    armar: (col) => carroCorolla(col),
  },

  pickup: {
    tipo: 'carro',
    variantes: [{ nombre: 'Hilux', color: 0xe9e7e0 }, { nombre: 'Silverado', color: 0x7a1f1c }, { nombre: 'Cheyenne', color: 0x24344a }, { nombre: 'Hilux', color: 0x8d9296 }],
    vmax: 31, acel: 11.5, freno: 23, giro: 1.95, agarre: 5.6, derrape: 1.1, masa: 1850, radio: 0.94, largo: 5.1, susp: 0.7, alto: 1.75, tolva: [1.6, -1.05],
    asiento: [0.6, 0.1], motor: 'carro', marchas: 5,
    armar: (col) => pickup(col),
  },
  buseta: {
    tipo: 'carro',
    variantes: [{ nombre: 'Buseta por puesto', color: 0x1f5fae }, { nombre: 'Buseta por puesto', color: 0x2f8f57 }, { nombre: 'Buseta por puesto', color: 0xb3362b }],
    vmax: 24, acel: 8, freno: 18, giro: 1.8, agarre: 5.6, derrape: 1.6, masa: 2400, radio: 0.98, largo: 5.3, susp: 0.6, alto: 2.3,
    asiento: [0.6, 1.2], motor: 'diesel', marchas: 5,
    armar: buseta,
  },
  reparto: {
    tipo: 'carro',
    variantes: [{ nombre: 'Camión 350 con cava', color: 0x1f4fa8 }, { nombre: 'Camión 350 con cava', color: 0xd9d6cc }, { nombre: 'Camión 350 con cava', color: 0xa8281f }],
    vmax: 21, acel: 6.5, freno: 15, giro: 1.65, agarre: 5.8, derrape: 2.4, masa: 4200, radio: 1.05, largo: 6.1, susp: 0.5, alto: 2.7, puntos: 4,
    asiento: [0.8, 1.4], motor: 'diesel', marchas: 5,
    armar: camionReparto,
  },

  // ───── Vida diaria ─────
  bici: {
    tipo: 'moto',
    variantes: [{ nombre: 'Bicicleta', color: 0x1f6fb5 }, { nombre: 'Bicicleta', color: 0xc03a2b }, { nombre: 'Bicicleta', color: 0x2f8f57 }],
    vmax: 10.5, acel: 5.5, freno: 13, giro: 2.7, agarre: 8, derrape: 3, masa: 85, radio: 0.36, largo: 1.7, susp: 0.1,
    asiento: [0.93, -0.22], motor: 'bici', marchas: 1,
    armar: bicicleta,
  },
  bus: {
    tipo: 'carro',
    variantes: [{ nombre: 'Encava de la ruta 7', color: 0x1f5fae }, { nombre: 'Encava de la ruta 7', color: 0xb3362b }],
    vmax: 19, acel: 5.5, freno: 14, giro: 1.55, agarre: 6, derrape: 3, masa: 6500, radio: 1.15, largo: 8, susp: 0.5, alto: 2.8, puntos: 5,
    asiento: [0.9, 3], motor: 'diesel', marchas: 5,
    armar: autobus,
  },
  aseo: {
    tipo: 'carro',
    variantes: [{ nombre: 'Camión del aseo', color: 0x2f8f57 }],
    vmax: 17, acel: 5, freno: 14, giro: 1.6, agarre: 6, derrape: 3, masa: 7000, radio: 1.15, largo: 7.2, susp: 0.3, alto: 2.7, puntos: 5,
    asiento: [0.9, 2.4], motor: 'diesel', marchas: 5,
    armar: () => camionAseo(),
  },

  // ───── PoliCarabobo ─────
  patrulla: {
    tipo: 'carro', oculto: true,
    variantes: [{ nombre: 'Patrulla PoliCarabobo', color: 0xf4f3ee }],
    vmax: 30, acel: 13.5, freno: 28, giro: 2.5, agarre: 6.4, derrape: 1.4, masa: 1350, radio: 0.87, largo: 4.45, susp: 0.35,
    asiento: [0.35, 0], motor: 'carro', marchas: 5,
    armar(col) {
      const p = carroCorolla(col, {
        vidrio: 0x07090c, rin: 0x3a3c40, // vidrios polarizados y rines de acero
        extra(m, sup) {
          for (const s of [-1, 1]) {
            const franja = (y0, y1, z0, z1, c, sale = 0.012) => m.parche(sup.y, z0, z1, [y0, y1], [y0, y1], c, s, sale, 8, 2);
            franja(0.44, 0.65, -0.84, 0.84, MARINO);
            franja(0.44, 0.65, -2.12, -1.68, MARINO);
            franja(0.44, 0.58, 1.68, 1.98, MARINO);
            franja(0.665, 0.685, -2.05, 1.3, DORADO);
            franja(0.692, 0.712, -2.05, 1.3, ROJO);
            franja(0.72, 0.755, -2.05, 1.3, CELESTE);
            franja(0.4, 0.425, -0.84, 0.84, CELESTE);
          }
          m.caja(1.15, 0.07, 0.32, 0, 1.5, -0.35, NEGRO); // base de la coctelera
          // Mataburro
          for (const y of [0.28, 0.48, 0.7]) m.barra([-0.62, y, 2.4], [0.62, y, 2.4], 0.075, NEGRO);
          for (const x of [-0.62, -0.22, 0.22, 0.62]) m.barra([x, 0.24, 2.4], [x, 0.74, 2.4], 0.075, NEGRO);
          for (const x of [-0.42, 0.42]) m.barra([x, 0.32, 2.1], [x, 0.32, 2.4], 0.08, NEGRO);
        },
      });
      for (const s of [-1, 1]) rotular(p.g, 1.6, 0.19, [s * 0.862, 0.545, 0], [0, (s * Math.PI) / 2, 0], '#ffffff');
      rotular(p.g, 1.15, 0.2, [0, 0.913, 1.24], [-Math.PI / 2 + 0.083, 0, 0], '#14244f'); // capó, se lee de frente
      rotular(p.g, 0.5, 0.075, [0, 0.87, -2.215], [0, Math.PI, 0], '#14244f');
      p.coctelera = luzPolicial([p.g, 0.5, 0.15, 0.27, [0.28, 1.6, -0.35], [-0.28, 1.6, -0.35]]);
      return p;
    },
  },

  patrullon: {
    tipo: 'carro', oculto: true,
    variantes: [{ nombre: 'Pick-up PoliCarabobo', color: 0xf4f3ee }],
    vmax: 32, acel: 13, freno: 26, giro: 2.2, agarre: 6.2, derrape: 1.2, masa: 1950, radio: 0.94, largo: 5.1, susp: 0.7, alto: 1.8, tolva: [1.6, -1.25],
    asiento: [0.6, 0.1], motor: 'carro', marchas: 5,
    armar(col) {
      const p = pickup(col, {
        vidrio: 0x07090c, rin: GRIS_RIN,
        extra(m) {
          for (const s of [-1, 1]) {
            m.caja(0.015, 0.2, 1.9, s * 0.925, 0.82, 0.12, MARINO).caja(0.015, 0.035, 4.3, s * 0.925, 0.96, -0.2, CELESTE).caja(0.015, 0.02, 4.3, s * 0.925, 0.995, -0.2, DORADO);
            m.tubo([s * 0.74, 1.1, -0.95], [s * 0.74, 1.75, -0.95], 0.035, 0.035, NEGRO).tubo([s * 0.74, 1.72, -0.95], [s * 0.74, 1.12, -2.1], 0.03, 0.03, NEGRO);
          }
          m.barra([-0.74, 1.74, -0.95], [0.74, 1.74, -0.95], 0.06, NEGRO).caja(1.2, 0.07, 0.3, 0, 1.75, -0.12, NEGRO);
          for (const y of [0.42, 0.72, 1]) m.barra([-0.66, y, 2.66], [0.66, y, 2.66], 0.07, NEGRO);
          for (const x of [-0.66, 0.66]) m.barra([x, 0.36, 2.66], [x, 1.03, 2.66], 0.07, NEGRO);
        },
      });
      for (const s of [-1, 1]) rotular(p.g, 1.7, 0.17, [s * 0.937, 0.82, 0.12], [0, (s * Math.PI) / 2, 0], '#ffffff');
      rotular(p.g, 0.9, 0.13, [0, 0.86, -2.545], [0, Math.PI, 0], '#14244f');
      p.coctelera = luzPolicial([p.g, 0.52, 0.15, 0.25, [0.3, 1.85, -0.12], [-0.3, 1.85, -0.12]]);
      return p;
    },
  },

  motopoli: {
    tipo: 'moto', oculto: true,
    variantes: [{ nombre: 'Moto PoliCarabobo', color: 0xf4f3ee }],
    vmax: 36, acel: 18, freno: 26, giro: 2.8, agarre: 7, derrape: 1.6, masa: 210, radio: 0.45, largo: 2.2, susp: 1,
    asiento: [0.98, -0.24], motor: 'alta', marchas: 5,
    armar(col) {
      const p = motoAlta(col, true), m = new Malla();
      for (const s of [-1, 1]) {
        m.hexa([0.14, 0.5, 0.012], [0.1, 0.52, 0.012], [0.7, 0.78], [0.84, 0.9], MARINO, s * 0.205); // franja en las aletas
        m.hexa([0.14, 0.5, 0.012], [0.13, 0.51, 0.012], [0.85, 0.91], [0.875, 0.935], CELESTE, s * 0.205);
        m.caja(0.13, 0.3, 0.42, s * 0.25, 0.72, -0.72, col).caja(0.14, 0.13, 0.43, s * 0.25, 0.72, -0.72, MARINO); // maletas
        m.caja(0.14, 0.025, 0.43, s * 0.25, 0.81, -0.72, DORADO).caja(0.14, 0.025, 0.43, s * 0.25, 0.63, -0.72, ROJO);
        rotular(p.g, 0.41, 0.075, [s * 0.324, 0.72, -0.72], [0, (s * Math.PI) / 2, 0], '#ffffff');
      }
      m.barra([0, 0.95, -0.98], [0, 1.42, -1.02], 0.035, NEGRO);
      p.g.add(m.malla(MAT.color));
      const my = 1.24; // altura del manubrio
      p.coctelera = luzPolicial(
        [p.g, 0.12, 0.1, 0.1, [0.065, 1.45, -1.02], [-0.065, 1.45, -1.02]],
        [p.giros[0], 0.09, 0.08, 0.06, [0.17, my - 0.1, 0.14], [-0.17, my - 0.1, 0.14]],
      );
      return p;
    },
  },

  // ───── Las que salen en los videos del barrio ─────
  suv: {
    tipo: 'carro',
    variantes: [{ nombre: 'Grand Vitara', color: 0x5f1a24 }, { nombre: 'Grand Vitara', color: 0x1b1c1f }, { nombre: 'Terios', color: 0xb9bdc0 }],
    vmax: 31, acel: 11, freno: 24, giro: 2.0, agarre: 5.7, derrape: 1.15, masa: 1550, radio: 0.9, largo: 4.2, susp: 0.65, alto: 1.8,
    asiento: [0.55, 0.05], motor: 'carro', marchas: 5,
    armar: (col) => suv(col),
  },
  van: {
    tipo: 'carro',
    variantes: [{ nombre: 'Hiace', color: 0x17181b }, { nombre: 'Hiace', color: 0xeceae3 }],
    vmax: 27, acel: 9, freno: 20, giro: 1.9, agarre: 5.6, derrape: 1.4, masa: 1900, radio: 0.92, largo: 4.75, susp: 0.6, alto: 2.05,
    asiento: [0.6, 0.7], motor: 'diesel', marchas: 5,
    armar: (col) => van(col),
  },
  lanos: {
    tipo: 'carro',
    variantes: [{ nombre: 'Lanos', color: 0xefeee8 }, { nombre: 'Lanos', color: 0x1f4a34 }, { nombre: 'Fiat Uno', color: 0x8b8f94, corto: true }],
    vmax: 29, acel: 10, freno: 23, giro: 2.15, agarre: 5.7, derrape: 1.2, masa: 1000, radio: 0.85, largo: 4.1, susp: 0.4,
    asiento: [0.36, 0], motor: 'carro', marchas: 5,
    armar: (col, v) => carroViejo(col, v?.corto),
  },
};

const MARINO = 0x14244f, CELESTE = 0x58b4e6, ROJO = 0xc8202a, DORADO = 0xe0ad2c, GRIS_RIN = 0x3a3c40;

/** Rótulo POLICARABOBO dibujado en canvas (sin imágenes externas). */
function rotular(grupo, ancho, alto, pos, giro, tinta) {
  const t = letrero('POLICARABOBO', ancho, alto, { fondo: null, tinta });
  t.position.set(...pos);
  t.rotation.set(...giro);
  grupo.add(t);
}

/** Pares de faros rojo/azul. Devuelve [materialRojo, materialAzul] para que police.js los haga titilar. */
function luzPolicial(...pares) {
  const mats = [0xb3261e, 0x2347b8].map((color) => new THREE.MeshBasicMaterial({ color }));
  for (const [grupo, w, h, d, ...sitios] of pares) {
    sitios.forEach((s, i) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats[i]);
      m.position.set(...s);
      grupo.add(m);
    });
  }
  return mats;
}

// ───────────────────────── Vehículo ─────────────────────────
const CONTROL = () => ({ gas: 0, giro: 0, mano: false, caballito: false, provocar: false });
let serie = 0;

/**
 * Cómo rueda cada superficie, comparada con el asfalto.
 * agarre: de lado. acel y tope: motor. roce: cuánto frena sola. salto: brincos de la suspensión.
 */
const PISOS = {
  asfalto: { agarre: 1, acel: 1, tope: 1, roce: 0, salto: 0 },
  acera: { agarre: 0.95, acel: 1, tope: 0.95, roce: 0, salto: 0 },
  tierra: { agarre: 0.6, acel: 0.88, tope: 0.84, roce: 0.12, salto: 0.5, polvo: 0xc9b08a },
  pasto: { agarre: 0.65, acel: 0.85, tope: 0.75, roce: 0.25, salto: 0.6, polvo: 0xa89a6a },
  arena: { agarre: 0.48, acel: 0.74, tope: 0.6, roce: 0.55, salto: 0.25, polvo: 0xe2cb9a },
};
const ENDURO = 0.55; // las motos altas (KLR, DR) pierden solo una parte en la tierra

/**
 * Puestos además del que maneja: [x, y, z, a la vista]. +x es la izquierda. En los carros van detrás del papel ahumado y el
 * lugar solo dice por qué ventana disparan; en la tolva de las pick-up y en las motos se ven.
 */
const ATRAS = (e) => {
  const [y, z] = e.asiento;
  if (e.tipo === 'moto') return e.motor === 'bici' ? [] : [[0, y + 0.05, z - 0.45, true]];
  const ancho = e.radio * 0.5, L = [[-ancho, y, z, false]];
  if (e.tolva) return [...L, [ancho, e.tolva[0], e.tolva[1], true], [-ancho, e.tolva[0], e.tolva[1] - 0.25, true], [0, e.tolva[0], e.tolva[1] - 0.8, true]];
  for (const fila of e.largo > 5.2 ? [0.9, 1.9] : [0.85]) L.push([ancho, y, z - fila, false], [-ancho, y, z - fila, false]);
  return L;
};
for (const e of Object.values(CATALOGO)) e.atras = ATRAS(e);

export class Vehiculo {
  constructor(modelo, x, z, rumbo = 0, variante = 0) {
    const e = CATALOGO[modelo];
    this.variante = variante % e.variantes.length;
    const v = e.variantes[this.variante];
    this.id = ++serie;
    this.modelo = modelo;
    this.esp = e;
    this.nombre = v.nombre;
    this.esMoto = e.tipo === 'moto';
    this.pos = new THREE.Vector3(x, alturaSuelo(x, z), z);
    this.vel = new THREE.Vector3();
    this.rumbo = rumbo;
    this.ctrl = CONTROL();
    this.conductor = null; // 'jugador' | 'npc' | 'policia' | null
    this.jinete = null; // Personaje visible sobre la moto
    this.atras = []; // pasajeros por puesto: Personaje o nada (ver ATRAS)
    this.nAtras = 0;
    this.robado = false;
    this.vida = 100; // lo que aguanta de bala
    this.giro = 0;
    this.inclina = 0;
    this.cabeceo = 0;
    this.caballito = 0;
    this.susp = 0;
    this.vSusp = 0;
    this.enAire = false;
    this.derrapando = 0;
    this.golpe = 0; // impacto del último cuadro (m/s)
    this.golpeA = null;
    this.rpm = 0; // 0 = ralentí, 1 = corte
    this.marcha = 0;
    this.corte = 0; // s que quedan del cambio de marcha

    // Jerarquía: posición/rumbo > inclinación lateral > cabeceo sobre el eje trasero > modelo
    this.grupo = soloVisible(new THREE.Group());
    this.gInc = new THREE.Group();
    this.gCab = new THREE.Group();
    this.gMod = new THREE.Group();
    const p = e.armar(v.color, v);
    this.partes = p;
    const rt = p.apoyos.at(-1);
    this.ejeTras = { y: rt.y, z: rt.z };
    this.gCab.position.set(0, this.ejeTras.y, this.ejeTras.z);
    this.gMod.position.set(0, -this.ejeTras.y, -this.ejeTras.z);
    this.gMod.add(p.g);
    this.gCab.add(this.gMod);
    this.gInc.add(this.gCab);
    this.grupo.add(this.gInc);
    this.malla = fundirPiezas(this.grupo, e.largo / 2 + 1.2, p.ruedas.map(([m]) => m));
    const o = Math.max(0, e.largo / 2 - e.radio);
    this.circulos = this.esMoto ? [-o, o] : Array.from({ length: e.puntos ?? 3 }, (_, i, n = e.puntos ?? 3) => -o + (2 * o * i) / (n - 1));
    this.colocar();
  }

  get rapidez() { return Math.sqrt(this.vel.x * this.vel.x + this.vel.z * this.vel.z); }
  get kmh() { return this.rapidez * 3.6; }
  adelante() { return this.vel.x * Math.sin(this.rumbo) + this.vel.z * Math.cos(this.rumbo); }

  soltarControles() { this.ctrl = CONTROL(); }

  sentar(personaje, desde = null) {
    this.jinete = personaje;
    const [y, z] = this.esp.asiento;
    personaje.grupo.position.set(0, y - 0.88, z);
    personaje.grupo.rotation.set(0, 0, 0);
    this.gMod.add(personaje.grupo);
    personaje.grupo.visible = this.esMoto; // en los carros va detrás del papel ahumado
    if (desde) { // sube desde donde estaba parado, en vez de aparecer sentado
      const dx = desde.x - this.pos.x, dz = desde.z - this.pos.z, s = Math.sin(this.rumbo), k = Math.cos(this.rumbo);
      this.sube = { t: 0, de: new THREE.Vector3(dx * k - dz * s, desde.y - this.pos.y, dx * s + dz * k), a: personaje.grupo.position.clone() };
      personaje.grupo.visible = true;
    }
  }

  /** Primer puesto libre (1, 2…) para un pasajero, o 0 si va lleno. */
  puestoLibre() { for (let i = 0; i < this.esp.atras.length; i++) if (!this.atras[i]) return i + 1; return 0; }

  /** Sienta a `pj` de pasajero en el puesto `i` (desde 1). */
  sentarAtras(i, pj) {
    const [x, y, z, ve] = this.esp.atras[i - 1];
    this.atras[i - 1] = pj;
    this.nAtras++;
    pj.atras = true;
    pj.grupo.removeFromParent();
    pj.grupo.position.set(x, y - 0.88, z);
    pj.grupo.rotation.set(0, 0, 0);
    this.gMod.add(pj.grupo);
    pj.grupo.visible = ve;
    pj.malla.skeleton.fijo = false;
  }

  /** Lo baja del puesto. Quien lo llame lo pone de nuevo en la calle. */
  quitarAtras(pj) {
    const i = this.atras.indexOf(pj);
    if (i < 0) return;
    this.atras[i] = null;
    this.nAtras--;
    pj.atras = false;
    pj.tiro = null;
    pj.grupo.removeFromParent();
    pj.grupo.visible = true;
  }

  /** Mueve a los pasajeros que se ven. */
  _posarAtras(dt) {
    for (let i = 0; i < this.atras.length; i++) {
      const pj = this.atras[i];
      if (!pj || !this.esp.atras[i][3]) continue;
      if (this.esMoto) pj.montar(dt, 0.14); else pj.enTolva(dt);
    }
  }

  /** De dónde sale el tiro del puesto `i` (0: el que maneja) cuando apunta hacia `yaw`. Escribe en `o`. */
  boca(i, yaw, o) {
    const s = Math.sin(this.rumbo), k = Math.cos(this.rumbo), q = i ? this.esp.atras[i - 1] : [this.esMoto ? 0 : this.esp.radio * 0.5, 0, this.esp.asiento[1], this.esMoto];
    const alto = i && this.esp.tolva && q[3] ? 2.1 : this.esMoto ? 1.42 : (this.esp.alto ?? 1.45) - 0.3;
    // Por la ventana de su lado; el que va a la vista, desde donde está sentado
    const x = q[3] ? q[0] : Math.sign(q[0] || 1) * (this.esp.radio + 0.12), fuera = q[3] ? 0.62 : 0.25;
    o.x = this.pos.x + k * x + s * q[2] + Math.sin(yaw) * fuera;
    o.y = this.pos.y + alto;
    o.z = this.pos.z - s * x + k * q[2] + Math.cos(yaw) * fuera;
    return o;
  }

  /** Potencia que le queda al motor. */
  get fuerza() { return this.vida <= 0 ? 0 : this.vida < 45 ? 0.45 + this.vida / 82 : 1; }
  /** dureza: el camión del convoy aguanta varias veces más que un carro. */
  balear(dano) { this.vida = Math.max(0, this.vida - dano / (this.dureza ?? 1)); }

  _subiendo(dt) {
    const u = this.sube, j = this.jinete;
    u.t = j ? u.t + dt / 0.32 : 1;
    const f = clamp(u.t, 0, 1), q = f * f * (3 - 2 * f);
    if (j) { j.grupo.position.lerpVectors(u.de, u.a, q); j.grupo.position.y += Math.sin(q * Math.PI) * (this.esMoto ? 0.22 : 0); }
    if (f >= 1) { this.sube = null; if (j) j.grupo.visible = this.esMoto; }
  }

  bajar() {
    this.sube = null;
    const j = this.jinete;
    if (j) this.gMod.remove(j.grupo);
    this.jinete = null;
    return j;
  }

  actualizar(dt, mundo) {
    const { colisiones, efectos } = mundo, e = this.esp, c = this.ctrl;
    this.golpe = this.roza = 0;
    this.golpeA = null;
    if (!this.conductor && !this.enAire && this.rapidez < 0.05 && Math.abs(this.susp) < 0.002) {
      this.vel.set(0, 0, 0);
      this.inclina = this.esMoto ? 0.16 : 0; // apoyada en la pata
      const q = this.puesto ??= { x: NaN, z: NaN, rumbo: 0 }; // estacionado: solo se recoloca si lo empujaron
      this.quieto = this.malla.skeleton.fijo = true;
      if (q.x !== this.pos.x || q.z !== this.pos.z || q.rumbo !== this.rumbo) { this.colocar(); q.x = this.pos.x; q.z = this.pos.z; q.rumbo = this.rumbo; }
      return;
    }
    this.quieto = this.malla.skeleton.fijo = false;
    if (this.puesto) this.puesto.x = NaN;
    const nombre = this.enAire ? this.piso ?? 'asfalto' : superficieEn(this.pos.x, this.pos.z), P = PISOS[nombre], F = this.pisa ??= { agarre: 1, acel: 1, tope: 1, roce: 0 };
    this.piso = nombre;
    const mitiga = e.caballito && P.polvo ? 1 - ENDURO : 1; // el cambio de piso se siente, pero no de golpe
    for (const q in F) { const base = q === 'roce' ? 0 : 1; F[q] = damp(F[q], base + (P[q] - base) * mitiga, 7, dt); }
    // La dirección entra más suave rápido que despacio y vuelve sola al centro
    this.giro = damp(this.giro, c.giro, c.giro ? 10 - 4 * clamp(this.rapidez / e.vmax, 0, 1) : 12, dt);

    let vf = this.adelante();
    const rap = Math.abs(vf);
    const mano = c.mano || !this.conductor;

    // Rumbo
    if (!this.enAire) {
      let yaw = this.giro * e.giro * clamp(rap / 5.5, 0, 1) * (1 - 0.52 * clamp(rap / e.vmax, 0, 1)) * (vf < 0 ? -1 : 1);
      if (c.mano && rap > 4) yaw *= 1.5;
      if (this.caballito > 0.15) yaw *= 0.55;
      this.rumbo += yaw * dt;
    }
    const s = Math.sin(this.rumbo), k = Math.cos(this.rumbo);
    // Con el rumbo nuevo, la velocidad vieja se reparte: lo que sobra de lado es el derrape
    vf = this.vel.x * s + this.vel.z * k;
    let vl = this.vel.x * k - this.vel.z * s;

    if (!this.enAire) {
      const impulso = c.provocar ? 1.4 : 1, tope = e.vmax * (c.provocar ? 1.14 : 1) * F.tope;
      if (c.gas > 0) {
        if (vf < -0.5) vf += e.freno * (0.5 + F.agarre / 2) * dt;
        else vf += e.acel * F.acel * this.fuerza * impulso * c.gas * Math.max(0, 1 - (vf / tope) ** 2) * (c.mano ? 0.35 : 1) * dt;
      } else if (c.gas < 0) {
        if (vf > 0.5) vf = Math.max(0, vf - e.freno * (0.5 + F.agarre / 2) * dt);
        else vf -= e.acel * this.fuerza * 0.6 * Math.max(0, 1 - (vf / 7) ** 2) * dt;
      } else vf -= vf * (0.55 + F.roce) * dt;
      if (mano) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 8.5 * dt);
      if (vf > tope) vf = damp(vf, tope, 2, dt);
      const agarre = c.mano ? e.derrape : e.agarre * F.agarre * (1 - 0.45 * clamp((Math.abs(vl) - 3.5) / 2.5, 0, 1)); // al pasarse, se va soltando poco a poco
      const antes = Math.abs(vl);
      vl *= Math.exp(-agarre * dt);
      if (c.gas > 0) vf += Math.sign(vf) * (antes - Math.abs(vl)) * 0.45; // el derrape devuelve impulso
    }
    this.vel.x = s * vf + k * vl;
    this.vel.z = k * vf - s * vl;
    this.derrapando = this.enAire ? 0 : clamp((Math.abs(vl) - 1.6) / 5, 0, 1);

    const ax = this.pos.x, az = this.pos.z;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this._chocarMundo(colisiones);

    // Suelo, saltos y suspensión
    const suelo = alturaSuelo(this.pos.x, this.pos.z), previo = this.pos.y;
    if (this.enAire) {
      this.vel.y -= 19 * dt;
      this.pos.y += this.vel.y * dt;
      if (this.pos.y <= suelo) {
        this.vSusp += this.vel.y * 0.55;
        this.pos.y = suelo;
        this.vel.y = 0;
        this.enAire = false;
      }
    } else {
      const sube = (suelo - previo) / dt;
      if (suelo > previo) {
        this.vSusp -= Math.min(1.6, sube * 0.22);
        this.pos.y = suelo;
        this.vel.y = Math.min(3.4, sube) * (0.45 + e.susp * 0.55);
      } else if (previo - suelo > 0.015 && this.vel.y > 1.1 && rap > 9) {
        this.enAire = true; // despegó del policía acostado
      } else {
        this.pos.y = Math.max(suelo, previo - 4 * dt);
        this.vel.y = Math.max(0, this.vel.y - 12 * dt);
      }
    }
    this.vSusp += (-this.susp * 170 - this.vSusp * (9 + 5 * (1 - e.susp))) * dt;
    this.susp = clamp(this.susp + this.vSusp * dt, -0.12, 0.1);

    // Caballito
    const puede = e.caballito && c.caballito && c.gas > 0 && vf > 2.5 && !c.mano;
    const meta = puede ? 0.78 + Math.sin(performance.now() * 0.004) * 0.07 : 0;
    this.caballito = damp(this.caballito, meta, puede ? 3.2 : 5, dt);
    if (this.caballito < 0.002) this.caballito = 0;

    // Aspecto
    const acel = clamp((c.gas > 0 ? 1 : c.gas < 0 && vf > 1 ? -1.6 : 0) + (c.mano && rap > 3 ? -1 : 0), -1.6, 1);
    this.cabeceo = damp(this.cabeceo, acel * (this.esMoto ? 0.03 : 0.022), 6, dt);
    const lateral = this.giro * clamp(rap / 11, 0, 1);
    this.inclina = damp(this.inclina, this.esMoto ? -lateral * 0.55 : lateral * 0.055, 8, dt);
    for (const [m, r] of this.partes.ruedas) {
      const libre = this.caballito > 0.2 && m === this.partes.ruedas[0][0];
      const bloq = c.mano && m === this.partes.ruedas.at(-1)[0] && c.gas <= 0;
      if (!bloq) m.rotation.x += ((libre ? vf * 0.8 : vf + (c.mano && c.gas > 0 ? 9 : 0)) / r) * dt;
    }
    for (const g of this.partes.giros) g.rotation.y = this.giro * 0.5 * (1 - 0.6 * clamp(rap / e.vmax, 0, 1));
    if (this.grupo.visible) this.colocar();
    this._motor(dt, vf);
    if (this.sube) this._subiendo(dt);
    if (this.nAtras) this._posarAtras(dt);
    this.jinete?.montar(dt, 0.12 + clamp(rap / e.vmax, 0, 1) * 0.3 - this.caballito * 0.35, this.modelo === 'bici' ? (this.pedal = (this.pedal ?? 0) + (c.gas > 0 ? Math.max(1.5, rap) : 0) * 1.6 * dt) : null);

    if (this.vida < 60 && Math.random() < (this.vida < 25 ? 20 : 8) * dt) { // motor picado a tiros
      const z = this.esMoto ? 0.1 : e.largo * 0.4;
      efectos.emitir(this.pos.x + s * z, this.pos.y + 0.8, this.pos.z + k * z, { vy: 1.5, tam: 0.24, crece: 3, vida: 1.2, caos: 0.4, color: this.vida < 25 ? 0x35302e : 0xa9a49d });
    }
    // Caucho, humo y polvo
    if (P.polvo && !this.enAire && rap > 4) {
      this.vSusp += (Math.random() - 0.5) * P.salto * Math.min(1, rap / 12) * mitiga * dt * 30;
      if (this.grupo.visible && Math.random() < Math.min(16, rap) * dt) efectos.emitir(this.pos.x + s * this.ejeTras.z + (Math.random() - 0.5) * this.esp.radio, this.pos.y + 0.12, this.pos.z + k * this.ejeTras.z, { vx: -s * rap * 0.08 + 0.5, vz: -k * rap * 0.08, tam: 0.16 + rap * 0.008, crece: 3.4, vida: 1.1, vy: 0.5, color: P.polvo });
    }
    const quema = c.gas > 0 && c.mano && rap < 9;
    if (!this.enAire && (this.derrapando > 0.12 || (c.mano && rap > 5) || quema)) {
      const zt = this.ejeTras.z;
      const huellas = [];
      for (const l of this.esMoto ? [0] : [-0.72, 0.72]) {
        const ox = s * zt + k * l, oz = k * zt - s * l;
        const hx = this.pos.x + ox, hz = this.pos.z + oz, antes = this.huellas?.[huellas.length] ?? [ax + ox, az + oz];
        huellas.push([hx, hz]);
        if (rap > 1) efectos.marca(antes[0], antes[1], hx, hz, this.pos.y + 0.02, this.esMoto ? 0.1 : 0.17);
        if (Math.random() < 28 * dt) efectos.emitir(this.pos.x + ox, this.pos.y + 0.15, this.pos.z + oz, { tam: 0.2, crece: 2, vida: 0.75 });
      }
      this.huellas = huellas;
    } else this.huellas = null;
    if (c.provocar && Math.random() < 13 * dt) { // llamaradas por el escape
      const z = -e.largo / 2;
      efectos.emitir(this.pos.x + s * z - k * 0.2, this.pos.y + 0.4, this.pos.z + k * z + s * 0.2, { vx: -s * 3, vz: -k * 3, tam: 0.15, vida: 0.25, caos: 0.5, color: Math.random() < 0.5 ? 0xff8a2a : 0xffd25a });
    }
  }

  /** Revoluciones y cambios: de aquí sale el sonido del motor. */
  _motor(dt, vf) {
    const c = this.ctrl, n = this.esp.marchas, r = Math.abs(vf) / this.esp.vmax, gas = c.gas > 0 && vf > -0.5;
    let k = (r * n) / (this.marcha + 1);
    this.corte = Math.max(0, this.corte - dt);
    if (k > 0.93 && this.marcha < n - 1) { this.marcha++; this.corte = 0.14; }
    else if (this.marcha > 0 && k < (0.93 * this.marcha) / (this.marcha + 1) - 0.13) this.marcha--;
    k = (r * n) / (this.marcha + 1);
    let meta = Math.max(k, gas ? 0.34 : 0); // embrague patinando al arrancar
    if (gas && (c.mano || this.enAire)) meta = 0.97;
    if (c.provocar) meta = Math.min(1.08, meta + 0.2 + Math.sin(performance.now() * 0.02) * 0.05);
    if (this.corte > 0) meta *= 0.8;
    this.rpm = damp(this.rpm, meta, meta > this.rpm ? 9 : this.esp.motor === 'alta' ? 3.2 : 5, dt);
  }

  _chocarMundo(col) {
    const s = Math.sin(this.rumbo), k = Math.cos(this.rumbo);
    for (const o of this.circulos) {
      const h = col.circulo(this.pos.x + s * o, this.pos.z + k * o, this.esp.radio);
      if (!h) continue;
      this.pos.x += h.nx * h.pen;
      this.pos.z += h.nz * h.pen;
      const vn = this.vel.x * h.nx + this.vel.z * h.nz;
      if (vn < 0) {
        this.vel.x -= h.nx * vn * 1.22;
        this.vel.z -= h.nz * vn * 1.22;
        if (-vn > this.golpe) { this.golpe = -vn; this.golpeA = null; }
        const t = Math.abs(this.vel.x * h.nz - this.vel.z * h.nx); // lo que corre de lado contra la pared
        if (t > 4 && t > this.roza) { this.roza = t; const p = this.rozaEn ??= { x: 0, y: 0, z: 0 }; p.x = this.pos.x + s * o - h.nx * this.esp.radio; p.y = this.pos.y + 0.45; p.z = this.pos.z + k * o - h.nz * this.esp.radio; }
      }
      // La pared endereza el vehículo en vez de dejarlo clavado
      this.rumbo += clamp(o * (h.nx * k - h.nz * s) * h.pen * 0.6, -0.06, 0.06);
    }
  }

  colocar() {
    this.malla.skeleton.sucio = true;
    this.grupo.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.grupo.rotation.y = this.rumbo;
    this.gInc.rotation.z = this.inclina;
    this.gCab.rotation.x = -this.cabeceo - this.caballito;
    const sube = this.susp * (this.esMoto ? 0.6 : 1);
    this.gMod.position.y = -this.ejeTras.y + sube;
    // La suspensión mueve la carrocería, no los cauchos: cada rueda se queda pegada al piso
    for (const { o, y, x, z } of this.partes.apoyos) {
      const cab = Math.sin(this.cabeceo) * (z - this.ejeTras.z), rol = this.esMoto ? 0 : Math.sin(this.inclina) * x;
      o.position.y = y - sube - cab - rol;
    }
  }

  /** Distancia de un punto a la carrocería (negativa si está adentro). */
  distancia(x, z) {
    const s = Math.sin(this.rumbo), k = Math.cos(this.rumbo);
    let m = Infinity;
    for (const o of this.circulos) { const dx = x - this.pos.x - s * o, dz = z - this.pos.z - k * o; m = Math.min(m, dx * dx + dz * dz); }
    return Math.sqrt(m) - this.esp.radio;
  }
}

/** Libera de la GPU lo que es propio del objeto (los materiales compartidos se quedan). */
export function liberar(objeto) {
  objeto.traverse((o) => {
    o.geometry?.dispose();
    o.skeleton?.dispose();
    if (o.material && !Object.values(MAT).includes(o.material)) { o.material.map?.dispose(); o.material.dispose(); }
  });
}

/** Dueño de todos los vehículos: actualización y choques entre ellos. */
export class Vehiculos {
  constructor(escena) {
    this.escena = escena;
    this.lista = [];
    this.porMasa = 0;
    this.ver = 260; // m: más lejos no se dibujan (lo pone calidad.js)
  }

  crear(modelo, x, z, rumbo, variante) {
    const v = new Vehiculo(modelo, x, z, rumbo, variante);
    this.lista.push(v);
    this.escena.add(v.grupo);
    return v;
  }

  quitar(v) {
    for (const pj of v.atras) if (pj) v.quitarAtras(pj);
    this.lista = this.lista.filter((o) => o !== v);
    this.escena.remove(v.grupo);
    liberar(v.grupo);
  }

  /** Vehículo más cercano al que se puede subir. */
  cercano(x, z, max = 2.3) {
    let mejor = null, dm = max;
    for (const v of this.lista) {
      if (v.conductor === 'policia' || v.conductor === 'jugador' || v.conductor === 'rival') continue;
      if (Math.abs(v.pos.x - x) + Math.abs(v.pos.z - z) > 14) continue;
      const d = v.distancia(x, z);
      if (d < dm) { dm = d; mejor = v; }
    }
    return mejor;
  }

  libre(x, z, radio = 4) { return this.lista.every((v) => Math.hypot(v.pos.x - x, v.pos.z - z) > radio); }

  actualizar(dt, mundo) {
    const L = this.lista, n = L.length;
    for (let i = 0; i < n; i++) L[i].actualizar(dt, mundo);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (!L[i].quieto || !L[j].quieto) this._par(L[i], L[j]); // dos estacionados no se chocan
  }

  /** Una vez por cuadro: solo se dibuja lo que está a la vista y no quedó a la espalda de la cámara. */
  mostrar(foco) {
    for (const v of this.lista) {
      const si = v.conductor === 'jugador' || (Math.abs(v.pos.x - foco.x) + Math.abs(v.pos.z - foco.z) < this.ver && !detras(v.pos.x, v.pos.z, 14));
      if (si && !v.grupo.visible) v.colocar(); // mientras no se veía rodaba sin mover el modelo
      v.grupo.visible = si;
    }
  }

  _par(a, b) {
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, m = (a.esp.largo + b.esp.largo) / 2 + 0.3;
    if (dx * dx + dz * dz > m * m) return;
    let peor = null;
    for (const oa of a.circulos) {
      const xa = a.pos.x + Math.sin(a.rumbo) * oa, za = a.pos.z + Math.cos(a.rumbo) * oa;
      for (const ob of b.circulos) {
        const ex = b.pos.x + Math.sin(b.rumbo) * ob - xa, ez = b.pos.z + Math.cos(b.rumbo) * ob - za;
        const d = Math.hypot(ex, ez) || 0.001, pen = a.esp.radio + b.esp.radio - d;
        if (pen > 0 && (!peor || pen > peor.pen)) peor = { pen, nx: ex / d, nz: ez / d, oa, ob };
      }
    }
    if (!peor) return;
    const corre = Math.hypot(b.vel.x - a.vel.x, b.vel.z - a.vel.z), mas = a.rapidez > b.rapidez ? a : b;
    if (corre > 4 && corre > mas.roza) { mas.roza = corre; const p = mas.rozaEn ??= { x: 0, y: 0, z: 0 }; p.x = a.pos.x + Math.sin(a.rumbo) * peor.oa + peor.nx * a.esp.radio; p.y = a.pos.y + 0.5; p.z = a.pos.z + Math.cos(a.rumbo) * peor.oa + peor.nz * a.esp.radio; }
    const { pen, nx, nz, oa, ob } = peor, M = a.esp.masa + b.esp.masa, fa = b.esp.masa / M, fb = a.esp.masa / M;
    a.pos.x -= nx * pen * fa; a.pos.z -= nz * pen * fa;
    b.pos.x += nx * pen * fb; b.pos.z += nz * pen * fb;
    const vn = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
    if (vn >= 0) return;
    const va = a.vel.x * nx + a.vel.z * nz, vb = -(b.vel.x * nx + b.vel.z * nz); // cuánto embiste cada uno
    const J = -vn * 1.3;
    a.vel.x -= nx * J * fa; a.vel.z -= nz * J * fa;
    b.vel.x += nx * J * fb; b.vel.z += nz * J * fb;
    const torque = (v, o, sx, sz, f) => { v.rumbo += clamp(o * (sx * Math.cos(v.rumbo) - sz * Math.sin(v.rumbo)) * J * f * 0.012, -0.12, 0.12); };
    torque(a, oa, -nx, -nz, fa);
    torque(b, ob, nx, nz, fb);
    if (-vn > a.golpe) { a.golpe = -vn; a.golpeA = b; a.culpa = va > vb; }
    if (-vn > b.golpe) { b.golpe = -vn; b.golpeA = a; b.culpa = vb > va; }
  }
}

/** Reparte vehículos estacionados por el barrio. */
export function estacionar(vehiculos) {
  const E = Math.PI / 2;
  // [modelo, x, z, rumbo, variante]
  const puestos = [
    ['aveo', 58.5, 11.5, 0, 4], // el amarillo del final de la calle
    ['corolla', -1.4, -13, E, 1], ['corolla', -1.4, -17, E, 3], // bajo los árboles, contra el muro de bloque
    ['aveo', 47.5, -37.6, E, 3], ['ek', 54.2, -39.4, 2.2, 1], ['bera', 42.6, -39.6, 0.9, 1], // el terreno de tierra
    ['corolla', -74.9, -32, 0, 1], ['aveo', -74.9, -38, 0, 0], ['corolla', -74.9, -44, 0, 3], // frente al edificio comercial
    ['klr', -13, 2.6, 0.5, 1], ['bera', -12.8, -1, 0.7, 2], ['klr', 10, 12.4, -0.6, 0],
    ['corolla', -34.5, 17, E, 0], // el que están lavando en el autolavado
    ['bici', -11.5, -20, 0.4, 0], ['bici', 14.6, -29.6, 1.9, 1], ['bici', 45, 13.6, -0.6, 2], ['bici', -60.9, 30, 0.1, 0], ['bici', 8, -130.5, 1.4, 1],
    ['aveo', 20, 23.2, -E, 2], ['ek', -52, 22.9, -E, 0], ['corolla', -65.1, 40, Math.PI, 2], ['bera', -65, 56, Math.PI, 0],
    ['aveo', 30, 68.9, E, 1], ['ek', 86, 43, E, 1], ['klr', 100, 49, 2, 2], ['corolla', 59, 58, 0, 2],
    ['aveo', -20, -69, E, 0], ['corolla', 40, -75, -E, 0], ['bera', -100, -69, E, 1], ['aveo', -118.8, 40, 0, 3], ['ek', 20, -114.8, E, 2], ['corolla', -90, -125.2, -E, 2], ['klr', -40, -125.4, 2.6, 1], ['aveo', 30, -125.2, -E, 1],
  ];
  puestos.push(['reparto', -65.3, 64, Math.PI, 0], ['pickup', -100, -75, -E, 1], ['pickup', 100, -125.2, E, 0], ['buseta', -14, -125.2, -E, 0], ['pickup', 20, -69, E, 2], ['reparto', 40, -114.9, E, 2],
    ...ZULIA.patrullas.map(([m, x, z]) => [m, x, z, E, 0]));
  // Los de los videos: motos frente a ERRELUZ y la cauchera, carros bajo las cocheras y en las orillas
  puestos.push(['bera', -52, 145.2, 0.3, 3], ['bera', -50.6, 145.4, 0.5, 4], ['ek', -49.2, 145.1, 0.2, 1], ['lanos', 11.2, 143, 0, 2], ['bera', 25.2, 142.6, -0.7, 3],
    ['suv', -65, 118, Math.PI, 0], ['lanos', -65, 176, Math.PI, 0], ['suv', 58.6, 116, 0, 1], ['van', 58.6, 180, 0, 0], ['pickup', -20, 212.8, E, 0], ['lanos', 36, 206.8, -E, 1],
    ['bera', 27.4, 222.8, 2, 4], ['klr', -12, 222.4, 0.8, 0], ['buseta', -30, 159.4, E, 1], ['corolla', 40, 159.6, E, 0], ['aveo', 96, 142.4, E, 2]);
  const lista = puestos.map((p) => vehiculos.crear(...p));
  const propia = vehiculos.crear('bera', 6.5, 8.6, E, 0);
  propia.robado = true; // la moto del jugador: montarse no es delito
  return { lista, propia };
}
