import { crearAzar, dampAngulo } from './utils.js';
import { RONDAS, alturaSuelo } from './map.js';
import { vecino } from './characters.js';
import { liberar } from './vehicles.js';
import { detras } from './vista.js';

const PASEO = -128; // más al norte que esto, la ronda es la del malecón
const VUELVE = 14; // s que tiene alguien para volver caminando a su sitio

/**
 * La gente. Cada quien está en un modo:
 *   camina: su ronda por la acera · baila: en una rumba · guion: lo mueve otro módulo (barrio.js, contactos.js…) · parado
 *   huye, agacha, rinde: reacciones a un peo · regresa: vuelve a lo suyo · sale: se va a su casa · caido
 * Las reacciones se disparan con asustar(), que solo se llama cuando pasa algo: en calma no cuestan nada.
 */
export class NPCs {
  constructor(escena) {
    this.escena = escena;
    this.r = crearAzar(909);
    this.lista = [];
    this.guardados = []; // los que ahora no están en la calle, por la calidad o por la hora
    this.oyentes = []; // f(x, z, radio, tipo): otros sistemas que reaccionan a un peo
    this.puertas = []; // de dónde sale y a dónde se va la gente
    this.asistencia = () => 1; // (rol) → 0..1; lo pone rutina.js
    this.cupo = 1; // fracción que permite la calidad
    this.ver = 120; // m
    this.salto = 1; // de lejos, cada cuántos cuadros se mueve el cuerpo
    this.cuadro = 0;
    this.rapidos = [];
    this.tiempo = 0;
    for (const [x0, x1, z0, z1, cuantos] of RONDAS) {
      for (let k = 0; k < cuantos; k++) {
        const n = this.agregar(x0, z0, 'camina'), d = this.r.entre(-0.35, 0.35);
        Object.assign(n, { rol: z0 < PASEO ? 'paseo' : 'calle', ronda: [x0 + d, x1 - d, z0 + d, z1 - d], t: this.r() * 4, sentido: this.r.si(0.5) ? 1 : -1, vel: this.r.entre(1.1, 1.7) });
        this._aSuSitio(n);
      }
    }
  }

  /** rol: a qué horario responde (ver rutina.js); sin rol está siempre. */
  agregar(x, z, modo, rumbo = 0, pj = vecino(this.r)) {
    this.escena.add(pj.grupo);
    const n = { id: this.serie = (this.serie ?? 0) + 1, debe: 0, pj, pos: { x, y: alturaSuelo(x, z), z }, casa: { x, z, giro: rumbo }, modo, base: modo, rumbo, reloj: 0, atento: 0, agacha: 0, estilo: Math.floor(this.r() * 4), huyeDe: null };
    this.lista.push(n);
    return n;
  }

  _quitar(n) {
    this.lista = this.lista.filter((o) => o !== n);
    this.escena.remove(n.pj.grupo);
    liberar(n.pj.grupo);
  }

  /** Fracción (0..1) de peatones y bailarines que aguanta la calidad. */
  limitar(f) { this.cupo = f; this.repartir(true); }

  /**
   * Pone en la calle a quien le toca a esta hora. `ya` lo hace de golpe; si no, la gente llega y se va
   * caminando, o cambia cuando el jugador no la está viendo.
   */
  repartir(ya = false, foco = { x: 0, z: 0 }) {
    const van = this.van ??= new Map(), lejos = (p) => Math.hypot(p.x - foco.x, p.z - foco.z);
    const rango = (n) => { if (n.rango === undefined) { const i = van.get(n.rol) ?? 0; van.set(n.rol, i + 1); n.rango = i ? (i * 0.618) % 1 : 0; } return n.rango; }; // el primero de cada rumba es el DJ
    const toca = (n) => (n.fuera > this.tiempo ? false : !n.rol) || (!(n.fuera > this.tiempo) && rango(n) < this.asistencia(n.rol) * (n.base === 'camina' || n.base === 'baila' || n.extra ? this.cupo : 1));
    const entran = this.guardados.filter(toca), salen = this.lista.filter((n) => n.modo !== 'sale' && !toca(n));
    let paso = ya ? Infinity : 2;
    for (const n of entran) {
      if (paso-- <= 0) break;
      this.guardados = this.guardados.filter((o) => o !== n);
      this.lista.push(n);
      Object.assign(n, { modo: n.base, reloj: 0, atento: 0, agacha: 0 });
      this._aSuSitio(n);
      if (ya || lejos(n.pos) > 45 || n.base === 'camina') { if (n.base === 'camina' && !ya && lejos(n.pos) < 30) n.t = (n.t + 2) % 4, this._aSuSitio(n); continue; }
      const p = this._puerta(n.pos, 9, 40); // llega caminando desde una casa
      if (p) { n.pos.x = p.x; n.pos.z = p.z; n.modo = 'regresa'; n.reloj = VUELVE + 12; }
    }
    for (const n of salen) {
      if (ya || lejos(n.pos) > 45) { this._guardar(n); continue; }
      if (paso-- <= 0) break;
      if (n.modo !== n.base || n.base === 'camina') continue; // los de la acera se van cuando doblen la esquina
      const p = this._puerta(n.pos, 4, 60);
      if (p) Object.assign(n, { modo: 'sale', reloj: 25, meta: p });
    }
  }

  _guardar(n) {
    this.lista = this.lista.filter((o) => o !== n);
    this.guardados.push(n);
    n.modo = n.base;
    n.pj.grupo.visible = false;
  }

  _puerta(p, min, max) {
    let mejor = null, dm = max;
    for (const o of this.puertas) { const d = Math.hypot(o.x - p.x, o.z - p.z); if (d > min && d < dm) { dm = d; mejor = o; } }
    return mejor;
  }

  _aSuSitio(n) {
    if (n.ronda) { const p = this._ronda(n); n.pos.x = p.x; n.pos.z = p.z; } else { n.pos.x = n.casa.x; n.pos.z = n.casa.z; n.rumbo = n.casa.giro; }
    n.pos.y = alturaSuelo(n.pos.x, n.pos.z);
  }

  _ronda(n) { // t en [0,4): un lado del rectángulo por cada unidad
    const q = Math.floor(n.t), f = n.t - q, R = n.ronda, X = R[1] - R[0], Z = R[3] - R[2], p = this.punto ??= { x: 0, z: 0 }; // siempre el mismo objeto
    p.x = q === 0 ? R[0] + X * f : q === 1 ? R[1] : q === 2 ? R[1] - X * f : R[0];
    p.z = q === 0 ? R[2] : q === 1 ? R[2] + Z * f : q === 2 ? R[3] : R[3] - Z * f;
    return p;
  }

  /**
   * Pasó algo en (x, z). Cerca, la gente corre o se tira al piso; un poco más allá se queda mirando.
   * tipo: 'tiros' | 'peo' (robo, atropello, golpe).
   */
  asustar(x, z, radio, tipo = 'peo') {
    for (const f of this.oyentes) f(x, z, radio, tipo);
    const r = this.r;
    for (const n of this.lista) {
      if (n.modo === 'caido' || n.modo === 'sale' || n.vuelve > 0) continue;
      const d = Math.hypot(n.pos.x - x, n.pos.z - z);
      if (d > radio * 1.7) continue;
      if (n.firme) { if (tipo === 'tiros' && d < radio && !n.sentado) n.agacha = r.entre(2.5, 5); continue; } // el que atiende no abandona su puesto
      if (d > radio) { if (n.modo === 'camina' || n.modo === 'baila') { n.atento = r.entre(2, 4.5); n.mirada = { x, z }; } continue; }
      if (n.modo === 'baila' && tipo !== 'tiros' && d > radio * 0.6) { n.atento = r.entre(1.5, 3); n.mirada = { x, z }; continue; }
      n.huyeDe = { x, z };
      if (n.modo === 'huye') { n.reloj = Math.max(n.reloj, 3); continue; }
      if (tipo === 'tiros' && d > 5 && r.si(0.35)) { n.modo = 'agacha'; n.reloj = r.entre(1.4, 3); } else { n.modo = 'huye'; n.reloj = r.entre(4, 7); }
    }
  }

  /** Le tocaron corneta: se quita del medio. */
  apartar(n, v) {
    if (n.firme || n.modo === 'caido' || n.modo === 'guion') return;
    const s = Math.sin(v.rumbo), k = Math.cos(v.rumbo), l = (n.pos.x - v.pos.x) * k - (n.pos.z - v.pos.z) * s;
    n.esquiva = 0.7;
    n.ex = (l < 0 ? -k : k) * 3;
    n.ez = (l < 0 ? s : -s) * 3;
  }

  /** ¿Alguien vio lo que pasó en (x,z)? */
  testigos(x, z, colisiones, radio = 24) {
    radio *= this.sigilo ?? 1; // el que va agachado y despacio pasa más discreto
    return this.lista.filter((n) => n.modo !== 'caido' && !(n.vuelve > 0) && Math.hypot(n.pos.x - x, n.pos.z - z) < radio && colisiones.hayVista(n.pos.x, n.pos.z, x, z, 1.5)).length;
  }

  /** Lo que la gente nota sola: una patrulla con sirena o alguien armado. Cada quien mira una vez cada ~24 cuadros. */
  _sentir(n, lejos, { policia, armas, jugador: J }) {
    if (n.firme || !['camina', 'baila'].includes(n.modo)) return;
    if (armas.enMano && lejos < 8 && !J.adentro) {
      const de = { x: J.pos.x, z: J.pos.z };
      if (this._apunta(J, n)) { n.modo = 'rinde'; n.huyeDe = de; return; }
      n.atento = 1.5; n.mirada = de;
      if (this.r.si(0.18)) { n.modo = 'huye'; n.reloj = 4; n.huyeDe = de; }
    } else if (policia.estrellas > 0) {
      const p = policia.patrullas.find((o) => !o.retira && Math.hypot(o.v.pos.x - n.pos.x, o.v.pos.z - n.pos.z) < 20);
      if (p) { n.atento = 1.6; n.mirada = p.v.pos; }
    }
  }

  _apunta(J, n) {
    const dx = n.pos.x - J.pos.x, dz = n.pos.z - J.pos.z, d = Math.hypot(dx, dz) || 1;
    return J.apuntando && d < 10 && (dx * Math.sin(J.rumbo) + dz * Math.cos(J.rumbo)) / d > 0.86;
  }

  /** Camina hacia (x, z) sin meterse en las paredes. Devuelve lo que falta. */
  _ir(n, x, z, vel, dt, colisiones) {
    const dx = x - n.pos.x, dz = z - n.pos.z, d = Math.hypot(dx, dz) || 0.001, v = Math.min(vel, d * 4);
    n.rumbo = dampAngulo(n.rumbo, Math.atan2(dx, dz) + (n.vira > 0 ? n.haciaDonde : 0), 7, dt);
    if (n.vira > 0) { n.vira -= dt; n.pos.x += Math.sin(n.rumbo) * v * dt; n.pos.z += Math.cos(n.rumbo) * v * dt; } else { n.pos.x += (dx / d) * v * dt; n.pos.z += (dz / d) * v * dt; }
    if (d > 0.8) this._pared(n, colisiones);
    n.paso = v;
    return d;
  }

  _pared(n, colisiones) {
    const h = colisiones.circulo(n.pos.x, n.pos.z, 0.3);
    if (!h) return;
    n.pos.x += h.nx * h.pen;
    n.pos.z += h.nz * h.pen;
    if (!(n.vira > 0)) { n.vira = 0.9; n.haciaDonde = Math.sin(n.rumbo) * h.nz - Math.cos(n.rumbo) * h.nx > 0 ? -1.35 : 1.35; } // sigue pegado a la pared
  }

  actualizar(dt, mundo) {
    const { vehiculos, colisiones, jugador } = mundo, turno = this.cuadro++, R = this.rapidos;
    this.tiempo += dt;
    R.length = 0;
    for (const v of vehiculos.lista) if (!v.quieto && v.rapidez > 3.5) R.push(v); // los únicos que pueden atropellar
    let sobra = null;
    for (const n of this.lista) {
      const jx = n.pos.x - jugador.pos.x, jz = n.pos.z - jugador.pos.z, lejos = Math.sqrt(jx * jx + jz * jz);
      n.pj.grupo.visible = lejos < this.ver && !detras(n.pos.x, n.pos.z, 9); // el que queda a la espalda ni se dibuja ni mueve los brazos
      if (lejos > this.ver + 15 && n.modo === 'camina' && (turno + n.id) % (lejos > 110 ? 10 : 5)) { n.lento = (n.lento ?? 0) + dt; continue; } // fuera de la vista se mueve a saltos
      const paso = dt + (n.lento ?? 0);
      n.lento = 0;
      if ((turno + n.id) % 24 === 0) this._sentir(n, lejos, mundo);
      n.atento -= dt;
      n.agacha -= dt;
      n.paso = 0;
      const mira = n.atento > 0 && n.mirada;
      if (mira && (n.modo === 'camina' || n.modo === 'baila')) n.rumbo = dampAngulo(n.rumbo, Math.atan2(n.mirada.x - n.pos.x, n.mirada.z - n.pos.z), 6, dt);
      if (n.modo === 'guion') { if (n.agacha <= 0) n.guion(dt, n, mundo); }
      else if (n.modo === 'camina') { if (!mira) this._pasear(n, paso, colisiones, lejos); }
      else if (n.modo === 'huye') {
        n.reloj -= dt;
        n.paso = 5.2;
        const a = Math.atan2(n.pos.x - n.huyeDe.x, n.pos.z - n.huyeDe.z) + (n.vira > 0 ? n.haciaDonde : 0);
        n.vira = (n.vira ?? 0) - dt;
        n.rumbo = dampAngulo(n.rumbo, a, 6, dt);
        n.pos.x += Math.sin(n.rumbo) * n.paso * dt;
        n.pos.z += Math.cos(n.rumbo) * n.paso * dt;
        this._pared(n, colisiones);
        if (n.reloj <= 0) { n.modo = n.base === 'parado' || n.base === 'camina' ? n.base : 'regresa'; n.reloj = n.modo === 'regresa' ? VUELVE : 0; }
      } else if (n.modo === 'agacha') { if ((n.reloj -= dt) <= 0) { n.modo = 'huye'; n.reloj = this.r.entre(3, 5); } }
      else if (n.modo === 'rinde') {
        n.rumbo = dampAngulo(n.rumbo, Math.atan2(jugador.pos.x - n.pos.x, jugador.pos.z - n.pos.z), 8, dt);
        if (n.robado || !this._apunta(jugador, n)) { n.modo = 'huye'; n.reloj = 5; n.huyeDe = { x: jugador.pos.x, z: jugador.pos.z }; }
      } else if (n.modo === 'regresa') {
        if (n.fiesta?.susto > 0) n.rumbo = dampAngulo(n.rumbo, Math.atan2(n.casa.x - n.pos.x, n.casa.z - n.pos.z), 5, dt); // espera a que se calme
        else {
          n.reloj -= dt;
          const d = this._ir(n, n.casa.x, n.casa.z, 2, dt, colisiones);
          if (d < 0.2 || (n.reloj <= 0 && (lejos > 30 || n.reloj < -10))) { n.modo = n.base; n.pos.x = n.casa.x; n.pos.z = n.casa.z; n.rumbo = n.casa.giro; n.reloj = 0; }
        }
      } else if (n.modo === 'sale') {
        n.reloj -= dt;
        if (this._ir(n, n.meta.x, n.meta.z, 1.6, dt, colisiones) < 0.9 || (n.reloj <= 0 && lejos > 25) || n.reloj < -20) { sobra = n; continue; }
      } else if (n.modo === 'parado' && (n.reloj -= dt) < -25 && lejos > 40) { sobra = n; continue; } // el chofer al que bajaron ya se fue
      else if (n.modo === 'caido') {
        n.reloj -= dt;
        n.vx *= 1 - 3 * dt;
        n.vz *= 1 - 3 * dt;
        n.pos.x += n.vx * dt;
        n.pos.z += n.vz * dt;
        this._pared(n, colisiones);
        if (n.reloj <= 0) { n.modo = 'huye'; n.reloj = 3; n.huyeDe = { x: n.pos.x - n.vx, z: n.pos.z - n.vz + 0.1 }; }
      }
      if (n.esquiva > 0) { n.esquiva -= dt; n.pos.x += n.ex * dt; n.pos.z += n.ez * dt; n.paso = 3; }

      if (n.modo !== 'caido' && !(n.vuelve > 0)) for (const v of R) {
        const ex = n.pos.x - v.pos.x, ez = n.pos.z - v.pos.z, cerca = Math.abs(ex) + Math.abs(ez);
        if (cerca > 14) continue;
        if (cerca > 6) { // lo ve venir y brinca a un lado, si le da tiempo
          if (!(n.esquiva > 0) && n.modo === 'camina' && ex * v.vel.x + ez * v.vel.z > 0 && Math.abs(ex * v.vel.z - ez * v.vel.x) / v.rapidez < v.esp.radio + 0.7) this.apartar(n, v);
          continue;
        }
        if (v.distancia(n.pos.x, n.pos.z) > 0.15) continue;
        n.modo = 'caido';
        n.reloj = 3;
        n.vx = v.vel.x * 0.8;
        n.vz = v.vel.z * 0.8;
        mundo.alAtropellar(v, n);
        break;
      }

      if (!(n.vuelve > 0)) n.pos.y = alturaSuelo(n.pos.x, n.pos.z);
      if (!n.pj.grupo.visible) continue;
      const E = n.pj.malla.skeleton;
      E.fijo = lejos > 24; // de lejos, cuerpo y posición se mueven juntos cada `salto` cuadros
      n.debe += dt;
      if (E.fijo && (turno + n.id) % this.salto) continue;
      E.sucio = true;
      n.pj.grupo.position.set(n.pos.x, n.pos.y, n.pos.z);
      n.pj.grupo.rotation.y = n.rumbo;
      const d = Math.min(0.1, n.debe);
      n.debe = 0;
      this._posar(n, d, mira);
    }
    if (sobra) { if (sobra.modo === 'sale') this._guardar(sobra); else this._quitar(sobra); }
  }

  _posar(n, d, mira) {
    const { pj } = n;
    if (n.modo === 'caido') pj.caido(d);
    else if (n.modo === 'agacha' || (n.agacha > 0 && n.modo === 'guion')) pj.agacharse(d, 0);
    else if (n.modo === 'rinde') pj.gesto(d, 'rendirse', 0.5);
    else if (n.saluda > 0) { n.saluda -= d; pj.gesto(d, 'saludar', 1 - Math.max(0, n.saluda) / 1.3); }
    else if (n.modo === 'guion') { if (n.pose) n.pose(d, n); else pj.caminar(d, n.anda ?? 0); }
    else if (n.modo === 'baila' && !mira) { pj.cuerpo.rotation.x = 0; pj.bailar(d, n.fiesta?.compas ?? 0, n.estilo); }
    else pj.caminar(d, n.paso);
  }

  _pasear(n, dt, colisiones, lejos) {
    n.reloj -= dt;
    if (n.reloj < -8 && this.r.si(0.1 * dt)) n.reloj = this.r.entre(1.5, 5); // se para un rato
    if (n.reloj > 0) return;
    const { x, z } = this._ronda(n), d = Math.hypot(x - n.pos.x, z - n.pos.z), lado = Math.floor(n.t) % 2 ? n.ronda[3] - n.ronda[2] : n.ronda[1] - n.ronda[0];
    if (d < 0.8) n.t = (n.t + (n.sentido * n.vel * dt * 1.15) / lado + 4) % 4;
    if (d > 3) { // venía huyendo: vuelve a su acera por la calle, no a través de las casas
      n.perdido = (n.perdido ?? 0) + dt;
      if (n.perdido > 10 && lejos > 35) { this._aSuSitio(n); n.perdido = 0; return; }
      this._ir(n, x, z, n.vel * 1.3, dt, colisiones);
      return;
    }
    n.perdido = 0;
    if (d < 0.05) return;
    n.paso = Math.min(n.vel, d * 4);
    n.rumbo = dampAngulo(n.rumbo, Math.atan2(x - n.pos.x, z - n.pos.z), 7, dt);
    n.pos.x += ((x - n.pos.x) / d) * n.paso * dt;
    n.pos.z += ((z - n.pos.z) / d) * n.paso * dt;
  }
}
