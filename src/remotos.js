import * as THREE from 'three';
import { persona } from './characters.js';
import { COLORES_CARTEL } from './cartel.js';
import { bolsoEspalda } from './robrun.js';
import { titilar } from './police.js';
import { CATALOGO, Vehiculo, liberar } from './vehicles.js';
import { clamp, damp, dampAngulo, texturaCanvas } from './utils.js';
import { detras } from './vista.js';
import { ARSENAL, ORDEN } from './arsenal.js';

const MODELOS = Object.keys(CATALOGO).sort(), GESTOS = [null, 'saludar', 'celebrar', 'beber'];
const COLORES = ['#ffc52e', '#6fe0b4', '#7cc4ff', '#ff9d86', '#d7a2ff', '#b7e36b'];
const N = 18, F = { agachado: 1, apuntando: 2, adentro: 4, hablando: 8, banda: 16, armado: 32, convoy: 64 };
const paquete = new Float32Array(N), SIN_TIRO = 9; // no está apuntando desde un vehículo

const suma = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };
/** El id de alguien como número: cabe en un paquete de posición. */
export const numero = (id) => suma(id) & 0xffffff || 1;
/** Los del mismo combo llevan el mismo color. */
export const colorCombo = (c) => COLORES[suma(c.toLowerCase()) % COLORES.length];
export const mismoCombo = (a, b) => !!a && a.toLowerCase() === b.toLowerCase();

/** El canal de Banda: la guardia, el cártel, los que andan juntos en un modo de juego o el combo. */
export const canalDe = ({ poli, cartel, combo, enModo }) => (poli ? 'guardia' : cartel ? `cartel ${cartel.id}` : enModo ? 'el barrio' : combo ?? '');

let matMicro = null;
/** El micrófono que sale sobre la cabeza del que está hablando. */
export function micro() {
  matMicro ??= new THREE.SpriteMaterial({
    map: texturaCanvas(64, 64, (g) => {
      g.fillStyle = '#1c6f5b'; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill();
      g.strokeStyle = g.fillStyle = '#fff3da'; g.lineWidth = 5; g.lineCap = 'round';
      g.beginPath(); g.roundRect(25, 12, 14, 25, 7); g.fill();
      g.beginPath(); g.arc(32, 30, 14, 0.15, Math.PI - 0.15); g.moveTo(32, 44); g.lineTo(32, 52); g.stroke();
    }), transparent: true, depthWrite: false, fog: false,
  });
  const s = new THREE.Sprite(matMicro);
  s.scale.setScalar(0.34);
  s.visible = false;
  return s;
}

/** Otro jugador de la sala: su muñeco, su vehículo y su nombre. No choca con nada: es solo lo que se ve. */
export class Remoto {
  static BYTES = N * 4;

  /** Lo que se manda de uno mismo, siempre en el mismo arreglo. */
  static empacar(J, ciclo, voz) {
    const v = J.vehiculo, vel = v ? v.vel : J.vel, p = paquete;
    p[0] = J.pos.x; p[1] = J.pos.y; p[2] = J.pos.z; p[3] = J.rumbo; p[4] = vel.x; p[5] = vel.z;
    p[6] = (J.agachado ? F.agachado : 0) | (J.apuntando ? F.apuntando : 0) | (J.adentro ? F.adentro : 0) | (voz.hablando ? F.hablando : 0) | (voz.modo === 'banda' ? F.banda : 0) | (J.pj.arma ? F.armado : 0) | (J.maneja && v.convoy ? F.convoy : 0);
    p[7] = J.maneja ? MODELOS.indexOf(v.modelo) * 16 + v.variante : -1; // el pasajero no lleva vehículo propio: dice en cuál va
    p[8] = v ? v.giro : 0; p[9] = v ? v.inclina : 0; p[10] = v ? v.caballito : 0;
    p[11] = Math.max(0, GESTOS.indexOf(J.accion?.tipo ?? null));
    p[12] = ciclo.hora;
    p[13] = v ? J.asiento : 0; p[14] = v && J.asiento ? J.con?.num ?? 0 : 0;
    p[15] = J.pj.arma ? J.llevaArma : -1; p[16] = v && J.pj.tiro != null ? J.pj.tiro : SIN_TIRO; p[17] = v ? v.vida : 100;
    return p;
  }

  constructor(escena, id) {
    this.escena = escena;
    this.id = id;
    this.num = numero(id);
    this.asiento = this.con = 0; // de pasajero: en qué puesto y con quién
    this.enV = null; // el vehículo de otro en el que va sentado (lo resuelve pasajeros.js)
    this.tiro = null;
    this.arma = null;
    this.vidaV = 100;
    this.vel = new THREE.Vector3();
    this.pos = new THREE.Vector3(0, -50, 0);
    this.meta = new THREE.Vector3();
    this.vx = this.vz = this.rumbo = this.metaRumbo = this.f = 0;
    this.carro = -1;
    this.giro = this.inclina = this.caballito = this.gesto = this.tGesto = 0;
    this.hora = -1;
    this.ultimo = 0; // cuándo llegó lo último
    this.nacio = null;
    this.limite = Infinity;
    this.intentos = 0;
    this.visto = false; // ya mandó dónde está
    this.ausente = this.callado = false;
    Object.assign(this, { genero: 'h', poli: false, cartel: null, golpe: null, sirena: false, preso: false, estrellas: 0, buscado: false, activo: false, enModo: false, fichada: 0, ultimoGolpe: -1 }); // su ficha, ver multiplayer.js
    this.semilla = suma(id);
    this.pj = persona(this.genero, false, this.semilla);
    this.bolso = bolsoEspalda();
    this.pj.torso.add(this.bolso);
    this.pj.grupo.visible = false;
    escena.add(this.pj.grupo);
    this.micro = micro();
    this.nombreS = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false }));
    this.nombreS.scale.set(1.7, 0.34, 1);
    this.nombreS.visible = false;
    escena.add(this.micro, this.nombreS);
    this.marca = { x: 0, z: 0, color: '#fff', r: 9 }; // en el minimapa
  }

  get directo() { return this.dc?.readyState === 'open'; }
  get hablando() { return !!(this.f & F.hablando); }
  get adentro() { return !!(this.f & F.adentro); }
  get agachado() { return !!(this.f & F.agachado); }
  /** ¿Maneja el camión del convoy? */
  get convoy() { return !!(this.f & F.convoy); }
  get armado() { return !!(this.f & F.armado); }
  get sentado() { return this.asiento > 0; }
  // Lo que la policía y los rivales necesitan saber de cualquiera al que persigan: los mismos nombres que en player.js
  get vehiculo() { return this.asiento ? this.enV : this.v ?? null; }
  get enVehiculo() { return !!this.vehiculo; }
  get rapidez() { return Math.hypot(this.vx, this.vz); }
  get modo() { return this.f & F.banda ? 'banda' : 'cerca'; }

  /** Con quién comparte el canal de voz de Banda: la guardia, su cártel o su combo. */
  get grupo() { return canalDe(this); }

  presentar(nombre, combo, desde) {
    this.desde = desde;
    this.nombre = nombre;
    this.combo = combo;
    this._rotular();
  }

  /** Llegó su ficha, ya revisada. */
  fichar(f, ahora) {
    if (f.genero !== this.genero || f.poli !== this.poli) {
      const antes = this.pj, pj = this.pj = persona(f.genero, f.poli, this.semilla);
      pj.torso.add(this.bolso);
      pj.grupo.visible = false;
      if (this.enV) { this.enV.quitarAtras(antes); this.enV.sentarAtras(this.asiento, pj); } else if (this.v) { this.v.bajar(); this.v.sentar(pj); } else { this.escena.remove(antes.grupo); this.escena.add(pj.grupo); }
      liberar(antes.grupo);
    }
    if (this.sirena && !f.sirena && this.v?.partes.coctelera) titilar(this.v, 0, false);
    Object.assign(this, f, { fichada: ahora });
    if (f.golpe?.[1] === 2) this.ultimoGolpe = f.golpe[0];
    this.bolso.visible = f.golpe?.[1] === 2;
    this._rotular();
  }

  _rotular() {
    const { cartel: c, poli } = this, nombre = poli ? `${this.nombre} · POLI` : c ? `[${c.t}] ${this.nombre}` : this.nombre, color = poli ? '#7fb2ff' : c ? COLORES_CARTEL[c.k] : colorCombo(this.combo ?? '');
    if (this.rotulo === nombre + color) return;
    this.rotulo = nombre + color;
    this.marca.color = this.tono = color;
    const m = this.nombreS.material;
    m.map?.dispose();
    m.map = texturaCanvas(320, 64, (g) => {
      g.font = '700 38px Bahnschrift, "DIN Alternate", "Arial Narrow", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = 9; g.strokeStyle = '#1b1512'; g.strokeText(nombre, 160, 33, 304);
      g.fillStyle = this.marca.color; g.fillText(nombre, 160, 33, 304);
    });
    m.needsUpdate = true;
  }

  /** Llega lo que mandó el otro: viene de fuera, así que todo se revisa. */
  recibir(d, ahora) {
    if (d?.length !== N) return;
    for (let i = 0; i < N; i++) if (!Number.isFinite(d[i]) || (i !== 14 && Math.abs(d[i]) > 5000)) return; // el 14 es el número de otro jugador, y es grande
    const primera = !this.visto;
    this.meta.set(clamp(d[0], -400, 400), clamp(d[1], -5, 40), clamp(d[2], -400, 400));
    this.metaRumbo = d[3] % (Math.PI * 2);
    this.vx = clamp(d[4], -60, 60);
    this.vz = clamp(d[5], -60, 60);
    this.f = d[6] | 0;
    this.giro = clamp(d[8], -1, 1); this.inclina = clamp(d[9], -1, 1); this.caballito = clamp(d[10], 0, 1.2);
    const g = GESTOS[d[11] | 0] ? d[11] | 0 : 0;
    if (g !== this.gesto) { this.gesto = g; this.tGesto = 0; }
    this.hora = clamp(d[12], 0, 24) % 24;
    this.asiento = clamp(d[13] | 0, 0, 8); this.con = d[14] | 0;
    if (!this.asiento && this.enV) { this.enV.quitarAtras(this.pj); this.enV = null; this.escena.add(this.pj.grupo); } // se bajó
    this.arma = ORDEN[d[15] | 0] ?? null;
    this.tiro = Math.abs(d[16]) <= 4 ? d[16] : null;
    this.vidaV = clamp(d[17], 0, 100);
    this.vel.set(this.vx, 0, this.vz);
    this.ultimo = ahora;
    this.quieto = 0;
    this.visto = true;
    const c = d[7] | 0;
    if (c !== this.carro) this._montar(c);
    if (primera || this.pos.distanceToSquared(this.meta) > 225) { this.pos.copy(this.meta); this.rumbo = this.metaRumbo; }
  }

  _montar(c) {
    this.carro = c;
    this._desmontar();
    const modelo = MODELOS[c >> 4];
    if (c < 0 || !modelo) return;
    const v = this.v = new Vehiculo(modelo, this.pos.x, this.pos.z, this.rumbo, c & 15);
    v.conductor = 'npc'; // para que se oiga su motor como el de cualquier otro
    v.grupo.visible = false;
    this.escena.add(v.grupo);
    this.pj.grupo.removeFromParent();
    v.sentar(this.pj);
  }

  _desmontar() {
    if (!this.v) return;
    this.v.bajar();
    for (const pj of this.v.atras) if (pj) this.v.quitarAtras(pj); // los que llevaba siguen existiendo
    this.escena.remove(this.v.grupo);
    liberar(this.v.grupo);
    this.v = null;
    this.pj.grupo.rotation.set(0, this.rumbo, 0);
    this.escena.add(this.pj.grupo);
  }

  quitar() {
    this.enV?.quitarAtras(this.pj);
    this._desmontar();
    this.escena.remove(this.pj.grupo, this.micro, this.nombreS);
    this.bolso.removeFromParent();
    liberar(this.pj.grupo);
    this.nombreS.material.map?.dispose();
    this.nombreS.material.dispose();
  }

  /** De pasajero: el que lo mueve es el que maneja. */
  _deAtras(foco, ver) {
    const { enV, pj } = this, p = this.pos;
    if (enV) { p.copy(enV.pos); this.meta.copy(p); }
    this.marca.x = p.x; this.marca.z = p.z;
    pj.armar(this.arma && this.armado ? ARSENAL[this.arma].malla : null);
    pj.tiro = this.tiro;
    if (!enV) pj.grupo.visible = false;
    const lejos = Math.abs(p.x - foco.x) + Math.abs(p.z - foco.z), si = !!enV && lejos < 60 && !detras(p.x, p.z, 8), alto = p.y + (enV ? (enV.esMoto ? 2.05 : (enV.esp.alto ?? 1.5) + 0.45) : 2) + this.asiento * 0.32;
    this.nombreS.visible = si;
    this.nombreS.position.set(p.x, alto, p.z);
    this.micro.visible = si && this.hablando && !this.callado;
    this.micro.position.set(p.x + 0.7, alto, p.z);
  }

  actualizar(dt, foco, ver) {
    if (!this.visto) return;
    if (this.asiento) { this.quieto += dt; this._deAtras(foco, ver); return; }
    // Entre un mensaje y otro sigue derecho; si dejan de llegar, se queda parado
    this.quieto += dt;
    if (this.quieto < 0.4) { this.meta.x += this.vx * dt; this.meta.z += this.vz * dt; } else if (this.quieto > 1.6) this.vx = this.vz = 0;
    const p = this.pos, k = 1 - Math.exp(-11 * dt);
    p.lerp(this.meta, k);
    this.rumbo = dampAngulo(this.rumbo, this.metaRumbo, 11, dt);
    this.marca.x = p.x; this.marca.z = p.z;
    const lejos = Math.abs(p.x - foco.x) + Math.abs(p.z - foco.z), si = this.meLleva || (!this.adentro && lejos < ver && !detras(p.x, p.z, 8)), v = this.v, vel = Math.hypot(this.vx, this.vz);
    if (v) {
      v.pos.copy(p);
      v.rumbo = this.rumbo;
      v.vel.set(this.vx, 0, this.vz);
      v.ctrl.gas = vel > 1.5 ? 1 : 0;
      v._motor(dt, v.adelante());
      v.grupo.visible = si;
      if (si) {
        v.giro = damp(v.giro, this.giro, 10, dt);
        v.inclina = damp(v.inclina, this.inclina, 10, dt);
        v.caballito = damp(v.caballito, this.caballito, 10, dt);
        for (const [m, r] of v.partes.ruedas) m.rotation.x += (v.adelante() / r) * dt;
        for (const g of v.partes.giros) g.rotation.y = v.giro * 0.4;
        v.colocar();
        if (v.nAtras) v._posarAtras(dt);
        if (this.sirena && v.partes.coctelera) titilar(v, this.tSirena = (this.tSirena ?? 0) + dt, true);
        this.pj.tiro = this.tiro;
        this.pj.armar(this.arma && this.armado ? ARSENAL[this.arma].malla : null);
        if (v.esMoto) this.pj.montar(dt, 0.18, v.modelo === 'bici' ? (this.pedal = (this.pedal ?? 0) + vel * 1.6 * dt) : null);
      }
    } else {
      this.pj.grupo.visible = si;
      if (si) {
        this.pj.grupo.position.copy(p);
        this.pj.grupo.rotation.y = this.rumbo;
        this.pj.tiro = null;
        this.pj.armar(this.arma && this.armado ? ARSENAL[this.arma].malla : null);
        this.pj.trago.visible = GESTOS[this.gesto] === 'beber';
        this.tGesto += dt;
        if (this.gesto && vel < 0.4) this.pj.gesto(dt, GESTOS[this.gesto], Math.min(1, this.tGesto / 1.4));
        else if (this.f & F.agachado) this.pj.agacharse(dt, vel, !!(this.f & F.apuntando));
        else if (this.f & F.apuntando) this.pj.apuntar(dt, vel, 0);
        else this.pj.caminar(dt, vel);
      }
    }
    const alto = p.y + (v ? (v.esMoto ? 2.05 : (v.esp.alto ?? 1.5) + 0.45) : this.f & F.agachado ? 1.65 : 2.05);
    this.nombreS.visible = si && lejos < 60;
    this.nombreS.position.set(p.x, alto, p.z);
    this.micro.visible = si && this.hablando && !this.callado;
    this.micro.position.set(p.x, alto + 0.36, p.z);
  }
}
