import * as THREE from 'three';
import { clamp } from './utils.js';
import { alturaSuelo } from './map.js';

const CARGADOR = 17, CADENCIA = 0.17, ALCANCE = 70;

/** La Glock del jugador: conseguirla, sacarla (Q), apuntar (clic derecho), disparar (clic) y recargar (R). */
export class Armas {
  constructor(jugador, camara) {
    this.jugador = jugador;
    this.camara = camara;
    this.quitar();
    this._o = new THREE.Vector3();
    this._d = new THREE.Vector3();
  }

  quitar() { Object.assign(this, { tiene: false, enMano: false, balas: 0, reserva: 0, espera: 0, recarga: 0, mostrada: 0, visto: 0 }); this.jugador.pj.armar(null); }

  dar(balas = 34) {
    if (!this.tiene) { this.tiene = true; this.balas = CARGADOR; }
    this.reserva += balas;
  }

  guardar() { this.enMano = false; this.jugador.apuntando = false; this.jugador.pj.armar(null); }

  alternar(mundo) {
    if (!this.tiene) return mundo.ui.aviso('No tienes hierro: habla con El Catire en el terreno');
    if (this.jugador.vehiculo) return mundo.ui.aviso('Bájate para sacarla');
    if (this.jugador.adentro) return mundo.ui.aviso('En casa ajena no, chamo');
    if (this.enMano) { this.guardar(); mundo.audio.arma('guardar'); return undefined; }
    this.enMano = true;
    this.mostrada = 0;
    this.jugador.pj.armar('pistola');
    mundo.audio.arma('sacar');
    return undefined;
  }

  recargar(mundo) {
    if (this.recarga > 0 || this.balas >= CARGADOR) return;
    if (!this.reserva) { mundo.ui.aviso('Sin balas: cómprale a El Catire'); return; }
    this.recarga = 1.15;
    this.jugador.gesto('recargar', 1.15, false);
    mundo.audio.arma('recarga');
  }

  actualizar(dt, entrada, mundo) {
    const J = this.jugador;
    this.espera -= dt;
    this.mostrada += dt;
    if (entrada.pulsada('KeyQ')) this.alternar(mundo);
    if (this.enMano && (J.vehiculo || J.adentro)) this.guardar();
    if (this.recarga > 0 && (this.recarga -= dt) <= 0) {
      const n = Math.min(CARGADOR - this.balas, this.reserva);
      this.balas += n;
      this.reserva -= n;
    }
    if (!this.enMano) return;
    J.apuntando = this.recarga <= 0 && (entrada.boton[2] || this.espera > -1.2 || J.apuntando && this.mostrada < 0.9);
    if (!J.vehiculo && entrada.pulsada('KeyR')) this.recargar(mundo);
    if (entrada.pulsada('Clic') && this.espera <= 0 && this.recarga <= 0) {
      if (this.balas > 0) this._disparar(mundo); else { this.espera = 0.25; mundo.audio.arma('seco'); this.recargar(mundo); }
    }
    // Andar con el hierro en la mano frente a la policía es un problema
    this.visto -= dt;
    if (this.visto <= 0) { this.visto = 0.5; if (mundo.policia.estrellas < 2) mundo.policia.sospechar(0.24, '¡Te vieron armado!', mundo); }
  }

  /** Primera cosa que toca la bala. Los niños del barrio nunca son blanco. */
  _blanco(o, d, desde, mundo) {
    const { colisiones, vehiculos, npcs, policia } = mundo;
    let t = ALCANCE * colisiones.rayo(o.x, o.y, o.z, o.x + d.x * ALCANCE, o.y + d.y * ALCANCE, o.z + d.z * ALCANCE), que = t < ALCANCE ? { tipo: 'pared' } : null;
    if (d.y < 0) { const s = (alturaSuelo(o.x, o.z) - o.y) / d.y; if (s < t) { t = s; que = { tipo: 'pared' }; } }
    const plano = Math.hypot(d.x, d.z) || 1e-6;
    const cilindro = (x, z, r, y0, y1, dato) => {
      const ex = x - o.x, ez = z - o.z, k = (ex * d.x + ez * d.z) / plano, l = Math.abs(ex * d.z - ez * d.x) / plano;
      if (l > r || k < 0) return;
      const s = (k - Math.sqrt(r * r - l * l)) / plano, y = o.y + d.y * s;
      if (s > desde && s < t && y > y0 && y < y1) { t = s; que = dato; }
    };
    for (const v of vehiculos.lista) {
      if (Math.hypot(v.pos.x - o.x, v.pos.z - o.z) > ALCANCE) continue;
      const s = Math.sin(v.rumbo), c = Math.cos(v.rumbo);
      for (const q of v.circulos) cilindro(v.pos.x + s * q, v.pos.z + c * q, v.esp.radio, v.pos.y, v.pos.y + (v.esp.alto ?? (v.esMoto ? 1.1 : 1.45)), { tipo: 'vehiculo', v });
    }
    for (const n of npcs.lista) if (n.modo !== 'caido') cilindro(n.pos.x, n.pos.z, 0.32, n.pos.y, n.pos.y + 1.8, { tipo: 'gente', n });
    for (const p of policia.patrullas) if (p.aPie) for (const q of p.oficiales) if (q.caido <= 0) cilindro(q.pos.x, q.pos.z, 0.34, q.pos.y, q.pos.y + 1.8, { tipo: 'oficial', q });
    return { t, que };
  }

  _disparar(mundo) {
    const J = this.jugador, cam = this.camara.cam, { efectos, audio, policia, npcs } = mundo;
    this.espera = CADENCIA;
    this.balas--;
    J.apuntando = true;
    J.rumbo = this.camara.yaw;
    cam.updateMatrixWorld();
    const o = this._o.setFromMatrixPosition(cam.matrixWorld), abre = (J.rapidez > 1 ? 0.018 : 0.005) + J.efecto.mareo * 0.05, d = cam.getWorldDirection(this._d);
    d.x += (Math.random() - 0.5) * abre; d.y += (Math.random() - 0.5) * abre; d.z += (Math.random() - 0.5) * abre;
    d.normalize();
    const { t, que } = this._blanco(o, d, this.camara.dist * 0.9, mundo);
    const bx = o.x + d.x * t, by = o.y + d.y * t, bz = o.z + d.z * t, s = Math.sin(J.rumbo), c = Math.cos(J.rumbo);
    const mx = J.pos.x + s * 0.78 - c * 0.12, my = J.pos.y + (J.agachado ? 1.02 : 1.42), mz = J.pos.z + c * 0.78 + s * 0.12;
    efectos.disparo(mx, my, mz, bx, by, bz);
    efectos.emitir(mx - s * 0.2, my, mz - c * 0.2, { vx: -c * 1.6, vz: s * 1.6, vy: 1.8, tam: 0.025, crece: 0, vida: 0.7, caos: 0.4, gravedad: 9, color: 0xd9a33a }); // casquillo
    audio.disparo(J.pos, false, true);
    this.camara.pitch = clamp(this.camara.pitch - 0.018, -0.18, 1.2);
    this.camara.sacudida = Math.max(this.camara.sacudida, 0.16);
    npcs.asustar(J.pos.x, J.pos.z, 32, 'tiros');

    let grave = 0;
    if (que?.tipo === 'pared') efectos.impacto(bx, by, bz);
    else if (que?.tipo === 'vehiculo') {
      que.v.balear(que.v.conductor === 'policia' ? 11 : 9);
      efectos.chispas(bx, by, bz, 5);
      audio.impacto({ x: bx, z: bz });
      if (que.v.conductor === 'policia') grave = 0.6;
    } else if (que?.tipo === 'oficial') { grave = 1; policia.tumbar(que.q, d); efectos.impacto(bx, by, bz); }
    else if (que?.tipo === 'gente') { grave = 1; Object.assign(que.n, { modo: 'caido', reloj: 9, vx: d.x * 1.5, vz: d.z * 1.5 }); }
    policia.peligro = 15;
    if (grave && que.tipo === 'gente') policia.crimen(1, '¡Heriste a alguien!', mundo, 0.7);
    else if (grave) policia.delito(grave, '¡Le disparaste a la policía!', mundo);
    else if (policia.mirando()) policia.delito(policia.estrellas < 2 ? 1 : 0.1, '¡Te vieron disparando!', mundo);
    else if ( npcs.lista.some((n) => Math.hypot(n.pos.x - J.pos.x, n.pos.z - J.pos.z) < 45)) policia.rumor(0.34, 'Reportaron disparos', mundo);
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
