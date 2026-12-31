import * as THREE from 'three';
import { NODOS, LUGARES, CALLEJONES, ENTRADAS_CANCHA, enCancha, callejonEn, puntoCallejon, alturaSuelo } from './map.js';
import { conducirHacia, vecinosNodo } from './trafico.js';
import { oficial } from './characters.js';
import { liberar } from './vehicles.js';
import { clamp, crearAzar, dampAngulo } from './utils.js';
import { ORDEN } from './arsenal.js';
import { balaContra, meDieron } from './tiros.js';

// Cuántas unidades salen según las estrellas (las motos, desde la segunda)
const UNIDADES = { patrulla: [0, 1, 1, 1, 1, 2], patrullon: [0, 0, 0, 1, 1, 1], motopoli: [0, 0, 1, 1, 2, 3] };
const VISTA = 46; // m a los que una patrulla te reconoce
export const ESCONDITE = 8; // s sin ser visto para empezar a bajar estrellas
const SIGUIENTE = 3; // s por cada estrella adicional
const RADIO_POLICIAL = [1, 1.2, 1.6, 2.1, 2.6, 3]; // según las estrellas: s que siguen sabiendo por dónde vas después de perderte de vista
const RECONOCER = 0.6; // s que deben mirarte para volver a encontrarte si estabas escondido

const BAJARSE = 12; // m a los que los oficiales se bajan a buscarte
const CORRER = 5.9; // m/s de un oficial a pie (tú corres a 7,2)
const TREGUA = 2.5; // s entre la voz de alto y el primer tiro
const ES_POLI = (v) => v.modelo in UNIDADES;
const CHALECO = 25; // daño que aguanta un oficial antes de caer
const MODELOS_LEY = Object.keys(UNIDADES); // el orden es lo que se manda por la red
const POR_PATRULLA = 17; // números de cada patrulla en el paquete compartido
export const nuevoId = () => 1 + Math.floor(Math.random() * 0xfffffe);

const LUZ = { r1: new THREE.Color(0xff2a1a), r0: new THREE.Color(0x4a0d0a), a1: new THREE.Color(0x3a70ff), a0: new THREE.Color(0x0c1840) };
/** Un cuadro de la coctelera de `v`. Devuelve qué luz está prendida. */
export function titilar(v, t, on) {
  const f = (t * 2.6) % 1, [r, a] = v.partes.coctelera, rojo = on && f < 0.5 && (f * 10) % 1 < 0.7, azul = on && f >= 0.5 && (f * 10) % 1 < 0.7;
  r.color.copy(rojo ? LUZ.r1 : LUZ.r0);
  a.color.copy(azul ? LUZ.a1 : LUZ.a0);
  return { rojo, azul };
}

/**
 * Con qué te apuntan y cuándo disparan, según las estrellas.
 *   1: pistola en mano y voz de alto, sin disparar
 *   2: solo disparan si tienes el hierro en la mano o acabas de disparar
 *   3: más seguido, y el copiloto dispara desde la patrulla
 *   4 y 5: fusil en ráfagas, y también disparan los motorizados
 * cada: s entre disparos o ráfagas. tino: probabilidad de pegarte de cerca y quieto. dano: por bala.
 */
const FUEGO = [
  null,
  { arma: 'pistola' },
  { arma: 'pistola', cada: 1.9, balas: 1, tino: 0.45, dano: 7, soloArmado: true },
  { arma: 'pistola', cada: 1.4, balas: 1, tino: 0.5, dano: 8, patrulla: true },
  { arma: 'fusil', cada: 1.7, balas: 3, tino: 0.42, dano: 7, patrulla: true, moto: true },
  { arma: 'fusil', cada: 1.25, balas: 4, tino: 0.48, dano: 8, patrulla: true, moto: true },
];
const ALCANCE = 42; // m
for (const F of FUEGO) if (F) F.alcance = ALCANCE;
const AGARRE = 3.2; // m a los que dejan de disparar y te agarran

const lista = Object.values(NODOS);
/** Distancia por la calle entre cada par de esquinas. */
const CAMINO = {};
for (const a of lista) CAMINO[a.id] = Object.fromEntries(lista.map((b) => [b.id, a === b ? 0 : a.vecinos.includes(b.id) ? Math.abs(a.x - b.x) + Math.abs(a.z - b.z) : Infinity]));
for (const k of lista) for (const a of lista) for (const b of lista) CAMINO[a.id][b.id] = Math.min(CAMINO[a.id][b.id], CAMINO[a.id][k.id] + CAMINO[k.id][b.id]);
/** Lo que falta de una esquina a un punto cualquiera del barrio. */
const falta = (n, p) => Math.min(...lista.map((m) => CAMINO[n.id][m.id] + 1.4 * Math.hypot(m.x - p.x, m.z - p.z)));

/** Siguiente esquina rumbo a `meta`, sin devolverse salvo que haga falta. */
export function mejorEsquina(n, meta, previo) {
  let mejor = null, pm = Infinity;
  for (const v of vecinosNodo(n)) {
    let p = CAMINO[n.id][v.id] + falta(v, meta) + Math.random() * 14;
    if (previo === v) p += 60;
    if (p < pm) { pm = p; mejor = v; }
  }
  return mejor;
}
/** La esquina más cercana a la que se llegue derecho, sin una casa de por medio. */
export function esquinaCerca(p, colisiones) {
  const costo = (n) => Math.hypot(n.x - p.x, n.z - p.z) + (colisiones.hayVista(p.x, p.z, n.x, n.z) ? 0 : 120);
  return lista.map((n) => [costo(n), n]).sort((a, b) => a[0] - b[0])[0][1];
}

/** Oficial a pie: sale de la patrulla, te persigue y vuelve a ella. */
class Oficial {
  constructor(pj) {
    this.pj = pj;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.rumbo = 0;
    this.caido = 0;
    this.gatillo = 1;
    this.rafaga = 0;
    this.firme = 0; // s que se queda plantado disparando
    this.aguante = CHALECO;
    this.pose = 0; // 0 camina, 1 apunta, 2 caído, 3 agarra: lo que ven los demás de la sala
    this.meta = { x: 0, z: 0, rumbo: 0 };
  }

  /** El mismo oficial visto en otro aparato: sigue lo que manda el que lleva el mando. */
  espejo(dt) {
    const p = this.pos, k = 1 - Math.exp(-10 * dt), x = p.x, z = p.z;
    p.x += (this.meta.x - p.x) * k;
    p.z += (this.meta.z - p.z) * k;
    p.y = alturaSuelo(p.x, p.z);
    this.rumbo = dampAngulo(this.rumbo, this.meta.rumbo, 10, dt);
    if (this.caido > 0) this.caido -= dt;
    this.pj.grupo.position.copy(p);
    this.pj.grupo.rotation.set(0, this.rumbo, 0);
    const rap = Math.min(CORRER, Math.hypot(p.x - x, p.z - z) / Math.max(dt, 0.001));
    if (this.caido > 0) this.pj.caido(dt); else if (this.pose === 1) this.pj.apuntar(dt, rap); else this.pj.caminar(dt, rap, this.pose === 3);
  }

  ponerEn(x, z, rumbo) {
    this.pos.set(x, alturaSuelo(x, z), z);
    this.vel.set(0, 0, 0);
    this.rumbo = rumbo;
    this.caido = 0;
  }

  /**
   * Corre hacia (x,z) y se detiene a `cerca` metros. Devuelve la distancia que falta.
   * modo: 'agarra' con los brazos por delante, 'apunta' con el arma arriba.
   */
  actualizar(dt, x, z, cerca, mundo, modo = '') {
    const p = this.pos;
    if (enCancha(p.x, p.z) !== enCancha(x, z)) { // la cancha está cercada: se entra y se sale por los huecos
      const e = ENTRADAS_CANCHA.toSorted((a, b) => Math.hypot(a.x - p.x, a.z - p.z) + Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - p.x, b.z - p.z) - Math.hypot(b.x - x, b.z - z))[0];
      if (Math.hypot(e.x - p.x, e.z - p.z) > 0.8) { ({ x, z } = e); cerca = 0; }
    }
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 0.01;
    this.firme -= dt;
    if (this.caido > 0) {
      this.caido -= dt;
      this.vel.multiplyScalar(Math.max(0, 1 - 3 * dt));
    } else {
      const v = d > cerca && this.firme <= 0 ? Math.min(CORRER, (d - cerca) * 5 + 0.6) : 0;
      this.vel.set((dx / d) * v, 0, (dz / d) * v);
      this.rumbo = dampAngulo(this.rumbo, Math.atan2(dx, dz), 10, dt);
    }
    p.addScaledVector(this.vel, dt);
    for (const v of mundo.vehiculos.lista) {
      const s = Math.sin(v.rumbo), k = Math.cos(v.rumbo);
      if (Math.abs(v.pos.x - p.x) + Math.abs(v.pos.z - p.z) > 6) continue;
      for (const o of v.circulos) {
        const a = p.x - v.pos.x - s * o, b = p.z - v.pos.z - k * o, r = Math.hypot(a, b) || 0.01, pen = v.esp.radio * 0.95 + 0.32 - r;
        if (pen <= 0) continue;
        // Lo rodea en vez de quedarse empujando de frente
        p.x += (a / r) * pen - (b / r) * pen * 0.8;
        p.z += (b / r) * pen + (a / r) * pen * 0.8;
      }
    }
    for (let i = 0; i < 2; i++) {
      const h = mundo.colisiones.circulo(p.x, p.z, 0.32);
      if (h) { p.x += h.nx * h.pen; p.z += h.nz * h.pen; }
    }
    p.y = alturaSuelo(p.x, p.z);
    this.pj.grupo.position.copy(p);
    this.pj.grupo.rotation.set(0, this.rumbo, 0);
    const rap = Math.hypot(this.vel.x, this.vel.z);
    this.pose = this.caido > 0 ? 2 : modo === 'apunta' ? 1 : modo === 'agarra' && d < 3 ? 3 : 0;
    if (this.caido > 0) this.pj.caido(dt);
    else if (modo === 'apunta') this.pj.apuntar(dt, rap);
    else this.pj.caminar(dt, rap, modo === 'agarra' && d < 3);
    return d;
  }
}

const RONDA = 20; // s sin problemas para que vuelva a pasar una patrulla de ronda
const OJOS = 24; // m a los que la patrulla de ronda se da cuenta de lo que haces
const OLVIDO = [0.07, 0.045]; // sospecha que se pierde por segundo: sin nadie mirando, y con la ley mirando

/**
 * La policía. Solo, persigue al jugador como siempre. En una sala hay una sola para todos: la mueve el aparato que lleva el mando
 * (ver multiplayer.js) y los demás la reflejan. Las estrellas son de la sala; a quién le caen es a los `implicados`:
 * el que hizo algo, y el que anda montado con él.
 */
export class Policia {
  constructor(escena, vehiculos) {
    this.multi = null; // lo pone main.js
    this.implicado = false; // la cosa es conmigo
    this.pendiente = 0; // calor que hice y todavía no le he contado al que lleva el mando
    this.propio = this.pendEnvio = this.solos = 0;
    this.escena = escena;
    this.r = crearAzar(1994);
    this.vehiculos = vehiculos;
    this.patrullas = [];
    this.calor = 0; // 0..5 con decimales; las estrellas son la parte entera
    this.sospecha = 0; // 0..1; al llenarse sale la primera estrella
    this.ojo = 0; // 0..1: qué tan encima te tiene la vista algún policía
    this.reloj2 = 0;
    this.rondas = 2; // patrullas que dan vueltas cuando todo está tranquilo
    this.peligro = 0; // s desde tu último tiro en los que te tratan como armado
    this.tregua = 0;
    this.sinVer = 0;
    this.visto = false;
    this.ultimo = new THREE.Vector3(); // última posición conocida del jugador
    this.arresto = 0;
    this.enZona = false;
    this.reloj = 0;
    this.espera = 0;
    this.panico = 0;
    this.alto = 0;
    // Dos luces fijas que se prestan a la patrulla más cercana (evita recompilar shaders)
    this.luces = [0xff2a1a, 0x2a5cff].map((c) => {
      const l = new THREE.PointLight(c, 0, 26, 1.4);
      escena.add(l);
      return l;
    });
  }

  get estrellas() { return Math.floor(this.calor + 1e-6); }
  /** ¿La lleva otro aparato de la sala? */
  get ajena() { return !!this.multi && !this.multi.soyMando; }
  /** ¿Me buscan a mí? Con la sala en alerta por otro, a ti no te tocan. */
  get conmigo() { return this.estrellas > 0 && (this.implicado || !this.multi?.dentro); }

  /** Ando con el que buscan: ahora también me buscan a mí. */
  implicar(mundo) { if (!this.implicado && !mundo.jugador.poli) { this.implicado = true; this.multi?.tocar(); } }

  /** Suma calor. Devuelve true si subió al menos una estrella. */
  delito(cantidad, motivo, mundo) {
    if (mundo.jugador.poli) { mundo.turno.falta(motivo, mundo); return false; } // de guardia no te persiguen: te quitan la placa
    const antes = this.estrellas;
    if (motivo) this.motivo = motivo; // lo que leerá en La Zulia
    this.calor = Math.min(5, this.calor + cantidad);
    this.ultimo.copy(mundo.jugador.pos);
    if (antes > 0 || this.estrellas > 0) this.sinVer = 0;
    const subio = this.estrellas > antes;
    if (this.estrellas > 0) this.implicar(mundo);
    if (this.ajena) { this.pendiente += cantidad; this.propio = 1.6; } // se le cuenta al que lleva el mando; mientras, aquí ya se nota
    if (subio && !antes) { this.sospecha = 0; this.espera = Math.max(this.espera, 2.5); } // la central tarda en mandar gente
    if (subio) mundo.ui.aviso(motivo, 'alerta');
    return subio;
  }

  /** ¿Hay un policía viéndote ahora mismo? Cuenta también las patrullas que andan de ronda. */
  mirando() { return this.ojo > 0; }

  /** Algo raro, pero no un delito claro: solo cuenta si un policía lo ve, y llena el medidor de sospecha. */
  sospechar(n, motivo, mundo) {
    if (this.ojo <= 0 || mundo.jugador.poli) return;
    if (this.estrellas > 0) { this.delito(n * 0.3, motivo, mundo); return; }
    this._llenar(n * (0.6 + 0.4 * this.ojo), motivo, mundo, 'La patrulla te tiene entre ojos');
  }

  /** Ningún policía lo vio, pero la gente habla. */
  rumor(n, motivo, mundo) {
    if (mundo.jugador.poli) return;
    if (this.estrellas > 0) this.delito(n * 0.25, motivo, mundo); else this._llenar(n, motivo, mundo, 'La gente está comentando');
  }

  /** Un delito claro: frente a la policía son estrellas; sin policía, depende de quién lo cuente. */
  crimen(estrellas, motivo, mundo, dicen = 0.6) {
    if (this.ojo > 0 || mundo.jugador.poli) this.delito(estrellas, motivo, mundo); else if (dicen) this.rumor(dicen, motivo, mundo);
  }

  _llenar(n, motivo, mundo, dicho) {
    const antes = this.sospecha;
    this.sospecha += n;
    if (this.sospecha >= 1) { this.delito(1 - (this.calor % 1), motivo, mundo); return; }
    if (antes < 0.45 && this.sospecha >= 0.45) mundo.ui.aviso(dicho);
  }

  /** ¿Alcanza a verte desde `o`? Agachado te tapan hasta los muros bajos. `rumbo`: mira solo hacia adelante. */
  _alcanza(o, J, colisiones, max, rumbo = null) {
    const bajo = J.agachado && !J.vehiculo, dx = J.pos.x - o.x, dz = J.pos.z - o.z, d = Math.hypot(dx, dz);
    if (d > max * (bajo ? 0.55 : 1)) return 0;
    if (rumbo !== null && d > 7 && (dx * Math.sin(rumbo) + dz * Math.cos(rumbo)) / d < 0.15) return 0;
    return colisiones.hayVista(o.x, o.z, J.pos.x, J.pos.z, bajo ? 0.75 : 1.3) ? Math.max(0.05, 1 - d / max) : 0;
  }

  _mirar({ jugador: J, trafico, colisiones }) {
    this.ojo = 0;
    if (J.adentro) return;
    for (const p of this.patrullas) if (p.ve && (p.j ?? J) === J) this.ojo = 1; else if (p.j && p.j !== J) this.ojo = Math.max(this.ojo, this._alcanza(p.v.pos, J, colisiones, OJOS));
    for (const t of trafico.lista) {
      if (!ES_POLI(t.v)) continue;
      const q = this._alcanza(t.v.pos, J, colisiones, OJOS, t.v.rumbo);
      this.ojo = Math.max(this.ojo, q);
      if (q && this.sospecha > 0.4) t.pausa = Math.max(t.pausa, 0.5); // se para a mirarte
    }
  }

  /** Un tiro a un oficial. Devuelve true si cayó. */
  herir(o, p, dano, d, mundo) {
    if (this.ajena) mundo.multi.golpear([0, p.id, p.oficiales.indexOf(o), Math.round(dano)]);
    if ((o.aguante -= dano) > 0) return false;
    this.tumbar(o, d);
    return true;
  }

  /** Bala contra la lata. Si es una patrulla que lleva otro aparato, se le avisa. */
  balear(v, dano, { multi }) {
    v.balear(dano);
    const p = this.ajena && v.conductor === 'policia' && this.patrullas.find((o) => o.v === v);
    if (p) multi.golpear([1, p.id, 0, Math.round(dano)]);
  }

  /** Alguien de la sala le dio a lo que llevo yo. */
  recibirDano(r, [tipo, id, cual, dano]) {
    const p = this.patrullas.find((o) => o.id === id), o = p?.oficiales[cual];
    if (!p || Math.hypot(p.v.pos.x - r.pos.x, p.v.pos.z - r.pos.z) > 140) return;
    if (tipo === 1) p.v.balear(clamp(dano, 0, 60));
    else if (!o || !p.aPie || o.caido > 0) return;
    else if (dano < 0) o.caido = 1.1; // se le soltó
    else if ((o.aguante -= clamp(dano, 0, 120)) <= 0) this.tumbar(o, { x: Math.sign(o.pos.x - r.pos.x) * 0.7, z: Math.sign(o.pos.z - r.pos.z) * 0.7 });
  }

  /** Un delito de otro de la sala. */
  recibirDelito(r, d, { ui }) {
    if (this.ajena || r.poli || !Array.isArray(d) || !Number.isFinite(d[0])) return;
    const antes = this.estrellas;
    this.calor = Math.min(5, this.calor + clamp(d[0], 0, 5));
    if (this.estrellas > 0) { this.sinVer = 0; this.solos = -2; this.ultimo.copy(r.pos); }
    if (this.estrellas > antes) { if (!antes) this.espera = Math.max(this.espera, 2.5); this._subio(ui, r.nombre); }
  }

  _subio(ui, quien) { ui.aviso(`${quien ? `${quien} armó un peo` : 'Alerta en el barrio'}: ${this.estrellas} ${this.estrellas > 1 ? 'estrellas' : 'estrella'} para la sala`, 'alerta'); }

  /** Una estrella menos: llegó a una zona segura. */
  enfriar() { this.calor = Math.max(0, this.estrellas - 1); if (this.ajena) { this.multi.mandar('enfria'); this.propio = 0; } }
  recibirEnfria(r) { if (!this.ajena && r.buscado && this.estrellas > 0 && performance.now() > (r.enfrio ?? 0)) { r.enfrio = performance.now() + 1200; this.calor = this.estrellas - 1; } }

  /** Un oficial recibe un tiro: el chaleco aguanta, pero queda en el piso un buen rato. */
  tumbar(o, d) {
    o.caido = 11;
    o.aguante = CHALECO;
    o.vel.set(d.x * 2, 0, d.z * 2);
  }

  /** Sin estrellas, una patrulla y una moto dan vueltas por el barrio; si armas un peo cerca, se suman a buscarte. */
  _ronda(dt, mundo) {
    const { trafico, jugador } = mundo;
    if (this.estrellas > 0) {
      this.calma = 0;
      if (this.ajena) return;
      for (const { v } of trafico.lista) {
        if (!ES_POLI(v)) continue;
        const van = this.patrullas.filter((p) => p.modelo === v.modelo && !p.retira).length;
        if (van >= UNIDADES[v.modelo][this.estrellas] || Math.hypot(v.pos.x - jugador.pos.x, v.pos.z - jugador.pos.z) > 70) continue;
        trafico.soltar(v);
        this._sumar(v, v.modelo, null, null);
      }
      return;
    }
    this.calma = (this.calma ?? RONDA) + dt;
    if (this.calma < RONDA || this.patrullas.length) return;
    this.calma = 0;
    const hay = trafico.lista.filter((t) => ES_POLI(t.v)).map((t) => t.v.modelo);
    for (const modelo of [(this.vuelta = !this.vuelta) ? 'patrulla' : 'patrullon', 'motopoli'].slice(0, this.rondas)) if (!hay.includes(modelo) && hay.length < this.rondas) trafico.agregar(modelo, jugador.pos, 70);
  }

  /** Conmigo ya no es. Si en la sala buscan a alguien más, la persecución sigue para él. */
  limpiar() {
    this.sospecha = this.ojo = this.arresto = this.alto = this.peligro = this.pendiente = this.propio = 0;
    if (this.implicado) { this.implicado = false; this.multi?.tocar(); }
    if (this.multi?.dentro && (this.ajena || this.multi.lista.some((r) => r.buscado))) return;
    for (const p of [...this.patrullas]) this._quitar(p);
    this.calor = this.sinVer = 0;
    this.visto = false;
  }

  /** A quiénes persigue: solo, al jugador; en la sala, a los implicados que andan en la calle. */
  _blancos({ jugador: J, multi, carcel }) {
    const B = this.b ??= [];
    B.length = 0;
    if (!multi.dentro) { B.push(J); return B; }
    if (this.implicado && !J.poli && !carcel.activa) B.push(J);
    for (const r of multi.lista) if (r.buscado && r.visto && !r.preso && !r.poli) B.push(r);
    return B;
  }

  _quitar(p) {
    for (const o of p.oficiales) {
      this.escena.remove(o.pj.grupo);
      if (p.v.jinete !== o.pj) liberar(o.pj.grupo); // el de la moto montado se libera con ella
    }
    this.vehiculos.quitar(p.v);
    this.patrullas = this.patrullas.filter((o) => o !== p);
  }

  _aparecer(mundo, modelo) {
    const { colisiones } = mundo, jugador = this.b[Math.floor(Math.random() * this.b.length)] ?? this.presa ?? mundo.jugador, op = [], vj = jugador.vehiculo ? jugador.vehiculo.vel : jugador.vel;
    for (const n of lista) {
      const d = Math.hypot(n.x - jugador.pos.x, n.z - jugador.pos.z);
      if (d < 48 || !this.vehiculos.libre(n.x, n.z, 9)) continue;
      // Prefiere salir cerca, pero de una esquina que el jugador no esté viendo
      op.push({ n, p: falta(n, jugador.pos) + (colisiones.hayVista(n.x, n.z, jugador.pos.x, jugador.pos.z) ? 70 : 0)
        - ((n.x - jugador.pos.x) * vj.x + (n.z - jugador.pos.z) * vj.z) / d * 2.2 // y mejor si te corta el paso
        + Math.random() * 25 });
    }
    if (!op.length) return;
    const { n } = op.sort((a, b) => a.p - b.p)[0];
    const nodo = mejorEsquina(n, this.ultimo, null);
    this._sumar(this.vehiculos.crear(modelo, n.x, n.z, Math.atan2(nodo.x - n.x, nodo.z - n.z), 0), modelo, nodo, n);
  }

  _sumar(v, modelo, nodo, previo) {
    v.conductor = 'policia';
    if (v.jinete) liberar(v.bajar().grupo);
    const oficiales = (v.esMoto ? [0] : [0, 1]).map(() => new Oficial(oficial(this.r, v.esMoto)));
    if (v.esMoto) v.sentar(oficiales[0].pj);
    const p = { id: nuevoId(), j: null, meta: null, v, modelo, oficiales, aPie: false, vuelven: 0, ruta: [], nodo, previo, gatillo: 1.5, rafaga: 0, ve: false, mirando: 0, d: 60, atasco: 0, reversa: 0, retira: false, fase: Math.random() };
    this.patrullas.push(p);
    return p;
  }

  actualizar(dt, t, mundo) {
    const { jugador, colisiones, ui } = mundo, J = jugador.pos;

    this._ronda(dt, mundo);
    this.peligro -= dt;
    if ((this.reloj2 -= dt) <= 0) { this.reloj2 = 0.15; this._mirar(mundo); }
    this.sospecha = Math.max(0, this.sospecha - OLVIDO[this.ojo > 0 ? 1 : 0] * (jugador.agachado ? 1.6 : 1) * dt);
    this.tregua = this.visto ? this.tregua - dt : this.sinVer > 3 || !this.estrellas ? TREGUA : this.tregua;

    // Zona restringida: el patio del puerto
    const zr = LUGARES.restringida, dentro = Math.abs(J.x - zr.x) < zr.mx && Math.abs(J.z - zr.z) < zr.mz;
    // El vigilante tarda unos segundos en avisar
    if (dentro && !this.enZona) ui.aviso('Zona restringida: sal antes de que avisen', 'alerta');
    if (dentro) { if (this.estrellas) { if (this.calor < 3) this.delito(0.06 * dt, 'Sigues en zona restringida', mundo); } else this._llenar(0.24 * dt, 'El vigilante del puerto te reportó', mundo, 'El vigilante te vio'); }
    this.enZona = dentro;
    this._atropellar(mundo);
    if (this.ajena) return this._reflejo(dt, t, mundo);
    const B = this._blancos(mundo);

    // ¿Quién te está viendo? (5 veces por segundo)
    this.reloj -= dt;
    const tic = this.reloj <= 0;
    if (tic) {
      this.reloj = 0.2;
      this.visto = false;
      let visto = null;
      for (const p of this.patrullas) {
        // Cada unidad va por el que tenga más cerca, y no cambia por poca cosa
        let mejor = null, dm = Infinity;
        for (const o of B) { const l = Math.hypot(o.pos.x - p.v.pos.x, o.pos.z - p.v.pos.z) * (o === p.j ? 0.7 : 1); if (l < dm) { dm = l; mejor = o; } }
        const jugador = p.j = mejor ?? mundo.jugador, J = jugador.pos;
        const ojos = [p.v.pos, ...(p.aPie ? p.oficiales.filter((o) => o.caido <= 0).map((o) => o.pos) : [])];
        const ve = (o) => !jugador.adentro && this._alcanza(o, jugador, colisiones, VISTA) > 0;
        p.d = Math.hypot(p.v.pos.x - J.x, p.v.pos.z - J.z);
        const d = Math.min(...ojos.map((o) => Math.hypot(o.x - J.x, o.z - J.z)));
        // Un vistazo al pasar frente al callejón no basta: hay que reconocerte
        const mira = !p.retira && !!mejor && ojos.some(ve);
        p.mirando = mira ? p.mirando + (d < 14 ? 0.6 : 0.2) : 0;
        p.ve = mira && (this.sinVer < 1.5 || p.mirando > RECONOCER);
        if (p.ve) { this.visto = true; visto = jugador; }
      }
      if (visto) this.presa = visto; else if (!B.includes(this.presa)) this.presa = B[0] ?? null;
      // En la sala ya no queda nadie a quien buscar: preso, desconectado o de vuelta en su casa
      this.solos = !B.length && this.estrellas > 0 ? this.solos + 0.2 : Math.min(0, this.solos + 0.2);
      if (this.solos > 1.6) { this.solos = 0; this.calor = 0; ui.aviso('Se calmó el barrio', 'bien'); }
      if (this.presa && (this.visto || this.sinVer < RADIO_POLICIAL[this.estrellas])) {
        const q = this.presa, vj = q.vehiculo ? q.vehiculo.vel : q.vel;
        this.ultimo.set(q.pos.x + vj.x * 1.4, 0, q.pos.z + vj.z * 1.4);
      }
    }

    const E = this.estrellas;
    if (E > 0) {
      this.sinVer = this.visto || dentro ? 0 : this.sinVer + dt;
      if (this.sinVer >= ESCONDITE) {
        this.calor = E - 1;
        this.sinVer = ESCONDITE - SIGUIENTE;
        ui.aviso(this.calor > 0 ? 'Se está enfriando el asunto' : 'Los perdiste. Tranquilo, papá', 'bien');
        if (this.calor === 0) this.sinVer = 0;
      }
    } else {
      this.sinVer = 0;
      if (this.implicado) { this.implicado = false; this.multi?.tocar(); }
      this.calor = Math.max(0, this.calor - 0.05 * dt);
    }

    // Cuántas patrullas y motos hay en la calle
    this.espera -= dt;
    if (tic) for (const [modelo, cuantas] of Object.entries(UNIDADES)) {
      const quiero = cuantas[this.estrellas], mias = this.patrullas.filter((p) => p.modelo === modelo), activas = mias.filter((p) => !p.retira);
      if (activas.length > quiero) activas.sort((a, b) => b.d - a.d)[0].retira = true;
      if (this.espera > 0) continue;
      // A la que se quedó muy atrás la releva otra más cerca mientras la persecución está caliente
      const atras = this.sinVer < 2.5 && activas.find((p) => !p.ve && !p.aPie && p.d > 95);
      if (atras) this._quitar(atras);
      if (!atras && activas.length >= quiero) continue;
      const vuelve = mias.find((p) => p.retira);
      if (vuelve) vuelve.retira = false; else this._aparecer(mundo, modelo);
      this.espera = 0.9;
    }

    for (const p of [...this.patrullas]) this._conducir(p, dt, mundo);
    this._sirenas(t, J);
    this.panico -= dt;
    return this._arrestar(dt, J, jugador);
  }

  /** Recién perdido: directo a donde te vieron. Después: peinan la zona alrededor. */
  _buscar() {
    if (this.sinVer < RADIO_POLICIAL[this.estrellas] + 1) return this.ultimo;
    return { x: this.ultimo.x + (Math.random() - 0.5) * 170, z: this.ultimo.z + (Math.random() - 0.5) * 170 };
  }

  // ───────── Oficiales a pie ─────────
  _bajarse(p, mundo) {
    const { v } = p, s = Math.sin(v.rumbo), k = Math.cos(v.rumbo), l = v.esp.radio + 0.45;
    if (v.esMoto) v.bajar();
    p.oficiales.forEach((o, i) => {
      const m = i ? -1 : 1;
      let x = v.pos.x + k * l * m, z = v.pos.z - s * l * m;
      if (mundo.colisiones.circulo(x, z, 0.32)) { x = v.pos.x - s * (v.esp.largo / 2 + 0.5); z = v.pos.z - k * (v.esp.largo / 2 + 0.5); }
      o.ponerEn(x, z, v.rumbo);
      o.pj.grupo.visible = true;
      this.escena.add(o.pj.grupo);
    });
    p.aPie = true;
    p.atasco = p.trancas = 0;
    p.vuelven = 0;
    p.ruta = [];
    mundo.audio.puerta();
  }

  _montarse(p) {
    for (const o of p.oficiales) this.escena.remove(o.pj.grupo);
    if (p.v.esMoto) p.v.sentar(p.oficiales[0].pj);
    p.aPie = false;
    p.nodo = null;
  }

  _aPie(p, dt, mundo) {
    const { v } = p, J = p.j ?? mundo.jugador, c = v.ctrl;
    this.alto -= dt;
    c.gas = c.giro = 0;
    c.mano = true;
    const cerca = Math.min(...p.oficiales.map((o) => o.pos.distanceTo(J.pos)));
    // Se devuelven si arrancaste, si les sacaste ventaja o si ya no te ven
    const seguir = !p.retira && this.estrellas > 0 && cerca < 36 && !(J.enVehiculo && J.rapidez > 3) && (p.ve || this.sinVer < 5);
    p.vuelven = seguir ? 0 : p.vuelven + dt;
    let listos = 0;
    p.oficiales.forEach((o, i) => {
      const F = FUEGO[this.estrellas], d = o.pos.distanceTo(J.pos);
      o.pj.armar(p.vuelven > 0.5 || !F ? null : F.arma);
      if (p.vuelven > 0.5) {
        if (o.actualizar(dt, v.pos.x, v.pos.z, 0.2, mundo) < v.esp.largo / 2 + 0.9 && o.caido <= 0) listos++;
      } else {
        // Se abren un poco para no correr uno encima del otro
        const m = p.oficiales.length > 1 ? (i ? -0.5 : 0.5) : 0, a = Math.atan2(J.pos.x - o.pos.x, J.pos.z - o.pos.z);
        const meta = J.enVehiculo ? J.vehiculo.esp.radio + 0.5 : 0.75, apunta = d > AGARRE && d < ALCANCE;
        o.actualizar(dt, J.pos.x + Math.cos(a) * m, J.pos.z - Math.sin(a) * m, meta, mundo, apunta ? 'apunta' : 'agarra');
        if (apunta && o.caido <= 0) {
          if (d < 20 && this.alto <= 0 && J === mundo.jugador) { this.alto = 14; mundo.ui.aviso('¡Alto! ¡Policía! ¡Manos arriba!', 'alerta'); mundo.audio.alto(o.pos); }
          const x = o.pos.x + Math.sin(o.rumbo) * 0.75, z = o.pos.z + Math.cos(o.rumbo) * 0.75;
          if (this._gatillo(o, dt, x, o.pos.y + 1.38, z, d, J, mundo)) o.firme = 0.45;
        }
      }
    });
    if (listos === p.oficiales.length || p.vuelven > 9) this._montarse(p);
  }

  /** Le pasé por encima a un oficial, lo lleve quien lo lleve. */
  _atropellar(mundo) {
    const J = mundo.jugador, jv = J.maneja ? J.vehiculo : null;
    if (!jv || jv.rapidez < 4) return;
    for (const p of this.patrullas) if (p.aPie) for (const o of p.oficiales) {
      if (o.caido > 0 || jv.distancia(o.pos.x, o.pos.z) > 0.4) continue;
      if (this.ajena) mundo.multi.golpear([0, p.id, p.oficiales.indexOf(o), 60]);
      o.caido = 3;
      o.vel.set(jv.vel.x * 0.8, 0, jv.vel.z * 0.8);
      mundo.audio.choque(o.pos, 5);
      this.delito(1, '¡Atropellaste a un oficial!', mundo);
    }
  }

  /**
   * Lleva la cuenta del gatillo de quien dispara (un oficial o una patrulla) desde (x,y,z).
   * Devuelve true si acaba de salir una bala.
   */
  _gatillo(q, dt, x, y, z, d, J, mundo) {
    const F = FUEGO[this.estrellas], armado = J === mundo.jugador ? mundo.armas.enMano || this.peligro > 0 : J.armado;
    q.gatillo -= dt;
    if (!F?.cada || q.gatillo > 0 || this.tregua > 0 || (F.soloArmado && !armado) || d > ALCANCE || !mundo.colisiones.hayVista(x, z, J.pos.x, J.pos.z)) return false;
    if (q.rafaga <= 0) q.rafaga = F.balas;
    q.rafaga--;
    q.gatillo = q.rafaga > 0 ? 0.11 : F.cada * (0.75 + Math.random() * 0.6);
    this._disparar(x, y, z, F, J, mundo);
    return true;
  }

  /** Una bala: traza, fogonazo, sonido y, si acierta, daño al que persigue o a lo que maneja. */
  _disparar(x, y, z, F, J, mundo) {
    const { audio, npcs, multi } = mundo, mio = J === mundo.jugador, arma = F.arma === 'fusil' ? 'fusil' : 'glock', R = balaContra(x, y, z, J, F, mundo);
    audio.disparo({ x, z }, arma);
    multi.tiro(ORDEN.indexOf(arma), x, y, z, R.bx, R.by, R.bz, R.pega && !mio ? F.dano : 0, mio ? null : J, 1);
    if (this.panico <= 0) { this.panico = 1.5; npcs.asustar(x, z, 26, 'tiros'); npcs.asustar(J.pos.x, J.pos.z, 16, 'tiros'); }
    if (!mio) return;
    if (R.pega) meDieron(F.dano, R.bx, R.by, R.bz, mundo); else if (Math.random() < 0.5) audio.silbido(J.pos);
  }

  /** Motos: si en esta cuadra hay un callejón que valga la pena, se meten por ahí. */
  _rutaCallejon(p, a, b, meta) {
    const x0 = Math.min(a.x, b.x) - 1, x1 = Math.max(a.x, b.x) + 1, z0 = Math.min(a.z, b.z) - 1, z1 = Math.max(a.z, b.z) + 1;
    for (const c of CALLEJONES) {
      for (const s of [-1, 1]) {
        const boca = puntoCallejon(c, s * c.medio);
        if (boca.x < x0 || boca.x > x1 || boca.z < z0 || boca.z > z1) continue;
        if (callejonEn(meta.x, meta.z) === c || Math.random() < 0.3) return [boca, ...[c.medio - 8, 8 - c.medio, -c.medio].map((l) => puntoCallejon(c, s * l))];
      }
    }
    return [];
  }

  _conducir(p, dt, mundo) {
    const { v } = p, J = p.j ?? mundo.jugador, c = v.ctrl, dx = J.pos.x - v.pos.x, dz = J.pos.z - v.pos.z, d = Math.hypot(dx, dz);
    if (p.retira && (d > 75 || (d > 30 && !mundo.colisiones.hayVista(v.pos.x, v.pos.z, J.pos.x, J.pos.z)))) return this._quitar(p);
    if (p.aPie) return this._aPie(p, dt, mundo);
    const tope = p.retira ? 9 : v.esMoto ? 19 + this.estrellas * 2.6 : 15.5 + this.estrellas * 2.5;
    let giro;
    c.mano = false;
    if (p.ve && !p.retira) {
      // Persecución directa, anticipando hacia dónde vas
      const a = Math.min(0.7, d / 40), vj = J.vehiculo ? J.vehiculo.vel : J.vel;
      const lento = J.rapidez < 7.5, alcance = J.enVehiculo ? (J.rapidez < 2 ? 11 : 0) : BAJARSE;
      let x = J.pos.x + vj.x * a, z = J.pos.z + vj.z * a, falta = d - 3.6;
      // El carro no entra al callejón: tapa la boca más cercana. La moto sí se mete.
      const cal = !v.esMoto && callejonEn(J.pos.x, J.pos.z);
      if (cal) {
        const [q, w] = [2 - cal.medio, cal.medio - 2].map((l) => puntoCallejon(cal, l)), dq = Math.hypot(q.x - v.pos.x, q.z - v.pos.z), dw = Math.hypot(w.x - v.pos.x, w.z - v.pos.z);
        ({ x, z } = dq < dw ? q : w);
        falta = Math.min(dq, dw) - 1.5;
      }
      giro = conducirHacia(v, x, z, lento || cal ? Math.min(tope, Math.max(0, falta * 1.1)) : tope);
      const parar = d < alcance || (cal && falta < 2);
      if (parar || (lento && d < 5)) { c.gas = v.rapidez > 1 ? -Math.sign(v.adelante()) : 0; c.mano = true; }
      // Si un muro no la deja acercarse, siguen a pie desde ahí
      const tapada = d < 34 && (p.atasco > 0.5 || p.trancas > 0);
      if ((parar || tapada) && v.rapidez < 2.2 && (!J.enVehiculo || J.rapidez < 2) && d < (tapada ? 34 : 24)) this._bajarse(p, mundo);
      p.nodo = null;
      p.ruta = [];
    } else if (!p.retira && this.sinVer < 9 && Math.hypot(this.ultimo.x - v.pos.x, this.ultimo.z - v.pos.z) > 7
      && Math.hypot(this.ultimo.x - v.pos.x, this.ultimo.z - v.pos.z) < 60 && mundo.colisiones.hayVista(v.pos.x, v.pos.z, this.ultimo.x, this.ultimo.z)) {
      // No te ve, pero alcanza a ver dónde estabas: va a asomarse
      giro = conducirHacia(v, this.ultimo.x, this.ultimo.z, Math.min(tope, 13));
      p.nodo = null;
      p.ruta = [];
    } else if (p.ruta.length) {
      // Atravesando un callejón
      const m = p.ruta[0], dm = Math.hypot(m.x - v.pos.x, m.z - v.pos.z);
      giro = conducirHacia(v, m.x, m.z, p.ruta.length > 2 ? Math.min(tope, Math.max(5, dm * 0.8)) : 13);
      if (dm < 2.6) p.ruta.shift();
      if (!p.ruta.length) p.nodo = null;
    } else {
      // Patrullaje de esquina en esquina hacia la última posición conocida
      if (!p.nodo) { p.nodo = esquinaCerca(v.pos, mundo.colisiones); p.previo = null; }
      let { x: nx, z: nz } = p.nodo, dn = Math.hypot(nx - v.pos.x, nz - v.pos.z);
      if (dn < 8) {
        const meta = p.retira ? { x: -J.pos.x * 2, z: -J.pos.z * 2 } : this._buscar();
        const s = mejorEsquina(p.nodo, meta, p.previo);
        if (v.esMoto && !p.retira) p.ruta = this._rutaCallejon(p, p.nodo, s, meta);
        p.previo = p.nodo;
        p.nodo = s;
        ({ x: nx, z: nz } = s);
        dn = Math.hypot(nx - v.pos.x, nz - v.pos.z);
      }
      giro = conducirHacia(v, nx, nz, dn < 16 ? 10 : tope);
    }
    const F = FUEGO[this.estrellas];
    if (v.esMoto) p.oficiales[0].pj.armar(null);
    if (p.ve && !p.retira && (v.esMoto ? F?.moto : F?.patrulla)) { // el copiloto por la ventana; el motorizado, con una mano
      const s = Math.sin(v.rumbo), k = Math.cos(v.rumbo), l = v.esMoto ? 0.3 : -(v.esp.radio + 0.1);
      this._gatillo(p, dt, v.pos.x + k * l + s * 0.6, v.pos.y + 1.25, v.pos.z - s * l + k * 0.6, d, J, mundo);
    }
    if (Math.abs(giro) > 1.3 && v.rapidez > 8) c.mano = true; // vuelta con freno de mano

    // Trancada contra algo: retrocede girando al revés
    p.reversa -= dt;
    const quiereAndar = c.gas > 0;
    if (quiereAndar && v.rapidez < 1) p.atasco += dt; else p.atasco = Math.max(0, p.atasco - dt);
    if (p.atasco > 0.9) { p.reversa = 1.1; p.atasco = 0; p.trancas = (p.trancas ?? 0) + 1; if (p.trancas > 2) p.ruta = []; }
    if (v.rapidez > 7) p.trancas = 0;
    if (p.reversa > 0) { c.mano = false; c.gas = -1; c.giro = -Math.sign(giro || 1); }
    if (p.trancas > 5 && d > 40) this._quitar(p);
    return undefined;
  }

  // ───────── Compartida con la sala ─────────
  /** Escribe la alerta y las patrullas en `e` desde `i`. Devuelve por dónde va. */
  empacar(e, i, multi) {
    e[i++] = this.calor; e[i++] = this.sinVer; e[i++] = this.visto ? 1 : 0; e[i++] = this.ultimo.x; e[i++] = this.ultimo.z; e[i++] = this.patrullas.length;
    for (const p of this.patrullas) {
      const { v } = p;
      e[i++] = p.id; e[i++] = MODELOS_LEY.indexOf(p.modelo); e[i++] = v.pos.x; e[i++] = v.pos.z; e[i++] = v.rumbo; e[i++] = v.vel.x; e[i++] = v.vel.z;
      e[i++] = (p.aPie ? 1 : 0) | (p.retira ? 2 : 0) | (p.ve ? 4 : 0);
      e[i++] = p.j?.num ?? multi.num; // a quién persigue: sin número propio, soy yo
      for (let k = 0; k < 2; k++) { const o = p.oficiales[k]; e[i++] = o?.pos.x ?? 0; e[i++] = o?.pos.z ?? 0; e[i++] = o?.rumbo ?? 0; e[i++] = o ? (o.caido > 0 ? 2 : o.pose) + (o.pj.arma ? (o.pj.arma === 'fusil' ? 8 : 4) : 0) : 0; }
    }
    return i;
  }

  /** Me tocó el mando: las patrullas siguen desde donde las venía viendo. */
  heredar() { for (const p of this.patrullas) if (p.meta) { p.meta = p.nodo = null; p.v.soltarControles?.(); } }

  /** Lee lo que mandó el que lleva el mando, ya revisado que son números. Devuelve por dónde sigue, o -1 si no cuadra. */
  leer(e, i, { ui, jugador, multi }) {
    const calor = clamp(e[i++], 0, 5), sinVer = clamp(e[i++], 0, 99), visto = e[i++] === 1, ux = clamp(e[i++], -300, 300), uz = clamp(e[i++], -300, 300), n = e[i++] | 0, antes = this.estrellas;
    if (n < 0 || n > 10 || i + n * POR_PATRULLA > e.length) return -1;
    if (this.propio <= 0 || calor > this.calor) this.calor = calor; // lo que acabo de hacer tarda un pelo en ir y volver
    this.sinVer = sinVer;
    this.visto = visto;
    this.ultimo.set(ux, 0, uz);
    if (this.estrellas > antes && !this.implicado) this._subio(ui, null);
    if (!this.estrellas && antes) { if (this.implicado) { this.implicado = false; multi.tocar(); } ui.aviso('Se calmó el barrio', 'bien'); }
    const van = this.van ??= new Set();
    van.clear();
    for (let q = 0; q < n; q++) {
      const id = e[i++], modelo = MODELOS_LEY[e[i++] | 0], x = clamp(e[i++], -300, 300), z = clamp(e[i++], -300, 300), rumbo = e[i++] % (Math.PI * 2), vx = clamp(e[i++], -60, 60), vz = clamp(e[i++], -60, 60), f = e[i++] | 0, num = e[i++];
      let p = this.patrullas.find((o) => o.id === id);
      if (!p && modelo) { p = this._sumar(this.vehiculos.crear(modelo, x, z, rumbo, 0), modelo, null, null); p.id = id; }
      const m = p ? p.meta ??= {} : null;
      if (p) {
        van.add(id);
        Object.assign(m, { x, z, rumbo, vx, vz, t: 0 });
        p.retira = !!(f & 2);
        p.ve = !!(f & 4);
        p.j = num === multi.num ? jugador : multi.por(num);
        p.d = Math.hypot(x - jugador.pos.x, z - jugador.pos.z);
      }
      const baja = p && !!(f & 1) && !p.aPie;
      if (p && !(f & 1) && p.aPie) this._montarse(p);
      for (let k = 0; k < 2; k++) {
        const ox = clamp(e[i++], -300, 300), oz = clamp(e[i++], -300, 300), or = e[i++] % (Math.PI * 2), est = e[i++] | 0, o = p?.oficiales[k];
        if (!o) continue;
        o.meta.x = ox; o.meta.z = oz; o.meta.rumbo = or;
        o.pose = est & 3;
        if (o.pose === 2) o.caido = Math.max(o.caido, 0.4); else if (o.caido > 0 && o.caido < 9) o.caido = Math.min(o.caido, 0.5);
        if (f & 1) o.pj.armar(est & 8 ? 'fusil' : est & 4 ? 'pistola' : null);
        if (baja) { o.ponerEn(ox, oz, or); o.pj.grupo.visible = true; if (!k && p.v.esMoto) p.v.bajar(); this.escena.add(o.pj.grupo); }
      }
      if (baja) p.aPie = true;
    }
    for (const p of [...this.patrullas]) if (!van.has(p.id)) this._quitar(p);
    return i;
  }

  /** Cada cuadro, cuando la lleva otro: suaviza lo que llega y resuelve lo que solo me toca a mí. */
  _reflejo(dt, t, mundo) {
    const { jugador, ui, audio, multi } = mundo;
    this.propio -= dt;
    this.alto -= dt;
    if (this.pendiente > 0 && (this.pendEnvio -= dt) <= 0) { this.pendEnvio = 0.4; multi.mandar('delito', [Math.round(this.pendiente * 1000) / 1000]); this.pendiente = 0; }
    const k = 1 - Math.exp(-9 * dt);
    for (const p of this.patrullas) {
      const m = p.meta, { v } = p;
      if (!m) continue; // era mía y el que lleva el mando no la conoce: se va con el próximo paquete
      if ((m.t += dt) < 0.5) { m.x += m.vx * dt; m.z += m.vz * dt; }
      if (Math.abs(m.x - v.pos.x) + Math.abs(m.z - v.pos.z) > 14) { v.pos.x = m.x; v.pos.z = m.z; }
      v.pos.x += (m.x - v.pos.x) * k;
      v.pos.z += (m.z - v.pos.z) * k;
      v.rumbo = dampAngulo(v.rumbo, m.rumbo, 9, dt);
      v.vel.x = m.vx; v.vel.z = m.vz;
      v.ctrl.gas = v.rapidez > 1.5 ? 0.6 : 0;
      v.ctrl.giro = 0;
      v.ctrl.mano = v.rapidez < 0.4;
      if (p.aPie) for (const o of p.oficiales) {
        o.espejo(dt);
        if (o.pose === 1 && p.j === jugador && this.alto <= 0 && o.pos.distanceTo(jugador.pos) < 20) { this.alto = 14; ui.aviso('¡Alto! ¡Policía! ¡Manos arriba!', 'alerta'); audio.alto(o.pos); }
      }
    }
    this._sirenas(t, jugador.pos);
    return this._arrestar(dt, jugador.pos, jugador);
  }

  _sirenas(t, J) {
    let cerca = null;
    for (const p of this.patrullas) {
      const on = !p.retira, { rojo, azul } = titilar(p.v, t + p.fase, on);
      const d = p.v.pos.distanceTo(J);
      if (on && (!cerca || d < cerca.d)) cerca = { v: p.v, d, rojo, azul };
    }
    this.luces.forEach((l, i) => {
      l.intensity = cerca && (i ? cerca.azul : cerca.rojo) ? 90 : 0;
      if (cerca) l.position.set(cerca.v.pos.x, 2.4, cerca.v.pos.z);
    });
  }

  /** El arresto siempre lo hace un oficial que te agarra: a pie, o parado en tu vehículo. */
  _arrestar(dt, J, jugador) {
    let ritmo = 0;
    if (this.conmigo && !jugador.adentro) {
      for (const p of this.patrullas) {
        if (p.retira) continue;
        if (jugador.enVehiculo) {
          if (p.aPie && jugador.rapidez < 2 && p.oficiales.some((o) => o.caido <= 0 && jugador.vehiculo.distancia(o.pos.x, o.pos.z) < 1)) ritmo = Math.max(ritmo, 1);
        } else if (p.aPie && p.oficiales.some((o) => o.caido <= 0 && o.pos.distanceTo(J) < 1.2)) ritmo = Math.max(ritmo, 1.15);
      }
    }
    jugador.agarrado = ritmo > 0 && !jugador.enVehiculo; // te frena mientras te tiene
    this.arresto = Math.max(0, this.arresto + dt * (ritmo || -1.5));
    if (jugador.forcejeo) { // cada sacudida gasta aire; si te sueltas, quedan tambaleando un momento
      jugador.forcejeo = false;
      this.arresto -= 0.42;
      if (this.arresto <= 0) {
        this.arresto = 0;
        for (const p of this.patrullas) for (const o of p.oficiales) if (p.aPie && o.pos.distanceTo(J) < 1.8) { o.caido = Math.max(o.caido, 1.1); if (this.ajena) this.multi.golpear([0, p.id, p.oficiales.indexOf(o), -1]); }
      }
    }
    return this.arresto > 2.6;
  }
}
