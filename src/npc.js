import { crearAzar, clamp, angulo, dampAngulo } from './utils.js';
import { NODOS, ANGOSTOS, RONDAS, alturaSuelo } from './map.js';
import { vecino, oficial, CAMISAS } from './characters.js';

const CARRIL = 2.5;
const COMUNES = ['aveo', 'bera', 'corolla', 'ek', 'aveo', 'klr', 'corolla'];
const ESQUINAS = Object.values(NODOS).filter((n) => n.vecinos.some((v) => !ANGOSTOS.has(n.id + v)));

/** Dirección hacia un punto: escribe gas/giro en el vehículo. Compartida por tráfico y policía. */
export function conducirHacia(v, x, z, velMeta) {
  const c = v.ctrl, d = angulo(Math.atan2(x - v.pos.x, z - v.pos.z) - v.rumbo), vf = v.adelante();
  c.giro = clamp(d * 2.4, -1, 1);
  const meta = velMeta * (Math.abs(d) > 0.9 ? 0.45 : 1);
  c.gas = vf < meta ? clamp((meta - vf) * 0.5, 0.15, 1) : vf > meta + 2.5 ? -1 : 0;
  return d;
}

/** Esquinas a las que se llega desde `n`. angostos: incluir los pasos por donde no cabe el tráfico de ida y vuelta. */
export const vecinosNodo = (n, angostos = true) => n.vecinos.filter((v) => angostos || !ANGOSTOS.has(n.id + v)).map((v) => NODOS[v]);

/** Carros y motos que circulan por su derecha. */
export class Trafico {
  constructor(vehiculos, n = 7) {
    this.r = crearAzar(404);
    this.vehiculos = vehiculos;
    this.lista = [];
    for (let i = 0; i < n; i++) this.agregar(COMUNES[i % COMUNES.length], { x: 0, z: 0 }, i ? 25 : 40);
  }

  /** red: esquinas por las que tiene permitido andar (autobuses y aseo van solo por las calles principales). */
  agregar(modelo, lejosDe, min, red = null) {
    const r = this.r, esquinas = red ? ESQUINAS.filter((n) => red.includes(n.id)) : ESQUINAS;
    for (let k = 0; k < 40; k++) {
      const a = r.de(esquinas), b = r.de(this._salidas(a, red));
      const [x, z, rumbo] = this._carril(a, b, r.entre(0.35, 0.65));
      if (Math.hypot(x - lejosDe.x, z - lejosDe.z) < min || !this.vehiculos.libre(x, z, 7)) continue;
      const v = this.vehiculos.crear(modelo, x, z, rumbo, Math.floor(r() * 4));
      const ley = modelo === 'patrulla' || modelo === 'motopoli';
      v.conductor = ley ? 'policia' : 'npc';
      if (v.esMoto) v.sentar(ley ? oficial(r, true) : vecino(r, { casco: r.si(0.4) ? r.de(CAMISAS) : null, falda: false }));
      this.lista.push({ v, a, b, espera: 0, ignora: 0, atasco: 0, reversa: 0, pausa: 0, red, vel: modelo === 'bici' ? r.entre(3.6, 4.6) : v.esp.puntos ? r.entre(6, 7) : r.entre(7, 9.5) });
      return v;
    }
    return null;
  }

  _salidas(n, red) { return vecinosNodo(n, false).filter((v) => !red || red.includes(v.id)); }

  _carril(a, b, t) {
    const dx = Math.sign(b.x - a.x), dz = Math.sign(b.z - a.z);
    const x = a.x + (b.x - a.x) * t - dz * CARRIL, z = a.z + (b.z - a.z) * t + dx * CARRIL;
    return [x, z, Math.atan2(dx, dz)];
  }

  soltar(v) { this.lista = this.lista.filter((t) => t.v !== v); }

  /** Deja `n` de los que cumplen `cual`: quita los más lejanos, o devuelve cuántos faltan. */
  recortar(n, foco, cual) {
    const lejos = (t) => Math.hypot(t.v.pos.x - foco.x, t.v.pos.z - foco.z);
    const L = this.lista.filter(cual).sort((a, b) => lejos(b) - lejos(a));
    while (L.length > n) { const { v } = L.shift(); this.soltar(v); this.vehiculos.quitar(v); }
    return n - L.length;
  }

  /** Cuántos carros y motos particulares circulan. */
  limitar(n, foco) {
    const faltan = this.recortar(n, foco, (t) => !t.red && COMUNES.includes(t.v.modelo));
    for (let i = 0; i < faltan; i++) this.agregar(COMUNES[(n + i) % COMUNES.length], foco, 45);
  }

  actualizar(dt, mundo) {
    const { jugador, npcs } = mundo;
    for (const t of this.lista) {
      const { v } = t, c = v.ctrl;
      const dx = Math.sign(t.b.x - t.a.x), dz = Math.sign(t.b.z - t.a.z), tramo = Math.abs(t.b.x - t.a.x) + Math.abs(t.b.z - t.a.z);
      const falta = (t.b.x - v.pos.x) * dx + (t.b.z - v.pos.z) * dz; // metros hasta el cruce
      if (falta < 7.5) {
        const op = this._salidas(t.b, t.red).filter((n) => n !== t.a);
        t.a = t.b;
        t.b = this.r.de(op);
        continue;
      }
      // Apunta unos metros adelante sobre su carril
      const [cx, cz] = this._carril(t.a, t.b, 1), avance = Math.max(4, Math.min(falta - 6, falta - 7));
      const px = cx - dx * Math.max(0, avance), pz = cz - dz * Math.max(0, avance);
      // Si hay algo estacionado sobre su carril, lo rodea por el lado del centro de la calle
      let abre = 0;
      for (const o of mundo.vehiculos.lista) {
        if (o.conductor || o === v || Math.abs(o.pos.x - v.pos.x) + Math.abs(o.pos.z - v.pos.z) > 26) continue;
        for (const q of o.circulos) {
          const ox = o.pos.x + Math.sin(o.rumbo) * q, oz = o.pos.z + Math.cos(o.rumbo) * q;
          const f = (ox - v.pos.x) * dx + (oz - v.pos.z) * dz, l = (ox - cx) * dz - (oz - cz) * dx, hueco = o.esp.radio + v.esp.radio + 0.45; // l: cuánto está hacia el centro
          if (f > -v.esp.largo / 2 - 1.5 && f < 15 && Math.abs(l) < hueco && l + hueco < 5.4) abre = Math.max(abre, l + hueco);
        }
      }
      t.abre = (t.abre ?? 0) + (abre - (t.abre ?? 0)) * Math.min(1, dt * 3);
      const d = conducirHacia(v, px + dz * t.abre, pz - dx * t.abre, t.abre > 0.4 ? Math.min(5, t.vel) : falta < 15 || falta > tramo - 8 ? 5 : t.vel);

      if (t.pausa > 0) { // parada de autobús o recogiendo basura
        t.pausa -= dt;
        c.gas = v.rapidez > 0.4 ? -1 : 0;
        c.mano = v.rapidez <= 0.4;
        t.atasco = 0;
        continue;
      }

      // ¿Hay algo adelante?
      const s = Math.sin(v.rumbo), k = Math.cos(v.rumbo), rap = v.rapidez, ve = 4 + rap * 0.75 + v.esp.largo / 2;
      const delante = (x, z, ancho) => {
        const ex = x - v.pos.x, ez = z - v.pos.z, f = ex * s + ez * k, l = Math.abs(ex * k - ez * s);
        return f > 0.5 && f < ve && l < ancho;
      };
      const estorba = mundo.vehiculos.lista.some((o) => o !== v && Math.abs(o.pos.x - v.pos.x) + Math.abs(o.pos.z - v.pos.z) < 26 && o.circulos.some((q) => delante(o.pos.x + Math.sin(o.rumbo) * q, o.pos.z + Math.cos(o.rumbo) * q, 1.45)))
        || (!jugador.enVehiculo && delante(jugador.pos.x, jugador.pos.z, 1.5)) || npcs.lista.some((n) => delante(n.pos.x, n.pos.z, 1.3));
      t.ignora -= dt;
      if (estorba && t.ignora <= 0) {
        c.gas = rap > 0.4 ? -1 : 0;
        if (rap <= 0.4) c.mano = true;
        t.espera += dt;
        if (t.espera > 3) { t.espera = 0; t.ignora = 1.6; mundo.audio.corneta(v.pos, v.esMoto); }
      } else { c.mano = false; if (!estorba) t.espera = 0; }

      // Atascado: retrocede; si ni así, aparece en otra calle lejos del jugador
      t.reversa -= dt;
      if (rap < 0.6) t.atasco += dt; else t.atasco = Math.max(0, t.atasco - dt * 2);
      if (t.atasco > 6 && t.reversa <= 0) { t.reversa = 1.1; t.atasco = 0; t.trancas = (t.trancas ?? 0) + 1; }
      if (rap > 2.5 && t.reversa <= 0) t.trancas = Math.max(0, (t.trancas ?? 0) - dt * 0.3);
      if (t.reversa > 0) { c.mano = false; c.gas = -1; c.giro = -Math.sign(d); }
      if (t.trancas > 2 && Math.hypot(v.pos.x - jugador.pos.x, v.pos.z - jugador.pos.z) > 45) {
        for (let q = 0; q < 20; q++) {
          const a = this.r.de(t.red ? ESQUINAS.filter((n) => t.red.includes(n.id)) : ESQUINAS), b = this.r.de(this._salidas(a, t.red)), [x, z, h] = this._carril(a, b, 0.5);
          if (Math.hypot(x - jugador.pos.x, z - jugador.pos.z) < 60 || !this.vehiculos.libre(x, z, 7)) continue;
          Object.assign(t, { a, b, atasco: 0, espera: 0, trancas: 0, reversa: 0 });
          v.pos.set(x, 0, z);
          v.vel.set(0, 0, 0);
          v.rumbo = h;
          break;
        }
      }
    }
  }
}

/** Gente: caminantes que dan la vuelta por las aceras y corren si hay peo. */
export class NPCs {
  constructor(escena) {
    this.escena = escena;
    this.r = crearAzar(909);
    this.lista = [];
    this.guardados = []; // los que no salen con la calidad actual
    this.ver = 120; // m
    this.salto = 1; // de lejos, cada cuántos cuadros se mueve el cuerpo
    this.cuadro = 0;
    for (const [x0, x1, z0, z1, cuantos] of RONDAS) {
      for (let k = 0; k < cuantos; k++) {
        const n = this.agregar(x0, z0, 'camina'), d = this.r.entre(-0.35, 0.35);
        Object.assign(n, { ronda: [x0 + d, x1 - d, z0 + d, z1 - d], t: this.r() * 4, sentido: this.r.si(0.5) ? 1 : -1, vel: this.r.entre(1.1, 1.7) });
        const [x, z] = this._ronda(n);
        n.pos.x = x; n.pos.z = z;
      }
    }
  }

  agregar(x, z, modo, rumbo = 0, pj = vecino(this.r)) {
    this.escena.add(pj.grupo);
    const n = { id: this.serie = (this.serie ?? 0) + 1, debe: 0, pj, pos: { x, y: alturaSuelo(x, z), z }, modo, base: modo, rumbo, reloj: 0, estilo: Math.floor(this.r() * 4), huyeDe: null };
    this.lista.push(n);
    return n;
  }

  /** Deja en la calle solo una fracción (0..1) de los caminantes y bailarines, repartida pareja. */
  limitar(f) {
    const van = new Map(), todos = [...this.lista, ...this.guardados].sort((a, b) => a.id - b.id);
    this.lista = [];
    this.guardados = [];
    for (const n of todos) {
      let sale = true;
      if (n.base === 'camina' || n.base === 'baila') {
        const k = n.fiesta ?? 'calle', i = van.get(k) ?? 0;
        van.set(k, i + 1);
        sale = i === 0 || (i * 0.618) % 1 < f; // el primero de cada rumba es el DJ
      }
      (sale ? this.lista : this.guardados).push(n);
      if (!sale) n.pj.grupo.visible = false;
    }
  }

  _ronda(n) { // t en [0,4): un lado del rectángulo por cada unidad
    const q = Math.floor(n.t), f = n.t - q, [x0, x1, z0, z1] = n.ronda, X = x1 - x0, Z = z1 - z0;
    return [[x0 + X * f, z0], [x1, z0 + Z * f], [x1 - X * f, z1], [x0, z1 - Z * f]][q];
  }

  asustar(x, z, radio) {
    this.alAsustar?.(x, z, radio);
    for (const n of this.lista) {
      if (n.modo === 'caido' || n.modo === 'baila' || n.firme) continue;
      if (Math.hypot(n.pos.x - x, n.pos.z - z) < radio) { n.modo = 'huye'; n.reloj = 4 + this.r() * 2; n.huyeDe = { x, z }; }
    }
  }

  /** ¿Alguien vio lo que pasó en (x,z)? */
  testigos(x, z, colisiones, radio = 24) {
    radio *= this.sigilo ?? 1; // el que va agachado y despacio pasa más discreto
    return this.lista.filter((n) => n.modo !== 'caido' && Math.hypot(n.pos.x - x, n.pos.z - z) < radio && colisiones.hayVista(n.pos.x, n.pos.z, x, z, 1.5)).length;
  }

  actualizar(dt, mundo) {
    const { vehiculos, colisiones, jugador } = mundo, turno = this.cuadro++;
    for (const n of this.lista) {
      const lejos = Math.hypot(n.pos.x - jugador.pos.x, n.pos.z - jugador.pos.z);
      n.pj.grupo.visible = lejos < this.ver;
      let vel = 0;
      if (n.modo === 'guion') n.guion(dt, n, mundo); // lo mueve otro módulo (barrio.js, contactos.js…)
      else if (n.modo === 'camina') {
        n.reloj -= dt;
        if (n.reloj < -8 && this.r.si(0.1 * dt)) n.reloj = this.r.entre(1.5, 5); // se para un rato
        if (n.reloj <= 0) {
          const meta = this._ronda(n), dx = meta[0] - n.pos.x, dz = meta[1] - n.pos.z, d = Math.hypot(dx, dz);
          const lado = Math.floor(n.t) % 2 ? n.ronda[3] - n.ronda[2] : n.ronda[1] - n.ronda[0];
          if (d < 0.8) n.t = (n.t + (n.sentido * n.vel * dt * 1.15) / lado + 4) % 4;
          if (d > 0.05) {
            vel = Math.min(n.vel, d * 4);
            n.rumbo = dampAngulo(n.rumbo, Math.atan2(dx, dz), 7, dt);
            n.pos.x += (dx / d) * vel * dt;
            n.pos.z += (dz / d) * vel * dt;
          }
        }
      } else if (n.modo === 'huye') {
        n.reloj -= dt;
        vel = 5.2;
        const a = Math.atan2(n.pos.x - n.huyeDe.x, n.pos.z - n.huyeDe.z);
        n.rumbo = dampAngulo(n.rumbo, a, 6, dt);
        n.pos.x += Math.sin(n.rumbo) * vel * dt;
        n.pos.z += Math.cos(n.rumbo) * vel * dt;
        if (n.reloj <= 0) { n.modo = n.base; n.reloj = 0; }
      } else if (n.modo === 'caido') {
        n.reloj -= dt;
        n.vx *= 1 - 3 * dt;
        n.vz *= 1 - 3 * dt;
        n.pos.x += n.vx * dt;
        n.pos.z += n.vz * dt;
        if (n.reloj <= 0) { n.modo = n.base === 'baila' ? 'baila' : 'huye'; n.reloj = 3; n.huyeDe = { x: n.pos.x - n.vx, z: n.pos.z - n.vz + 0.1 }; }
      }
      if (n.modo === 'huye' || n.modo === 'caido') {
        const h = colisiones.circulo(n.pos.x, n.pos.z, 0.3);
        if (h) { n.pos.x += h.nx * h.pen; n.pos.z += h.nz * h.pen; }
      }

      if (n.modo !== 'caido') {
        for (const v of vehiculos.lista) {
          if (v.rapidez < 3.5 || Math.abs(v.pos.x - n.pos.x) + Math.abs(v.pos.z - n.pos.z) > 6 || v.distancia(n.pos.x, n.pos.z) > 0.15) continue;
          n.modo = 'caido';
          n.reloj = 3;
          n.vx = v.vel.x * 0.8;
          n.vz = v.vel.z * 0.8;
          mundo.alAtropellar(v, n);
          break;
        }
      }

      n.pos.y = alturaSuelo(n.pos.x, n.pos.z);
      if (!n.pj.grupo.visible) continue;
      n.pj.grupo.position.set(n.pos.x, n.pos.y, n.pos.z);
      n.pj.grupo.rotation.y = n.rumbo;
      n.debe += dt;
      if (lejos > 24 && (turno + n.id) % this.salto) continue;
      const d = Math.min(0.1, n.debe);
      n.debe = 0;
      if (n.modo === 'caido') n.pj.caido(d);
      else if (n.modo === 'guion') { n.pose ? n.pose(d, n) : n.pj.caminar(d, n.anda ?? 0); }
      else if (n.modo === 'baila') { n.pj.cuerpo.rotation.x = 0; n.pj.bailar(d, n.fiesta?.compas ?? 0, n.estilo); }
      else n.pj.caminar(d, vel);
    }
  }
}
