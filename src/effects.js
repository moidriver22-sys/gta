import * as THREE from 'three';

const NCH = 70; // chispas a la vez

/** Humo, polvo, chispas (instancias low-poly) y marcas de caucho en el asfalto. */
export class Efectos {
  constructor(escena, max = 220) {
    this.max = max;
    this.p = Array.from({ length: max }, () => ({ vida: 0 }));
    this.i = 0;
    this.malla = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.72 }), max);
    this.malla.frustumCulled = false;
    this.m = new THREE.Matrix4().makeScale(0, 0, 0);
    this.c = new THREE.Color();
    for (let i = 0; i < max; i++) {
      this.malla.setMatrixAt(i, this.m);
      this.malla.setColorAt(i, this.c);
    }
    this.malla.visible = false;
    escena.add(this.malla);

    // Chispas: rayitas encendidas que se estiran hacia donde vuelan
    this.ch = Array.from({ length: NCH }, () => ({ vida: 0 }));
    this.iC = 0;
    this.rayas = new THREE.InstancedMesh(new THREE.BoxGeometry(0.022, 0.022, 1), new THREE.MeshBasicMaterial({ color: 0xffc36a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), NCH);
    this.rayas.frustumCulled = this.rayas.visible = false;
    for (let i = 0; i < NCH; i++) this.rayas.setMatrixAt(i, this.m);
    this.vivas = this.chVivas = 0;
    this._ligero = false;
    this.q = new THREE.Quaternion();
    this.d = new THREE.Vector3();
    this.eje = new THREE.Vector3(0, 0, 1);
    this.p3 = new THREE.Vector3();
    this.s3 = new THREE.Vector3();
    escena.add(this.rayas);

    this.nM = 500;
    this.iM = 0;
    this.geoM = new THREE.BufferGeometry();
    this.posM = new Float32Array(this.nM * 18);
    this.geoM.setAttribute('position', new THREE.BufferAttribute(this.posM, 3).setUsage(THREE.DynamicDrawUsage));
    this.geoM.setDrawRange(0, 0);
    const marcas = this.marcas = new THREE.Mesh(this.geoM, new THREE.MeshBasicMaterial({
      color: 0x171413, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide,
    }));
    marcas.frustumCulled = marcas.visible = false;
    escena.add(marcas);

    // Trazas de bala: cruces finas que duran un par de cuadros
    const geo = new THREE.PlaneGeometry(0.035, 1).rotateX(Math.PI / 2), brasa = new THREE.MeshBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
    const fuego = new THREE.MeshBasicMaterial({ color: 0xffd271 });
    this.balas = Array.from({ length: 24 }, () => {
      const traza = new THREE.Group(), otra = new THREE.Mesh(geo, brasa), boca = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), fuego);
      otra.rotation.z = Math.PI / 2;
      traza.add(new THREE.Mesh(geo, brasa), otra);
      traza.visible = boca.visible = false;
      escena.add(traza, boca);
      return { traza, boca, vida: 0 };
    });
    this.iB = 0;
  }

  /** En el teléfono hay menos partículas a la vez y menos rayas de caucho. */
  get ligero() { return this._ligero; }
  set ligero(si) {
    if (si === this._ligero) return;
    this._ligero = si;
    this.max = this.malla.count = si ? 80 : this.p.length;
    this.nM = si ? 200 : 500;
    this.i = this.iM = 0;
    for (const p of this.p) p.vida = 0;
    this.m.makeScale(0, 0, 0);
    for (let i = 0; i < this.p.length; i++) this.malla.setMatrixAt(i, this.m);
    this.malla.instanceMatrix.needsUpdate = true;
    this.geoM.setDrawRange(0, 0);
    this.marcas.visible = false;
  }

  emitir(x, y, z, { vx = 0, vy = 0.8, vz = 0, tam = 0.3, crece = 1.5, vida = 0.8, color = 0xd8cfc4, caos = 0.6, gravedad = 0 } = {}) {
    const k = this.i;
    this.i = (k + 1) % this.max;
    const a = () => (Math.random() - 0.5) * 2 * caos;
    Object.assign(this.p[k], { x, y, z, vx: vx + a(), vy: vy + a() * 0.5, vz: vz + a(), tam: tam * (0.7 + Math.random() * 0.6), crece, vida, total: vida, gravedad });
    this.malla.setColorAt(k, this.c.setHex(color));
    this.malla.instanceColor.needsUpdate = true;
    this.vivas = 1;
  }

  _chispa(x, y, z, vx, vy, vz, caos) {
    const a = () => (Math.random() - 0.5) * 2 * caos, k = this.iC;
    this.iC = (k + 1) % NCH;
    Object.assign(this.ch[k], { x, y, z, vx: vx + a(), vy: vy + a() * 0.5, vz: vz + a(), vida: 0.22 + Math.random() * 0.35 });
    this.chVivas = 1;
  }

  /** Roce contra pared o carrocería: un chorrito de chispas hacia atrás. (vx, vz): a dónde va el que roza. */
  roce(x, y, z, vx, vz) {
    for (let i = this.ligero ? 1 : 0; i < 3; i++) this._chispa(x, y, z, vx * 0.45, 1.2, vz * 0.45, 1.6);
    if (Math.random() < 0.25) this.emitir(x, y, z, { tam: 0.14, crece: 2.4, vida: 0.6, caos: 0.4, color: 0xb9aea2 });
  }

  chispas(x, y, z, n) {
    for (let i = 0; i < n * (this.ligero ? 1 : 2); i++) this._chispa(x, y, z, 0, 2.4, 0, 4.5);
    for (let i = 0; i < n / 3; i++) this.emitir(x, y, z, { tam: 0.35, color: 0xb9aea2, caos: 1.5 });
  }

  /** Le dieron a alguien: salpica corto y oscuro, y se distingue de la pared. */
  herida(x, y, z) {
    for (let i = this.ligero ? 2 : 0; i < 5; i++) this.emitir(x, y, z, { vy: 1, tam: 0.05, crece: 0.6, vida: 0.4, caos: 1.7, gravedad: 7, color: 0x9c1f18 });
  }

  /** Fogonazo en (x,y,z) y traza hasta (bx,by,bz). Con humo = false, solo la traza: los demás perdigones. */
  disparo(x, y, z, bx, by, bz, humo = true) {
    const b = this.balas[this.iB];
    this.iB = (this.iB + 1) % this.balas.length;
    b.traza.position.set((x + bx) / 2, (y + by) / 2, (z + bz) / 2);
    b.traza.scale.set(1, 1, Math.hypot(bx - x, by - y, bz - z));
    b.traza.lookAt(bx, by, bz);
    b.boca.position.set(x, y, z);
    b.boca.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    b.boca.scale.setScalar(0.8 + Math.random() * 0.7);
    b.traza.visible = true;
    b.boca.visible = humo;
    b.vida = 0.07;
    if (humo) this.emitir(x, y, z, { tam: 0.09, crece: 2.5, vida: 0.35, vy: 0.5, caos: 0.3, color: 0xcfcac2 });
  }

  /** Bala contra pared o piso. */
  impacto(x, y, z) {
    for (let i = 0; i < 4; i++) this.emitir(x, y, z, { tam: 0.09, crece: 2.2, vida: 0.45, caos: 1.4, color: 0xcdbfa8 });
    this.emitir(x, y, z, { vy: 2, tam: 0.04, crece: 0, vida: 0.3, caos: 3, gravedad: 10, color: 0xffd98a });
  }

  marca(ax, az, bx, bz, y, ancho) {
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * ancho * 0.5, nz = (dx / l) * ancho * 0.5, o = this.iM * 18;
    this.posM.set([ax + nx, y, az + nz, ax - nx, y, az - nz, bx - nx, y, bz - nz, ax + nx, y, az + nz, bx - nx, y, bz - nz, bx + nx, y, bz + nz], o);
    this.marcas.visible = true;
    this.geoM.setDrawRange(0, Math.max(this.geoM.drawRange.count, (this.iM + 1) * 6));
    this.iM = (this.iM + 1) % this.nM;
    this.geoM.attributes.position.needsUpdate = true;
  }

  actualizar(dt) {
    for (const b of this.balas) if (b.vida > 0 && (b.vida -= dt) <= 0) b.traza.visible = b.boca.visible = false;
    this._volarChispas(dt);
    this.malla.visible = !!this.vivas;
    if (!this.vivas) return; // sin nada en el aire no hay nada que mandar a la tarjeta
    this.vivas = 0;
    for (let i = 0; i < this.max; i++) {
      const p = this.p[i];
      if (p.vida <= 0) continue;
      p.vida -= dt;
      this.vivas++;
      p.vy -= p.gravedad * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.03, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const f = Math.max(0, p.vida / p.total), s = p.tam * (1 + p.crece * (1 - f)) * Math.min(1, f * 2);
      this.malla.setMatrixAt(i, this.m.makeScale(s, s, s).setPosition(p.x, p.y, p.z));
    }
    this.malla.instanceMatrix.needsUpdate = true;
  }

  _volarChispas(dt) {
    if (!this.chVivas) { this.rayas.visible = false; return; }
    this.chVivas = 0;
    this.rayas.visible = true;
    for (let i = 0; i < NCH; i++) {
      const p = this.ch[i];
      if (p.vida <= 0) continue;
      p.vida -= dt;
      this.chVivas++;
      p.vy -= 14 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.03) { p.y = 0.03; p.vy *= -0.4; }
      const v = this.d.set(p.vx, p.vy, p.vz).length() || 1, l = p.vida > 0 ? Math.min(0.5, v * 0.035) : 0;
      this.m.compose(this.p3.set(p.x, p.y, p.z), this.q.setFromUnitVectors(this.eje, this.d.divideScalar(v)), this.s3.set(l ? 1 : 0, l ? 1 : 0, l));
      this.rayas.setMatrixAt(i, this.m);
    }
    this.rayas.instanceMatrix.needsUpdate = true;
  }
}
