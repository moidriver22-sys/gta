import * as THREE from 'three';
import { texturaCanvas } from './utils.js';

const MAX = 72, LEJOS = 42; // manchas a la vez y hasta dónde (m)

/** Sombra de contacto: una mancha suave en el piso. Todas salen en una sola llamada; reemplazan al mapa de sombras en "Ultra Fluido". */
export class Sombras {
  constructor(escena) {
    const mancha = texturaCanvas(64, 64, (g) => {
      const l = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      l.addColorStop(0, 'rgba(0,0,0,1)'); l.addColorStop(0.55, 'rgba(0,0,0,.72)'); l.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = l; g.fillRect(0, 0, 64, 64);
    });
    this.malla = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: mancha, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), MAX);
    this.malla.frustumCulled = false;
    this.malla.renderOrder = -1;
    this.malla.count = 0;
    this.malla.visible = this.activa = false;
    this.m = new THREE.Matrix4();
    this.s = new THREE.Vector3();
    escena.add(this.malla);
  }

  poner(si) { this.activa = this.malla.visible = si; }

  _una(x, y, z, rumbo, ancho, largo) {
    if (this.i >= MAX) return;
    this.malla.setMatrixAt(this.i++, this.m.makeRotationY(rumbo).scale(this.s.set(ancho, 1, largo)).setPosition(x, y + 0.03, z));
  }

  actualizar({ jugador: J, vehiculos, npcs, policia, barrio, multi, rivales }, noche) {
    if (!this.activa) return;
    this.i = 0;
    const f = J.pos, cerca = (p) => Math.abs(p.x - f.x) + Math.abs(p.z - f.z) < LEJOS;
    if (!J.vehiculo) this._una(f.x, f.y, f.z, 0, 0.42, 0.42);
    for (const v of vehiculos.lista) if (v.grupo.visible && cerca(v.pos)) this._una(v.pos.x, v.pos.y, v.pos.z, v.rumbo, v.esMoto ? 0.42 : v.esp.radio * 1.25, v.esp.largo * 0.56);
    for (const n of npcs.lista) if (n.pj.grupo.visible && cerca(n.pos)) this._una(n.pos.x, n.pos.y, n.pos.z, 0, 0.4, 0.4);
    for (const p of policia.patrullas) if (p.aPie) for (const o of p.oficiales) if (cerca(o.pos)) this._una(o.pos.x, o.pos.y, o.pos.z, 0, 0.42, 0.42);
    for (const q of rivales.lista) if (!q.v && !q.puesto && q.pj.grupo.visible && cerca(q.pos)) this._una(q.pos.x, q.pos.y, q.pos.z, 0, 0.42, 0.42);
    for (const n of barrio.ninos) if (n.pj.grupo.visible) { const q = n.pj.grupo.position; if (cerca(q)) this._una(q.x, q.y, q.z, 0, 0.3, 0.3); }
    for (const r of multi.lista) if (!r.sentado && cerca(r.pos)) { if (r.v?.grupo.visible) this._una(r.pos.x, r.pos.y, r.pos.z, r.rumbo, r.v.esMoto ? 0.42 : r.v.esp.radio * 1.25, r.v.esp.largo * 0.56); else if (!r.v && r.pj.grupo.visible) this._una(r.pos.x, r.pos.y, r.pos.z, 0, 0.42, 0.42); }
    this.malla.count = this.i;
    this.malla.instanceMatrix.needsUpdate = true;
    this.malla.material.opacity = 0.42 - noche * 0.2;
  }
}
