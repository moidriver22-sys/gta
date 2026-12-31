import { crearAzar, clamp, angulo } from './utils.js';
import { CATALOGO } from './vehicles.js';
import { NODOS, ANGOSTOS, REDUCTORES, superficieEn } from './map.js';
import { vecino, oficial, CAMISAS } from './characters.js';

const CARRIL = 2.5;
const COMUNES = ['aveo', 'pickup', 'corolla', 'bera', 'buseta', 'ek', 'aveo', 'reparto', 'klr', 'corolla', 'pickup', 'suv', 'bera', 'van', 'lanos'];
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

/** Carros, motos, bicis y autobuses que circulan por su derecha, cada chofer con su genio. */
export class Trafico {
  constructor(vehiculos, n = 7) {
    this.r = crearAzar(404);
    this.vehiculos = vehiculos;
    this.lista = [];
    this.cupo = n;
    this.turno = 0;
    for (let i = 0; i < n; i++) this.agregar(COMUNES[i % COMUNES.length], { x: 0, z: 0 }, i ? 25 : 40);
  }

  /** red: esquinas por las que tiene permitido andar (autobuses y aseo van solo por las calles principales). */
  agregar(modelo, lejosDe, min, red = null) {
    const r = this.r, esquinas = red ? ESQUINAS.filter((n) => red.includes(n.id)) : ESQUINAS;
    for (let k = 0; k < 40; k++) {
      const a = r.de(esquinas), b = r.de(this._salidas(a, red));
      const [x, z, rumbo] = this._carril(a, b, r.entre(0.35, 0.65));
      if (Math.hypot(x - lejosDe.x, z - lejosDe.z) < min || !this.vehiculos.libre(x, z, 7)) continue;
      const v = this.vehiculos.crear(modelo, x, z, rumbo, Math.floor(r() * CATALOGO[modelo].variantes.length)), bici = modelo === 'bici';
      const ley = modelo.startsWith('patrull') || modelo === 'motopoli';
      v.conductor = ley ? 'policia' : 'npc';
      if (v.esMoto) v.sentar(ley ? oficial(r, true) : vecino(r, { casco: r.si(0.4) ? r.de(CAMISAS) : null, falda: false }));
      const t = {
        v, a, b, red, ley, bici, espera: 0, ignora: 0, atasco: 0, reversa: 0, pausa: 0, para: 0, susto: 0, abre: 0, orilla: 0, trancas: 0, turno: this.turno++,
        vel: bici ? r.entre(3.6, 4.6) : v.esp.puntos ? r.entre(6, 7) : r.entre(7, 9.5),
        lado: bici ? 1.25 : v.esMoto ? r.entre(-0.2, 0.9) : r.entre(-0.1, 0.25), // cuánto se pega a la derecha
        genio: r.entre(0.6, 1.5), // el impaciente toca corneta antes y se pega más
      };
      v.trafico = t;
      this.lista.push(t);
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

  /** ¿Esto va delante y más cerca que lo ya visto? Lo anota en `this.f`, sin crear nada. */
  _mide(x, z, ancho, r, o) {
    const F = this.f, ex = x - F.x, ez = z - F.z, f = ex * F.s + ez * F.k;
    if (f < 0.5 || f > F.ve || Math.abs(ex * F.k - ez * F.s) > ancho || f - r >= F.hueco) return;
    F.hueco = f - r; F.quien = o;
  }

  soltar(v) { v.trafico = null; this.lista = this.lista.filter((t) => t.v !== v); }

  /** Deja `n` de los que cumplen `cual`: quita los más lejanos, o devuelve cuántos faltan. `min`: a menos de eso no se quita ninguno. */
  recortar(n, foco, cual, min = 0) {
    const lejos = (t) => Math.hypot(t.v.pos.x - foco.x, t.v.pos.z - foco.z);
    const L = this.lista.filter(cual).sort((a, b) => lejos(b) - lejos(a));
    while (L.length > n && lejos(L[0]) >= min) { const { v } = L.shift(); this.soltar(v); this.vehiculos.quitar(v); }
    return Math.max(0, n - L.length);
  }

  /** Cuántos carros y motos particulares caben con la calidad elegida. */
  limitar(n, foco) { this.cupo = n; this.ajustar(this.flujo ?? 1, foco, true); }

  /** flujo (0..1): qué tan movida está la calle a esta hora. Nadie aparece ni desaparece cerca del jugador. */
  ajustar(flujo, foco, ya = false) {
    this.flujo = flujo;
    const n = Math.max(1, Math.round(this.cupo * flujo)), faltan = this.recortar(n, foco, (t) => !t.red && COMUNES.includes(t.v.modelo), ya ? 0 : 75);
    for (let i = 0; i < (ya ? faltan : Math.min(1, faltan)); i++) this.agregar(COMUNES[this.turno % COMUNES.length], foco, ya ? 45 : 75);
  }

  /** Un problema en (x, z): el que lo tiene de frente frena o da la vuelta; el que ya pasó, mete la pata. */
  asustar(x, z, radio, tipo, mundo) {
    if (tipo !== 'tiros') return;
    for (const t of this.lista) {
      const p = t.v.pos, ex = x - p.x, ez = z - p.z, d = Math.hypot(ex, ez);
      if (t.ley || d > radio * 1.15) continue;
      const frente = (ex * Math.sin(t.v.rumbo) + ez * Math.cos(t.v.rumbo)) / (d || 1) > 0.35 && d > 5;
      if (frente && t.susto <= 0) {
        if (t.v.esMoto) { [t.a, t.b] = [t.b, t.a]; t.para = 0.5; } else { t.para = this.r.entre(1.6, 3); t.reversa = Math.max(t.reversa, 0.9); }
        if (this.r.si(0.4)) mundo.audio.corneta(p, t.v.esMoto);
      }
      t.susto = this.r.entre(6, 9);
    }
  }

  /** Le dieron un golpe: se para a reclamar, y si fue duro arranca asustado. */
  chocar(v, fuerza, mundo) {
    const t = v.trafico;
    if (!t || t.ley || t.reclamo > 0) return;
    t.reclamo = 5;
    mundo.audio.corneta(v.pos, v.esMoto);
    if (fuerza > 9) { t.susto = 5; t.para = 0.6; } else t.para = this.r.entre(1.4, 2.6);
    if (v.golpeA?.conductor === 'jugador') mundo.voces.vecino('chofer', v.pos, v.modelo === 'bici' ? 'Ciclista' : 'Chofer');
  }

  /** Cuánto se abre hacia el centro para pasar lo que esté parado (o muy lento) sobre su carril. */
  _rodear(t, dx, dz, cx, cz) {
    const { v } = t;
    let abre = 0, contra = false;
    for (const o of this.vehiculos.lista) {
      if (o === v || Math.abs(o.pos.x - v.pos.x) + Math.abs(o.pos.z - v.pos.z) > 44) continue;
      const u = o.trafico, frente = (o.pos.x - v.pos.x) * dx + (o.pos.z - v.pos.z) * dz;
      if (o.conductor && frente > -3 && frente < 36 && Math.cos(o.rumbo - v.rumbo) < -0.5 && o.rapidez > 1) contra = true;
      if (o.conductor && !(u && (u.pausa > 1.2 || (u.bici && !t.bici)))) continue; // el que viene rodando normal se sigue, no se rebasa
      if (Math.abs(frente) > 24) continue;
      for (const q of o.circulos) {
        const ox = o.pos.x + Math.sin(o.rumbo) * q, oz = o.pos.z + Math.cos(o.rumbo) * q;
        const f = (ox - v.pos.x) * dx + (oz - v.pos.z) * dz, l = (ox - cx) * dz - (oz - cz) * dx, hueco = o.esp.radio + v.esp.radio + 0.45; // l: cuánto está hacia el centro
        if (f > -v.esp.largo / 2 - 1.5 && f < 15 && Math.abs(l) < hueco && l + hueco < 5.4) abre = Math.max(abre, l + hueco);
      }
    }
    return abre > 1.9 && contra && t.abre < 1.2 ? 0 : abre; // si viene alguien de frente, espera su turno
  }

  actualizar(dtCuadro, mundo) {
    const { jugador, npcs, policia, armas } = mundo;
    this.cuadro = (this.cuadro ?? 0) + 1;
    if (this.cuadro % 120 === 0) this.acercar(jugador.pos);
    const F = this.f ??= { x: 0, z: 0, s: 0, k: 0, ve: 0, hueco: 0, quien: null };
    for (const t of this.lista) {
      const { v } = t, c = v.ctrl, lejos = Math.abs(v.pos.x - jugador.pos.x) + Math.abs(v.pos.z - jugador.pos.z);
      // El chofer lejano decide cada varios cuadros; mientras, su carro sigue rodando con lo último que decidió
      const cada = lejos > 130 ? 4 : lejos > 70 ? 2 : 1;
      t.debe = (t.debe ?? 0) + dtCuadro;
      if ((this.cuadro + t.turno) % cada) continue;
      const dt = t.debe;
      t.debe = 0;
      const dx = Math.sign(t.b.x - t.a.x), dz = Math.sign(t.b.z - t.a.z), tramo = Math.abs(t.b.x - t.a.x) + Math.abs(t.b.z - t.a.z);
      const falta = (t.b.x - v.pos.x) * dx + (t.b.z - v.pos.z) * dz; // metros hasta el cruce
      t.susto -= dt; t.reclamo = (t.reclamo ?? 0) - dt;
      if (falta < 7.5) {
        const op = this._salidas(t.b, t.red).filter((n) => n !== t.a);
        t.a = t.b;
        t.b = this.r.de(op);
        continue;
      }
      // Apunta unos metros adelante sobre su carril
      const cx = t.b.x - dz * CARRIL, cz = t.b.z + dx * CARRIL, avance = Math.max(0, Math.max(4, falta - 7));
      const px = cx - dx * avance, pz = cz - dz * avance;
      const s = Math.sin(v.rumbo), k = Math.cos(v.rumbo), rap = v.rapidez, desfase = (t.vez = (t.vez ?? t.turno) + cada) % 8 < cada;
      if (desfase) { // lo que cambia despacio se mira cada tantos cuadros
        t.rodeo = this._rodear(t, dx, dz, cx, cz);
        t.pita = !t.ley && policia.estrellas > 0 && policia.patrullas.some((p) => !p.retira && Math.hypot(p.v.pos.x - v.pos.x, p.v.pos.z - v.pos.z) < 30);
        t.piso = superficieEn(v.pos.x, v.pos.z) === 'tierra' ? 0.72 : 1;
        t.tope = REDUCTORES.some(([x, z]) => { const f = (x - v.pos.x) * s + (z - v.pos.z) * k; return f > -2 && f < 11 && Math.abs((x - v.pos.x) * k - (z - v.pos.z) * s) < 6; });
        if (armas.enMano && jugador.apuntando && !t.ley && t.susto <= 0) { // lo están apuntando
          const ex = v.pos.x - jugador.pos.x, ez = v.pos.z - jugador.pos.z, d = Math.hypot(ex, ez);
          if (d < 16 && (ex * Math.sin(jugador.rumbo) + ez * Math.cos(jugador.rumbo)) / d > 0.94) { t.susto = 6; if ((-ex * s - ez * k) / d > 0.4) t.reversa = 1.4; }
        }
      }
      t.abre += ((t.rodeo ?? 0) - t.abre) * Math.min(1, dt * 3);
      t.orilla += ((t.pita ? (v.esMoto ? 1.1 : 0.7) : 0) - t.orilla) * Math.min(1, dt * 2);
      const corre = t.abre - (t.abre > 0.3 ? 0 : t.lado + t.orilla);

      // Velocidad que quiere: genio, piso, cruce, policía acostado, sirenas o susto
      let meta = t.vel * (t.piso ?? 1) * (0.9 + (t.genio - 0.6) * 0.18);
      if (t.susto > 0) meta = Math.min(v.esp.vmax * 0.8, meta * 1.7); else if (t.pita) meta = 2.4;
      if (t.tope && !v.esMoto) meta = Math.min(meta, 4.2);
      if (t.abre > 0.4) meta = Math.min(5, meta); else if (falta < 15 || falta > tramo - 8) meta = Math.min(t.susto > 0 ? 6.5 : 5, meta);

      if (t.pausa > 0 || t.para > 0) { // parada de autobús, recogiendo basura o reclamando un golpe
        conducirHacia(v, px + dz * corre, pz - dx * corre, 0);
        t.pausa -= dt; t.para -= dt;
        c.gas = rap > 0.4 ? -1 : 0;
        c.mano = rap <= 0.4;
        t.atasco = 0;
        continue;
      }

      // Lo que lleva adelante: se le acerca suave, a su misma velocidad
      const ancho = v.esMoto ? 1.05 : 1.45;
      F.x = v.pos.x; F.z = v.pos.z; F.s = s; F.k = k; F.ve = 5 + rap * 1.5 + v.esp.largo / 2; F.hueco = Infinity; F.quien = null;
      for (const o of mundo.vehiculos.lista) {
        if (o === v || Math.abs(o.pos.x - v.pos.x) + Math.abs(o.pos.z - v.pos.z) > 30) continue;
        const so = Math.sin(o.rumbo), ko = Math.cos(o.rumbo);
        for (const q of o.circulos) this._mide(o.pos.x + so * q, o.pos.z + ko * q, ancho, o.esp.radio, o);
      }
      if (!jugador.enVehiculo && lejos < 40) this._mide(jugador.pos.x, jugador.pos.z, ancho, 0.35, jugador);
      if (lejos < 150) for (const n of npcs.lista) if (Math.abs(n.pos.x - F.x) + Math.abs(n.pos.z - F.z) < 20) this._mide(n.pos.x, n.pos.z, ancho - 0.15, 0.35, n);
      const { quien } = F;
      let { hueco } = F, lider = 0;
      t.ignora -= dt;
      const carro = quien?.esp ? quien : null;
      if (quien && t.ignora <= 0) {
        hueco -= v.esp.largo / 2;
        lider = carro ? Math.max(0, carro.vel.x * s + carro.vel.z * k) : 0;
        meta = Math.min(meta, Math.max(0, (hueco - 1.5 - 0.6 / t.genio) * 0.9 + lider * 0.95));
        if (meta < 0.3 && rap < 0.5) {
          const antes = t.espera;
          t.espera += dt * t.genio;
          const cruza = carro && Math.cos(carro.rumbo - v.rumbo) < 0.6;
          if (cruza && carro.trafico && v.id < carro.id && t.espera > 0.8) { t.espera = 0; t.ignora = 1.6; } // en un cruce, uno de los dos arranca
          if (antes < 2.6 && t.espera >= 2.6) { mundo.audio.corneta(v.pos, v.esMoto); if (quien.pj && quien !== jugador) npcs.apartar(quien, v); }
          if (t.espera > (carro && !cruza ? 9 : 5)) { t.espera = 0; t.ignora = 1.6; }
        }
      } else if (!quien) t.espera = 0;

      const d = conducirHacia(v, px + dz * corre, pz - dx * corre, meta);
      c.mano = false;
      if (meta < 0.3) { c.gas = rap > 0.4 ? -1 : 0; c.mano = rap <= 0.4; } else if (rap > meta + 1.2 && quien) c.gas = -1;

      // Trabado: retrocede girando; si ni así, aparece en otra calle lejos del jugador
      t.reversa -= dt;
      if (rap < 0.6) t.atasco += dt * (carro?.trafico ? 0.4 : 1); else t.atasco = Math.max(0, t.atasco - dt * 2);
      if (t.atasco > 5 && t.reversa <= 0) { t.reversa = this.r.entre(0.9, 1.5); t.atasco = 0; t.trancas++; }
      if (rap > 2.5 && t.reversa <= 0) t.trancas = Math.max(0, t.trancas - dt * 0.3);
      if (t.reversa > 0) { c.mano = false; c.gas = -1; c.giro = -Math.sign(d) * (t.trancas > 1 && t.turno % 2 ? -1 : 1); }
      if (t.trancas > 1.5 && Math.hypot(v.pos.x - jugador.pos.x, v.pos.z - jugador.pos.z) > 45) this._otraCalle(t, jugador.pos);
    }
  }

  /** El barrio es largo: el particular que quedó muy lejos sale por una calle más cercana, siempre donde no se le ve aparecer. */
  acercar(foco) {
    const t = this.lista.find((o) => !o.red && !o.ley && COMUNES.includes(o.v.modelo) && Math.hypot(o.v.pos.x - foco.x, o.v.pos.z - foco.z) > 185);
    if (t) this._otraCalle(t, foco, 100, 170);
  }

  _otraCalle(t, foco, min = 60, max = Infinity) {
    const { v } = t;
    for (let q = 0; q < 20; q++) {
      const a = this.r.de(t.red ? ESQUINAS.filter((n) => t.red.includes(n.id)) : ESQUINAS), b = this.r.de(this._salidas(a, t.red)), [x, z, h] = this._carril(a, b, 0.5);
      const d = Math.hypot(x - foco.x, z - foco.z);
      if (d < min || d > max || !this.vehiculos.libre(x, z, 7)) continue;
      Object.assign(t, { a, b, atasco: 0, espera: 0, trancas: 0, reversa: 0, abre: 0 });
      v.pos.set(x, 0, z);
      v.vel.set(0, 0, 0);
      v.rumbo = h;
      return;
    }
  }
}
