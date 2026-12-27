import * as THREE from 'three';
import { Malla, crearAzar, tono } from './utils.js';
import { alturaSuelo } from './map.js';

const POR_MATA = 9, MADURAR = 70; // s para que vuelva a salir un mango

/** Las matas de mango: se sacuden con E, los mangos caen, rebotan y se recogen al pasar. */
export class Mangos {
  constructor(escena, matas, jugador) {
    this.jugador = jugador;
    this.matas = matas;
    const r = crearAzar(52), m = new Malla();
    m.geo(new THREE.SphereGeometry(0.075, 10, 8), 0xffffff, 0, 0, 0, 0, 0, 0, 0.92, 1.25, 0.86).cil(0.006, 0.006, 0.05, 0, 0.11, 0, 0x4a3a20, 5);
    this.malla = new THREE.InstancedMesh(m.construir(1.2), new THREE.MeshLambertMaterial({ vertexColors: true }), matas.length * POR_MATA);
    this.malla.castShadow = true;
    this.malla.frustumCulled = false;
    escena.add(this.malla);
    this.lista = matas.flatMap((t) => Array.from({ length: POR_MATA }, (_, i) => {
      const a = (i / POR_MATA) * 6.283 + r() * 0.5, l = t.copa * r.entre(0.35, 0.8);
      const casa = { x: t.x + Math.cos(a) * l, y: t.alto - r.entre(0.05, 0.75), z: t.z + Math.sin(a) * l };
      return { t, casa, x: casa.x, y: casa.y, z: casa.z, vx: 0, vy: 0, vz: 0, estado: 'mata', reloj: 0, giro: r() * 6, tam: r.entre(0.9, 1.2) };
    }));
    const c = new THREE.Color();
    this.lista.forEach((o, i) => this.malla.setColorAt(i, c.setHex(tono(r.de([0xf0a62c, 0xe8b93a, 0xd98a2e, 0xa9b43a]), r.entre(0.92, 1.05)))));
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
    this.p = new THREE.Vector3();
    this.s = new THREE.Vector3();
    this.lista.forEach((o, i) => this._poner(o, i));
  }

  _poner(o, i) {
    const s = o.estado === 'bolso' ? 0 : o.tam * Math.min(1, o.crece ?? 1);
    this.malla.setMatrixAt(i, this.m.compose(this.p.set(o.x, o.y, o.z), this.q.setFromEuler(this.e.set(o.estado === 'piso' ? 1.5 : 0, o.giro, 0)), this.s.setScalar(s)));
    this.malla.instanceMatrix.needsUpdate = true;
  }

  opcion(mundo) {
    const J = this.jugador;
    if (J.vehiculo || J.adentro) return null;
    const t = this.matas.find((o) => Math.hypot(o.x - J.pos.x, o.z - J.pos.z) < Math.min(2.6, o.copa + 0.3));
    if (!t) return null;
    const quedan = this.lista.filter((o) => o.t === t && o.estado === 'mata');
    return { d: 1.6, texto: quedan.length ? 'Tumbar mangos' : 'A esta mata no le quedan mangos', hacer: () => quedan.length && this._tumbar(t, quedan, mundo) };
  }

  _tumbar(t, quedan, mundo) {
    const J = this.jugador;
    J.rumbo = Math.atan2(t.x - J.pos.x, t.z - J.pos.z);
    J.gesto('sacudir', 1.2, true);
    mundo.audio.hojas(t);
    for (let i = 0; i < 9; i++) mundo.efectos.emitir(t.x + (Math.random() - 0.5) * t.copa, t.alto, t.z + (Math.random() - 0.5) * t.copa, { vy: -0.8, tam: 0.05, crece: 0, vida: 1.8, caos: 0.7, gravedad: 0.5, color: 0x6f8f3a });
    const n = 1 + Math.floor(Math.random() * 3);
    quedan.sort(() => Math.random() - 0.5).slice(0, n).forEach((o, i) => { o.estado = 'afloja'; o.reloj = 0.35 + i * 0.28; });
    if (Math.random() < 0.4) mundo.voces.vecino('mango', J.pos);
  }

  actualizar(dt, mundo) {
    const J = this.jugador;
    this.lista.forEach((o, i) => {
      if (o.estado === 'mata') { if ((o.crece ?? 1) < 1) { o.crece += dt / 6; this._poner(o, i); } return; }
      o.reloj -= dt;
      if (o.estado === 'afloja') { if (o.reloj <= 0) Object.assign(o, { estado: 'cae', vx: (Math.random() - 0.5) * 0.9, vy: 0, vz: (Math.random() - 0.5) * 0.9 }); return; }
      if (o.estado === 'bolso') { if (o.reloj <= 0) { Object.assign(o, { ...o.casa, estado: 'mata', crece: 0.05 }); this._poner(o, i); } return; }
      const piso = alturaSuelo(o.x, o.z) + 0.07;
      if (o.estado === 'cae') {
        o.vy -= 9.8 * dt;
        o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.giro += dt * 3;
        if (o.y <= piso) {
          o.y = piso;
          mundo.audio.golpe(o, -o.vy / 14);
          if (o.vy < -1.6) { o.vy *= -0.32; o.vx *= 0.7; o.vz *= 0.7; } else { o.estado = 'piso'; o.reloj = 90; }
        }
        this._poner(o, i);
      } else if (!J.vehiculo && Math.hypot(o.x - J.pos.x, o.z - J.pos.z) < 0.75 && !J.accion?.quieto) {
        Object.assign(o, { estado: 'bolso', reloj: MADURAR });
        this._poner(o, i);
        mundo.bolsillo.mangos++;
        J.gesto('recoger', 0.55, true);
        mundo.ui.aviso(`Mango al bolso: tienes ${mundo.bolsillo.mangos}. Cómelo ${mundo.ui.segun('con 1', 'en Acciones')}`);
        mundo.audio.arma('guardar');
      } else if (o.reloj <= 0) { Object.assign(o, { estado: 'bolso', reloj: 5 }); this._poner(o, i); }
    });
  }
}
