import * as THREE from 'three';
import { persona } from './characters.js';
import { liberar } from './vehicles.js';
import { alturaSuelo, LUGARES } from './map.js';
import { clamp, damp, dampAngulo, angulo } from './utils.js';

const RADIO = 0.34;
const TREPA = 1.05; // m: hasta esta altura se pasa por encima con Espacio o corriendo
const EMPUJE = { arranca: 15, frena: 20 }; // m/s²

/** 'h' o 'm': el personaje elegido, se recuerda en el aparato. */
export const generoGuardado = () => { try { return localStorage.getItem('santacruz.personaje') === 'm' ? 'm' : 'h'; } catch { return 'h'; } };

export class Jugador {
  constructor(escena) {
    this.escena = escena;
    this.genero = generoGuardado();
    this.poli = false; // de turno en PoliCarabobo, ver turno.js
    this.asiento = 0;
    this.colgado = []; // lo que lleva en la espalda
    this.pj = persona(this.genero);
    this.efecto = { mareo: 0, chispa: 0, bajon: 0 }; // los pone consumo.js
    escena.add(this.pj.grupo);
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.reaparecer();
  }

  /** Cambia de personaje o de ropa sin tocar nada más: ni el sitio, ni el vehículo, ni lo que lleva encima. */
  vestir(genero, poli = this.poli) {
    if (genero === this.genero && poli === this.poli) return;
    const antes = this.pj, v = this.vehiculo, pj = this.pj = persona(genero, poli);
    this.genero = genero;
    this.poli = poli;
    for (const o of this.colgado) pj.torso.add(o); // three lo saca solo del cuerpo anterior
    pj.armar(antes.arma);
    if (v && this.asiento) { v.quitarAtras(antes); v.sentarAtras(this.asiento, pj); } else if (v) { v.bajar(); v.sentar(pj); } else { this.escena.remove(antes.grupo); this.escena.add(pj.grupo); this._colocar(); }
    liberar(antes.grupo);
  }

  colgar(o) { this.colgado.push(o); this.pj.torso.add(o); }

  /** Una herida. La vida vuelve sola si pasas un rato a salvo. */
  herir(dano) {
    this.vida = Math.max(0, this.vida - dano);
    this.herida = 1;
    this.aSalvo = 0;
  }

  reaparecer(i = LUGARES.inicio) {
    this.vida = 100;
    this.herida = this.aSalvo = 0;
    this.agarrado = this.agachado = this.apuntando = this.forcejeo = this.porBajar = false;
    this.salva = null; // paso por encima de un obstáculo bajo
    this.enSuelo = 0; // s desde que pisó por última vez
    this.adentro = null; // la puerta por la que entró a una casa, ver interiores.js
    this.aire = 1;
    this.accion = null;
    if (this.vehiculo) this._soltar();
    this.pos.set(i.x, alturaSuelo(i.x, i.z), i.z);
    this.vel.set(0, 0, 0);
    this.rumbo = i.rumbo;
    this._colocar();
  }

  get enVehiculo() { return !!this.vehiculo; }
  /** ¿Va al volante? De pasajero también tiene `vehiculo`, pero no lo maneja. */
  get maneja() { return !!this.vehiculo && !this.asiento; }
  get rapidez() { return this.vehiculo ? this.vehiculo.rapidez : Math.hypot(this.vel.x, this.vel.z); }

  /** De pasajero en el puesto `i` de un vehículo que maneja otro de la sala. */
  subirAtras(v, i) {
    if (this.vehiculo) this._soltar();
    this.vehiculo = v;
    this.asiento = i;
    this.accion = this.salva = null;
    this.agachado = this.apuntando = this.porBajar = false;
    this.pj.trago.visible = false;
    v.sentarAtras(i, this.pj);
    this.pos.copy(v.pos);
  }

  subir(v) {
    if (this.vehiculo) this._soltar();
    this.vehiculo = v;
    this.asiento = 0; // 0: maneja; 1, 2…: de pasajero
    v.conductor = 'jugador';
    v.soltarControles();
    this.accion = this.salva = null;
    this.agachado = this.apuntando = this.porBajar = false;
    this.pj.trago.visible = false;
    this.escena.remove(this.pj.grupo);
    v.sentar(this.pj, this.pos);
    this.pos.copy(v.pos);
  }

  _soltar() {
    const v = this.vehiculo;
    if (this.asiento) v.quitarAtras(this.pj);
    else { this.ultimoV = v; v.bajar(); v.conductor = null; v.soltarControles(); }
    this.vehiculo = null;
    this.asiento = 0;
    this.pj.tiro = null;
    this.pj.grupo.visible = true;
    this.escena.add(this.pj.grupo);
    return v;
  }

  /** aLaFuerza: lo sacan aunque vaya rodando o no haya espacio. */
  bajar(mundo, aLaFuerza = false) {
    const v = this.vehiculo;
    if (v.rapidez > 7 && !aLaFuerza) return false; // muy rápido para bajarse
    const s = Math.sin(v.rumbo), k = Math.cos(v.rumbo), l = v.esp.radio + 0.55, f = v.esp.largo / 2 + 0.6;
    // Izquierda, derecha, atrás o adelante: el primer lado con espacio
    const p = [[k * l, -s * l], [-k * l, s * l], [-s * f, -k * f], [s * f, k * f]]
      .map(([a, b]) => [v.pos.x + a, v.pos.z + b])
      .find(([x, z]) => !mundo.colisiones.circulo(x, z, RADIO) && mundo.vehiculos.lista.every((o) => o === v || o.distancia(x, z) > RADIO)) ?? (aLaFuerza ? [v.pos.x, v.pos.z] : null);
    if (!p) return false;
    const { x, z } = v.vel;
    this._soltar();
    this.pos.set(p[0], alturaSuelo(p[0], p[1]), p[1]);
    this.vel.set(x * 0.45, 0, z * 0.45); // sale caminando con el impulso que traía
    this.porBajar = false;
    this.rumbo = v.rumbo;
    this._colocar();
    return true;
  }

  /** Un gesto corto (ver Personaje.gesto). `quieto`: no puede caminar mientras lo hace. */
  gesto(tipo, dura = 0.9, quieto = true, alFinal = null) {
    if (this.vehiculo) return false;
    this.accion?.alFinal?.();
    this.accion = { tipo, t: 0, dura, quieto, alFinal };
    this.pj.trago.visible = tipo === 'beber';
    return true;
  }

  _animar(dt, vel, camPitch) {
    const a = this.accion;
    this.pj.mira = 0;
    if (a) {
      a.t += dt;
      if (a.t >= a.dura) { this.accion = null; this.pj.trago.visible = false; a.alFinal?.(); }
      if (a.quieto || vel < 0.4) return this.pj.gesto(dt, a.tipo, Math.min(1, a.t / a.dura));
    }
    if (this.agachado) return this.pj.agacharse(dt, vel, this.apuntando);
    if (this.apuntando) return this.pj.apuntar(dt, vel, clamp(-camPitch + 0.12, -0.6, 0.7));
    return this.pj.caminar(dt, vel);
  }

  actualizar(dt, entrada, camYaw, mundo, camPitch = 0) {
    this.herida = Math.max(0, this.herida - dt * 1.8);
    this.aSalvo += dt;
    if (this.aSalvo > 6) this.vida = Math.min(100, this.vida + 9 * dt);
    if (this.vehiculo && this.asiento) { this.porBajar = false; return; } // maneja otro
    if (this.vehiculo) {
      const c = this.vehiculo.ctrl;
      c.provocar = entrada.tecla('KeyR');
      c.gas = entrada.eje(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']);
      if (c.provocar && c.gas === 0) c.gas = 1; // R es gas a fondo
      if (this.porBajar) { // pidió bajarse rodando: frena solo, salvo que vuelva a acelerar
        if (c.gas > 0) this.porBajar = false; else c.gas = this.vehiculo.adelante() > 1 ? -1 : 0;
      }
      c.giro = clamp(entrada.eje(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']) - entrada.palanca.x + this._vaiven() * 0.3, -1, 1);
      c.mano = entrada.tecla('Space') || this.porBajar;
      c.caballito = entrada.tecla('ShiftLeft', 'ShiftRight');
      return;
    }
    const L = entrada.palanca, fondo = Math.hypot(L.x, L.y); // con la palanca a fondo corre
    const f = entrada.eje(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + L.y;
    const d = entrada.eje(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + L.x;
    if (entrada.pulsada('KeyC')) this.agachado = !this.agachado;
    // Correr gasta aire; con la chispa no se acaba, y con el bajón dura menos
    const quiere = (entrada.tecla('ShiftLeft', 'ShiftRight') || fondo > 0.92) && !this.apuntando && (f || d);
    if (quiere && this.agachado && fondo <= 0.92) this.agachado = false;
    if (this.aire <= 0) this.ahogado = true; else if (this.aire > 0.25) this.ahogado = false;
    const corre = quiere && !this.ahogado && !this.agachado, E = this.efecto;
    this.aire = clamp(this.aire + dt * (corre ? (E.chispa > 0 ? 0.05 : E.bajon > 0 ? -0.2 : -0.085) : E.bajon > 0 ? 0.08 : 0.16), 0, 1);
    let mx = 0, mz = 0;
    if ((f || d) && !this.accion?.quieto) {
      const rumbo = camYaw + this._vaiven() * 0.35, s = Math.sin(rumbo), k = Math.cos(rumbo), n = Math.hypot(f, d);
      const v = (corre ? (E.chispa > 0 ? 8.1 : 7.2) : this.agachado ? 2 : this.apuntando ? 2.4 : 2.9) * (this.agarrado ? 0.5 : 1) * Math.min(1, n);
      mx = ((s * f - k * d) / n) * v;
      mz = ((k * f + s * d) / n) * v;
      if (!this.apuntando) this.rumbo = dampAngulo(this.rumbo, Math.atan2(mx, mz), corre ? 8 : 10, dt);
    }
    mundo.npcs.sigilo = this.agachado && Math.hypot(this.vel.x, this.vel.z) < 2.2 ? 0.55 : 1;
    if (this.salva) { this._saltando(dt); this._colocar(); return; }
    if (this.apuntando) this.rumbo = dampAngulo(this.rumbo, camYaw, 22, dt);
    // Arranca y frena con peso; al cambiar de sentido primero pierde lo que traía
    const px = mx - this.vel.x, pz = mz - this.vel.z, falta = Math.hypot(px, pz), contra = mx * this.vel.x + mz * this.vel.z < 0 || !(mx || mz);
    const tope = (contra ? EMPUJE.frena : EMPUJE.arranca) * (E.mareo > 0.3 ? 0.45 : 1) * (this.enSuelo > 0.1 ? 0.35 : 1) * dt, q = falta > tope ? tope / falta : 1;
    this.vel.x += px * q;
    this.vel.z += pz * q;
    const suelo = alturaSuelo(this.pos.x, this.pos.z);
    this.enSuelo = this.pos.y <= suelo + 0.02 ? 0 : this.enSuelo + dt;
    // Un toque de Espacio vale un instante antes de caer y un instante después de dejar el borde
    this.quiereSalto = entrada.pulsada('Space') ? 0.14 : (this.quiereSalto ?? 0) - dt;
    if (this.quiereSalto > 0 && this.agarrado) { this.quiereSalto = 0; if (this.aire > 0.1) { this.aire -= 0.1; this.forcejeo = true; } }
    else if (this.quiereSalto > 0 && this.enSuelo < 0.12 && !this.accion?.quieto) {
      this.quiereSalto = 0;
      this.agachado = false;
      if (this._trepar(mundo, Math.sin(this.rumbo), Math.cos(this.rumbo), 1)) { this._colocar(); return; }
      this.vel.y = 5;
    }
    this.pos.addScaledVector(this.vel, dt);
    // En bajadas y brocales sigue pegado al piso en vez de caer a saltitos
    const bajo = alturaSuelo(this.pos.x, this.pos.z);
    if (this.enSuelo === 0 && this.vel.y <= 0 && this.pos.y > bajo && this.pos.y - bajo < 0.3) this.pos.y = damp(this.pos.y, bajo, 22, dt);
    else if (this.pos.y > bajo) this.vel.y -= 15 * dt;
    if (this.pos.y <= bajo) { this.pos.y = damp(this.pos.y, bajo, 25, dt); this.vel.y = Math.max(0, this.vel.y); }

    // Contra una pared se resbala: se quita solo la velocidad que empuja hacia ella
    const pies = this.enSuelo > 0.05 ? this.pos.y + 0.05 : 0;
    for (let i = 0; i < 4; i++) {
      const h = mundo.colisiones.circulo(this.pos.x, this.pos.z, RADIO, pies);
      if (!h) break;
      this.pos.x += h.nx * (h.pen + 0.001);
      this.pos.z += h.nz * (h.pen + 0.001);
      const vn = this.vel.x * h.nx + this.vel.z * h.nz;
      if (vn >= 0) continue;
      const rap = Math.hypot(this.vel.x, this.vel.z);
      if (corre && rap > 4 && -vn > rap * 0.75 && this._trepar(mundo, this.vel.x / rap, this.vel.z / rap, 0.5)) break; // corriendo de frente pasa solo
      this.vel.x -= h.nx * vn;
      this.vel.z -= h.nz * vn;
    }
    for (const v of mundo.vehiculos.lista) { // los vehículos empujan
      const s = Math.sin(v.rumbo), k = Math.cos(v.rumbo);
      if (Math.hypot(v.pos.x - this.pos.x, v.pos.z - this.pos.z) > 4) continue;
      for (const o of v.circulos) {
        const x = this.pos.x - v.pos.x - s * o, z = this.pos.z - v.pos.z - k * o, r = Math.hypot(x, z) || 0.01, pen = v.esp.radio * 0.95 + RADIO - r;
        if (pen > 0) { this.pos.x += (x / r) * pen; this.pos.z += (z / r) * pen; }
      }
    }
    this._colocar();
    this._animar(dt, Math.hypot(this.vel.x, this.vel.z), camPitch);
  }

  /** Si hay un murito bajo delante y espacio del otro lado, empieza a pasarlo. (dx, dz): hacia dónde. */
  _trepar({ colisiones }, dx, dz, alcance) {
    const p = this.pos, choca = (l, pies) => colisiones.circulo(p.x + dx * l, p.z + dz * l, RADIO * 0.8, pies);
    let l = 0.1;
    while (l < alcance && !choca(l, 0)) l += 0.1;
    if (l >= alcance) return false;
    const alto = choca(l, 0).c.alto;
    for (; l < 2.4; l += 0.12) {
      if (choca(l, TREPA)) return false; // muy alto
      if (!choca(l, 0)) break;
    }
    const x = p.x + dx * (l + 0.12), z = p.z + dz * (l + 0.12);
    if (l >= 2.4 || colisiones.circulo(x, z, RADIO)) return false;
    const y = alturaSuelo(x, z);
    this.salva = { t: 0, dura: 0.34 + l * 0.12, x0: p.x, y0: p.y, z0: p.z, x, y, z, alto: Math.max(0.25, alto - 0.35), dx, dz };
    this.accion = null;
    this.pj.trago.visible = false;
    return true;
  }

  _saltando(dt) {
    const s = this.salva, f = Math.min(1, (s.t += dt) / s.dura), v = Math.hypot(s.x - s.x0, s.z - s.z0) / s.dura;
    this.pos.set(s.x0 + (s.x - s.x0) * f, s.y0 + (s.y - s.y0) * f + Math.sin(f * Math.PI) * s.alto, s.z0 + (s.z - s.z0) * f);
    this.vel.set(s.dx * v, 0, s.dz * v);
    this.rumbo = dampAngulo(this.rumbo, Math.atan2(s.dx, s.dz), 14, dt);
    this.pj.gesto(dt, 'salvar', f);
    if (f >= 1) this.salva = null;
  }

  /** Balanceo del que anda con tragos encima. */
  _vaiven() { const t = performance.now() * 0.001; return this.efecto.mareo * (Math.sin(t * 1.3) + Math.sin(t * 2.17) * 0.5); }

  /** Después de mover los vehículos, la posición lógica sigue al vehículo. */
  sincronizar() { if (this.vehiculo) { this.pos.copy(this.vehiculo.pos); this.rumbo = this.vehiculo.rumbo; } }

  _colocar() {
    this.pj.grupo.position.copy(this.pos);
    this.pj.grupo.rotation.set(0, this.rumbo, 0);
  }
}

/** Cámara orbital en tercera persona; en vehículo se acomoda sola detrás. */
export class Camara {
  constructor(aspecto) {
    this.cam = new THREE.PerspectiveCamera(62, aspecto, 0.25, 900);
    this.foco = new THREE.Vector3();
    this.sacudida = 0;
    this.ladeo = this.temblor = 0;
    this.calma = matchMedia('(prefers-reduced-motion: reduce)').matches; // sin ladeos ni temblores para quien los apaga en su aparato
    this.reiniciar(LUGARES.inicio.rumbo);
  }

  reiniciar(yaw) {
    this.yaw = yaw;
    this.pitch = 0.2;
    this.dist = 5;
    this.quieto = 9;
    this.listo = false;
  }

  actualizar(dt, entrada, jugador, colisiones) {
    const v = jugador.vehiculo;
    if (Math.abs(entrada.mx) + Math.abs(entrada.my) > 0.5) {
      this.yaw -= entrada.mx * 0.0026;
      this.pitch = clamp(this.pitch + entrada.my * 0.0021, -0.18, 1.2);
      this.quieto = 0;
    } else this.quieto += dt;

    let dist = jugador.adentro ? 3.4 : 4.3, alto = jugador.agachado && !v ? 1.1 : 1.55, fov = 62;
    this.hombro = damp(this.hombro ?? 0, jugador.apuntando ? (v ? 0.9 : 0.62) : 0, 12, dt);
    const sigilo = jugador.agachado && !v && !jugador.adentro;
    if (sigilo) { dist = 3.5; fov = 57; } // agachado la cámara se pega y va más quieta
    if (jugador.apuntando && !v) { dist = 2.5; alto = jugador.agachado ? 1.2 : 1.68; fov = 52; }
    if (v) {
      const r = v.rapidez;
      dist = (v.esMoto ? 5 : 6.6) + r * 0.05;
      alto = v.esMoto ? 1.45 : 1.55;
      fov = 62 + clamp(r / 32, 0, 1) ** 1.3 * 18;
      alto -= clamp(r / 32, 0, 1) * 0.25; // a fondo se baja un poco: se siente más la velocidad
      if (jugador.apuntando) { dist = v.esMoto ? 3.6 : 5; alto = v.esMoto ? 1.75 : 2.1; fov = 56; } // por encima del hombro del que va tirando
      else if (this.quieto > 1.1 && r > 2) {
        const atras = v.adelante() < -1 ? Math.PI : 0;
        // Mira hacia donde se mueve de verdad: en los derrapes se ve el vehículo de lado
        const rumbo = atras ? v.rumbo + atras : v.rumbo + clamp(angulo(Math.atan2(v.vel.x, v.vel.z) - v.rumbo), -0.7, 0.7) * 0.5;
        this.yaw = dampAngulo(this.yaw, rumbo, 3.4, dt);
        this.pitch = damp(this.pitch, 0.2, 1.8, dt);
      }
    }
    const p = v ? v.pos : jugador.pos;
    if (!this.listo) this.foco.set(p.x, p.y + alto, p.z);
    this.foco.x = damp(this.foco.x, p.x, 24, dt);
    this.foco.z = damp(this.foco.z, p.z, 24, dt);
    this.foco.y = damp(this.foco.y, p.y + alto, 9, dt);

    const cp = Math.cos(this.pitch), ox = -Math.sin(this.yaw) * cp, oy = Math.sin(this.pitch), oz = -Math.cos(this.yaw) * cp;
    const f = this.foco;
    const t = colisiones.rayo(f.x, f.y, f.z, f.x + ox * dist, f.y + oy * dist, f.z + oz * dist, 0.28);
    const meta = Math.max(0.9, dist * t);
    this.dist = !this.listo || meta < this.dist ? damp(this.dist, meta, 30, dt) : damp(this.dist, meta, 3.5, dt);
    this.listo = true;
    this.sacudida = Math.max(0, this.sacudida - dt * 1.6);
    // El piso de tierra y la velocidad se sienten en la mano; la moto además se ladea con la curva
    const tiembla = v && !this.calma ? clamp((v.rapidez - 5) / 25, 0, 1) * (v.pisa?.agarre < 0.93 ? 0.09 : 0.022) : 0;
    this.temblor = damp(this.temblor, tiembla, 5, dt);
    this.ladeo = damp(this.ladeo, v && !this.calma ? (v.esMoto ? -v.inclina * 0.24 : v.derrapando * Math.sign(v.giro) * 0.035) : 0, 5, dt);
    const q = () => (Math.random() - 0.5) * (this.sacudida * 0.35 + this.temblor);
    // Al apuntar se corre al hombro derecho; con tragos encima se balancea
    const E = jugador.efecto, hx = -Math.cos(this.yaw) * this.hombro, hz = Math.sin(this.yaw) * this.hombro;
    const r = performance.now() * 0.001, m = E.mareo;
    this.cam.position.set(f.x + ox * this.dist + q() + hx, Math.max(f.y > 0 ? 0.35 : f.y - 1.2, f.y + oy * this.dist + q() + Math.sin(r * 1.1) * 0.12 * m), f.z + oz * this.dist + q() + hz);
    this.cam.lookAt(f.x + hx + Math.sin(r * 0.9) * 0.3 * m, f.y, f.z + hz + Math.cos(r * 0.7) * 0.3 * m);
    this.cam.rotateZ(Math.sin(r * 1.25) * 0.075 * m + this.ladeo);
    fov += Math.sin(r * 1.7) * 3 * m + (E.chispa > 0 ? 7 : 0);
    if (Math.abs(this.cam.fov - fov) > 0.05) {
      this.cam.fov = damp(this.cam.fov, fov, 4, dt);
      this.cam.updateProjectionMatrix();
    }
  }
}
