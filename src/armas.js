import * as THREE from 'three';
import { angulo, clamp } from './utils.js';
import { ARSENAL, ORDEN, danoA } from './arsenal.js';
import { primerBlanco } from './tiros.js';

const TRAZAS = 4; // perdigones que se dibujan de cada cartucho

/** Las armas del jugador: conseguirlas, sacarlas (Q), cambiarlas (rueda o 4-8), apuntar (clic derecho), disparar (clic) y recargar (R). A pie y desde el vehículo. */
export class Armas {
  constructor(jugador, camara) {
    this.jugador = jugador;
    this.camara = camara;
    this.quitar();
    this._o = new THREE.Vector3();
    this._d = new THREE.Vector3();
    this._b = { x: 0, y: 0, z: 0 };
  }

  quitar() { Object.assign(this, { mias: {}, cual: null, enMano: false, espera: 0, recarga: 0, mostrada: 0, visto: 0, ultimo: 99, cruda: 0 }); this.jugador.apuntando = false; this.jugador.pj.armar(null); }

  get tiene() { return this.cual !== null; }
  get esp() { return ARSENAL[this.cual] ?? ARSENAL.glock; }
  get balas() { return this.mias[this.cual]?.balas ?? 0; }
  get reserva() { return this.mias[this.cual]?.reserva ?? 0; }
  /** Las que tengo, en orden. */
  get lista() { return ORDEN.filter((k) => this.mias[k]); }

  /** Entra un arma con su caja de balas, o solo la caja si ya la tenía. */
  dar(k = 'glock', balas = ARSENAL[k].caja) {
    const m = this.mias[k] ??= { balas: ARSENAL[k].cargador, reserva: 0 };
    m.reserva = Math.min(999, m.reserva + balas);
    this.cual ??= k;
  }

  /** Balas sueltas para la que lleve puesta: las que deja un rival en el piso. */
  municion(f = 0.5) { if (this.tiene) this.mias[this.cual].reserva = Math.min(999, this.reserva + Math.round(this.esp.caja * f)); return this.tiene; }

  guardar() { this.enMano = false; this.recarga = 0; this.jugador.apuntando = false; this.jugador.pj.armar(null); this.jugador.pj.tiro = null; }

  /** ¿Se puede usar aquí? Al volante y en moto, solo las de una mano. */
  sirve(k) { const J = this.jugador, v = J.vehiculo; return !v || ARSENAL[k].mano || (!J.maneja && !v.esMoto); }

  _sacar(k, mundo) {
    this.cual = k;
    this.jugador.llevaArma = ORDEN.indexOf(k);
    this.enMano = true;
    this.mostrada = this.recarga = 0;
    this.espera = 0.18;
    this.jugador.pj.armar(ARSENAL[k].malla);
    mundo.audio.arma('sacar');
  }

  alternar(mundo) {
    const { ui, audio } = mundo;
    if (this.enMano) { this.guardar(); audio.arma('guardar'); return undefined; }
    if (!this.tiene) return ui.aviso('No tienes hierro: habla con El Catire en el terreno');
    if (this.jugador.adentro) return ui.aviso('En casa ajena no, chamo');
    const k = this.sirve(this.cual) ? this.cual : this.lista.find((q) => this.sirve(q));
    if (!k) return ui.aviso(`${this.esp.nombre}: hacen falta las dos manos`);
    this._sacar(k, mundo);
    return undefined;
  }

  /** Pasa a la siguiente (o la anterior). vacia: después de la última viene la mano libre, para jugar con un solo botón. */
  rotar(mundo, paso = 1, vacia = false) {
    if (!this.tiene || this.jugador.adentro) return this.alternar(mundo);
    const L = this.lista.filter((k) => this.sirve(k));
    if (!L.length || !this.enMano) return this.alternar(mundo);
    const i = L.indexOf(this.cual) + paso;
    if (vacia && i >= L.length) return this.alternar(mundo);
    const k = L[(i + L.length) % L.length];
    if (k === this.cual) return undefined;
    this._sacar(k, mundo);
    if (!vacia) mundo.ui.aviso(`${ARSENAL[k].nombre} · ${this.balas} / ${this.reserva}`);
    return undefined;
  }

  recargar(mundo) {
    if (this.recarga > 0 || this.balas >= this.esp.cargador) return;
    if (!this.reserva) { mundo.ui.aviso(`${this.esp.nombre} sin balas: cómprale a El Catire`); return; }
    this.recarga = this.esp.recarga;
    this.jugador.gesto('recargar', this.esp.recarga, false);
    mundo.audio.arma('recarga', this.cual);
  }

  actualizar(dt, entrada, mundo) {
    const J = this.jugador, v = J.vehiculo;
    this.espera -= dt;
    this.mostrada += dt;
    this.ultimo += dt;
    this.cruda = Math.max(0, this.cruda - dt * 3);
    if (entrada.pulsada('KeyQ')) this.alternar(mundo);
    if (entrada.pulsada('Rueda')) this.rotar(mundo, 1);
    if (entrada.pulsada('RuedaAtras')) this.rotar(mundo, -1);
    if (entrada.pulsada('Cambiar')) this.rotar(mundo, 1, true);
    for (let i = 0; i < ORDEN.length; i++) if (entrada.pulsada(`Digit${i + 4}`)) {
      const k = ORDEN[i];
      if (!this.mias[k]) mundo.ui.aviso(`No tienes ${ARSENAL[k].la}`);
      else if (!this.sirve(k)) mundo.ui.aviso(`${ARSENAL[k].nombre}: hacen falta las dos manos`);
      else if (!J.adentro && !(this.enMano && this.cual === k)) this._sacar(k, mundo);
    }
    if (this.enMano && J.adentro) this.guardar();
    if (this.enMano && !this.sirve(this.cual)) { const k = this.lista.find((q) => this.sirve(q)); if (k) this._sacar(k, mundo); else this.guardar(); } // se montó con una larga
    if (!this.enMano) return;
    const m = this.mias[this.cual], e = this.esp;
    if (this.recarga > 0 && (this.recarga -= dt) <= 0) {
      const n = Math.min(e.cargador - m.balas, m.reserva);
      m.balas += n;
      m.reserva -= n;
    }
    J.apuntando = this.recarga <= 0 && (entrada.boton[2] || (this.espera > -1.2 && this.ultimo < 3) || (!v && J.apuntando && this.mostrada < 0.9));
    J.pj.tiro = v && J.apuntando ? angulo(this.camara.yaw - v.rumbo) : null;
    if (entrada.pulsada('KeyR') && !J.maneja) this.recargar(mundo); // al volante la R provoca: ahí se recarga sola al vaciarse
    if ((entrada.pulsada('Clic') || (e.auto && entrada.tecla('Clic'))) && this.espera <= 0 && this.recarga <= 0) {
      if (m.balas > 0) this._disparar(mundo); else if (entrada.pulsada('Clic') || m.reserva) { this.espera = 0.3; if (!m.reserva) mundo.audio.arma('seco'); this.recargar(mundo); }
    }
    // Andar con el hierro en la mano frente a la policía es un problema
    this.visto -= dt;
    if (this.visto <= 0) { this.visto = 0.5; if (mundo.policia.estrellas < 2 && !J.poli) mundo.policia.sospechar(v ? 0.12 : 0.24, '¡Te vieron armado!', mundo); }
  }

  _disparar(mundo) {
    const J = this.jugador, cam = this.camara.cam, v = J.vehiculo, e = this.esp, { efectos, audio, npcs, multi } = mundo;
    this.espera = e.cadencia;
    this.ultimo = 0;
    this.mias[this.cual].balas--;
    J.apuntando = true;
    if (!v) J.rumbo = this.camara.yaw;
    cam.updateMatrixWorld();
    // Moverse, ir en carro y vaciar el cargador de un golpe abren la mira
    const o = this._o.setFromMatrixPosition(cam.matrixWorld), abre = e.abre * (1 + this.cruda * 0.5) + (v ? Math.min(0.03, v.rapidez * 0.0012) * (J.maneja ? 1.5 : 1) : J.rapidez > 1 ? 0.013 : 0) + J.efecto.mareo * 0.05;
    this.cruda = Math.min(4, this.cruda + (e.auto ? 0.45 : 0.3));
    let mx, my, mz;
    if (v) { const b = v.boca(J.asiento, this.camara.yaw, this._b); mx = b.x; my = b.y; mz = b.z; } else {
      const s = Math.sin(J.rumbo), c = Math.cos(J.rumbo);
      mx = J.pos.x + s * 0.78 - c * 0.12; my = J.pos.y + (J.agachado ? 1.02 : 1.42); mz = J.pos.z + c * 0.78 + s * 0.12;
      efectos.emitir(mx - s * 0.2, my, mz - c * 0.2, { vx: -c * 1.6, vz: s * 1.6, vy: 1.8, tam: 0.025, crece: 0, vida: 0.7, caos: 0.4, gravedad: 9, color: 0xd9a33a }); // casquillo
    }
    const golpes = new Map(); // a quién y cuánto: un cartucho cuenta como un solo tiro
    let fin = null;
    for (let i = 0; i < e.balas; i++) {
      const d = cam.getWorldDirection(this._d);
      if (mundo.ui.tactil) this._ayuda(o, d, e, mundo);
      d.x += (Math.random() - 0.5) * 2 * abre; d.y += (Math.random() - 0.5) * 2 * abre; d.z += (Math.random() - 0.5) * 2 * abre;
      d.normalize();
      const { t, que } = primerBlanco(o, d, e.alcance, this.camara.dist * 0.9, mundo, v), bx = o.x + d.x * t, by = o.y + d.y * t, bz = o.z + d.z * t;
      if (i < TRAZAS) efectos.disparo(mx, my, mz, bx, by, bz, i === 0);
      fin ??= [bx, by, bz];
      if (que?.tipo === 'pared') { if (i < TRAZAS) efectos.impacto(bx, by, bz); if (!i) audio.impacto({ x: bx, z: bz }, 'pared'); continue; }
      if (!que) continue;
      const k = que.q ?? que.n ?? que.v ?? que.r, g = golpes.get(k) ?? { que, dano: 0, bx, by, bz, dx: d.x, dz: d.z };
      g.dano += danoA(e, t);
      golpes.set(k, g);
    }
    audio.disparo(J.pos, this.cual, true);
    this.camara.pitch = clamp(this.camara.pitch - e.patada, -0.18, 1.2);
    this.camara.sacudida = Math.max(this.camara.sacudida, 0.1 + e.patada * 3);
    npcs.asustar(J.pos.x, J.pos.z, e.auto || e.balas > 1 ? 38 : 32, 'tiros');
    let aQuien = null;
    for (const g of golpes.values()) { this._pego(g, mundo); if (g.que.tipo === 'jugador') aQuien = g; }
    multi.tiro(ORDEN.indexOf(this.cual), mx, my, mz, ...fin, aQuien?.dano ?? 0, aQuien?.que.r ?? null);
    this._sePudre(golpes, mundo);
  }

  /** Con los dedos: si un rival o un oficial que te busca está casi en la mira (unos 6°), el tiro se corrige hacia él. */
  _ayuda(o, d, e, { rivales, policia, colisiones, jugador: J }) {
    let mejor = null, m = 0.994;
    const ver = (q, alto) => {
      const x = q.pos.x - o.x, y = q.pos.y + alto - o.y, z = q.pos.z - o.z, l = Math.hypot(x, y, z), c = (x * d.x + y * d.y + z * d.z) / l;
      if (c > m && l < e.alcance && colisiones.hayVista(J.pos.x, J.pos.z, q.pos.x, q.pos.z, 1.1)) { m = c; mejor = q; this.alto = alto; }
    };
    for (const q of rivales.lista) if (!q.pana && q.vida > 0) ver(q, q.agachado ? 0.8 : 1.15);
    if (policia.conmigo) for (const p of policia.patrullas) if (p.aPie) for (const q of p.oficiales) if (q.caido <= 0) ver(q, 1.15);
    if (mejor) d.set(mejor.pos.x - o.x, mejor.pos.y + this.alto - o.y, mejor.pos.z - o.z).normalize();
  }

  /** Lo que le pasa a lo que recibió el tiro. */
  _pego({ que, dano, bx, by, bz, dx, dz }, mundo) {
    const { efectos, audio, policia, ui, rivales } = mundo, en = { x: bx, z: bz };
    if (que.tipo === 'vehiculo') {
      const ley = que.v.conductor === 'policia';
      policia.balear(que.v, dano * (ley ? 0.42 : 0.35), mundo);
      efectos.chispas(bx, by, bz, 5);
      audio.impacto(en, 'lata');
      return;
    }
    if (que.tipo === 'jugador') { if (que.v) efectos.chispas(bx, by, bz, 5); else efectos.herida(bx, by, bz); audio.impacto(en, que.v ? 'lata' : 'cuerpo'); ui.acierto(false); return; }
    efectos.herida(bx, by, bz);
    audio.impacto(en, 'cuerpo');
    let cayo = true;
    if (que.tipo === 'oficial') cayo = policia.herir(que.q, que.p, dano, { x: dx, z: dz }, mundo);
    else if (que.tipo === 'rival') cayo = rivales.herir(que.q, dano, dx, dz, mundo);
    else if (que.tipo === 'gente') Object.assign(que.n, { modo: 'caido', reloj: 9, vx: dx * 1.5, vz: dz * 1.5 });
    ui.acierto(cayo);
  }

  /** Qué tan grave es lo que acabas de hacer, y quién se enteró. */
  _sePudre(golpes, mundo) {
    const { policia, npcs } = mundo, J = this.jugador, a = [...golpes.values()].map((g) => g.que), hay = (t) => a.some((q) => q.tipo === t);
    policia.peligro = 15;
    if (hay('gente')) policia.crimen(1, '¡Heriste a alguien!', mundo, 0.7);
    else if (hay('oficial')) policia.delito(1, '¡Le disparaste a la policía!', mundo);
    else if (a.some((q) => q.v?.conductor === 'policia')) policia.delito(0.6, '¡Le disparaste a la policía!', mundo);
    else if (J.poli && (hay('rival') || a.some((q) => q.r?.buscado))) return; // para eso es la placa
    else if (policia.mirando()) policia.delito(policia.estrellas < 2 ? 1 : 0.1, '¡Te vieron disparando!', mundo);
    else if (npcs.lista.some((n) => Math.hypot(n.pos.x - J.pos.x, n.pos.z - J.pos.z) < 45)) policia.rumor(this.esp.auto ? 0.09 : 0.3, 'Reportaron disparos', mundo);
  }

  /** Atracar a un adulto que esté de frente y cerca. */
  opcion(mundo) {
    const J = this.jugador;
    if (!this.enMano || J.vehiculo) return null;
    let mejor = null, dm = 3;
    for (const n of mundo.npcs.lista) {
      const dx = n.pos.x - J.pos.x, dz = n.pos.z - J.pos.z, d = Math.hypot(dx, dz);
      if (n.robado || n.modo === 'caido' || n.modo === 'baila' || n.firme || d > dm || (dx * Math.sin(J.rumbo) + dz * Math.cos(J.rumbo)) / d < 0.6) continue;
      dm = d; mejor = n;
    }
    return mejor && {
      d: dm, texto: 'Quitarle la cartera',
      hacer: () => {
        const gente = mundo.npcs.testigos(mejor.pos.x, mejor.pos.z, mundo.colisiones, 20) > 1, plata = 8 + Math.floor(Math.random() * 25);
        mejor.robado = true;
        mundo.progreso.ganar(plata, -4, true); // la cuadra no perdona al que atraca
        mundo.ui.aviso(`Le quitaste $${plata}: pierdes respeto`);
        mundo.audio.caja();
        mundo.voces.vecino('atraco', mejor.pos);
        mundo.npcs.asustar(mejor.pos.x, mejor.pos.z, 10);
        mundo.policia.crimen(1, '¡Te vieron atracando!', mundo, gente ? 0.75 : 0.45);
      },
    };
  }
}
