import * as THREE from 'three';
import { clamp, damp, lerp, texturaCanvas } from './utils.js';
import { alturaSuelo } from './map.js';

const DIA = 16 * 60; // segundos reales que dura un día completo
const SALTO = 2.4; // horas de juego por segundo mientras se adelanta el reloj

// Cielo y luz a cada hora: alto, medio y horizonte del cielo · color y fuerza del sol (o la luna) · ambiente · nubes
const C = (h) => new THREE.Color(h);
const COSTA = [C(0xe6c9a4), C(0xd9b98a)];
const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();
const mezcla = (c, A, B, k, f) => c.copy(A[k]).lerp(B[k], f);
const HORAS = [
  [0, 0x050a1c, 0x0b1636, 0x18254a, 0x9db4ee, 0.75, 0x6f86c4, 0x3a3a4c, 0.85, 0x27304d],
  [4.8, 0x070d22, 0x101c40, 0x23315a, 0x9db4ee, 0.7, 0x6f86c4, 0x3a3a4c, 0.85, 0x2c3658],
  [5.8, 0x1f2f63, 0x6d5c86, 0xf0a070, 0xffb07a, 0.25, 0x9a93b8, 0x6e5a55, 1.1, 0xd09a8e],
  [7, 0x2a5aa0, 0x7fa9d2, 0xf2d3ac, 0xffd6a0, 2.2, 0xcfdcee, 0xa8977e, 1.55, 0xffeedd],
  [9, 0x1d4a8f, 0x5790cb, 0xb9d0e2, 0xfff1da, 3.2, 0xd6e6fa, 0xb7a386, 1.75, 0xffffff],
  [15.5, 0x1d4a8f, 0x5790cb, 0xb9d0e2, 0xfff1da, 3.2, 0xd6e6fa, 0xb7a386, 1.75, 0xffffff],
  [17.3, 0x2a4f92, 0x8f9cc0, 0xf5c48a, 0xffc27a, 2.6, 0xd9d2dc, 0xa88d70, 1.55, 0xffdcb4],
  [18.4, 0x2c3a78, 0xb0708a, 0xff9a58, 0xffa468, 1.9, 0xc9b4c0, 0x94786a, 1.45, 0xf59a78],
  [19.2, 0x101a40, 0x3d3666, 0x86556a, 0xc79ab0, 0.3, 0x8d90c0, 0x56505e, 1.05, 0x5e5072],
  [20.2, 0x060b1f, 0x0d1839, 0x1b284e, 0x9db4ee, 0.7, 0x6f86c4, 0x3a3a4c, 0.85, 0x2a3454],
  [24, 0x050a1c, 0x0b1636, 0x18254a, 0x9db4ee, 0.75, 0x6f86c4, 0x3a3a4c, 0.85, 0x27304d],
].map(([h, ...v]) => [h, ...v.map((x, i) => (i === 4 || i === 7 ? x : C(x)))]);

/** Reloj del juego: mueve el sol, tiñe el cielo y prende el barrio cuando cae la noche. */
export class Ciclo {
  constructor(escena, mapa) {
    this.hora = 15.6; // media tarde: el barrio lleno y el atardecer por venir
    this.porAdelantar = 0;
    this.noche = 0; // 0 de día, 1 con todo prendido
    this.niebla = [170, 820]; // la pone calidad.js
    this.ojo = 1; // cómo se acostumbra la vista al entrar o salir
    this.brisa = mapa.brisa;
    this.luz = mapa.luz;
    this.escena = escena;
    this.faroles = mapa.faroles;
    this._cielo(escena);
    this._alumbrado(escena);
    this._faros(escena);
    this.actualizar(0, { x: 0, z: 0 }, null, 0);
  }

  get reloj() {
    const m = Math.floor(this.hora * 6) * 10, h = Math.floor(m / 60);
    return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`;
  }

  get momento() {
    const h = this.hora;
    return h < 5 ? 'Madrugada' : h < 7 ? 'Amanecer' : h < 12 ? 'Mañana' : h < 17.3 ? 'Tarde' : h < 19.2 ? 'Atardecer' : 'Noche';
  }

  /** Corre el reloj hasta el próximo momento: mañana, tarde, atardecer, noche o madrugada. */
  adelantar() {
    const h = (this.hora + this.porAdelantar) % 24, sig = [2, 6.2, 9.5, 14, 18.2, 21].find((x) => x > h + 0.2) ?? 26;
    this.porAdelantar += sig - h;
  }

  _cielo(escena) {
    const { boveda, domo, disco } = this.luz;
    const u = this.u = { alto: { value: C(0) }, medio: { value: C(0) }, bajo: { value: C(0) } };
    boveda.material.map?.dispose();
    boveda.material.dispose();
    boveda.material = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 alto, medio, bajo; varying vec3 p;
        void main(){ float h = normalize(p).y; vec3 c = mix(bajo, medio, smoothstep(0.0, 0.24, h)); c = mix(c, alto, smoothstep(0.16, 0.75, h)); gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    const n = 700, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, y = 0.06 + Math.random() * 0.94, r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(a) * r * 540, y * 540, Math.sin(a) * r * 540], i * 3);
    }
    this.estrellas = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)), new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.estrellas.renderOrder = -9.5;
    this.estrellas.frustumCulled = false;
    this.luna = new THREE.Sprite(new THREE.SpriteMaterial({
      transparent: true, opacity: 0, fog: false, depthWrite: false,
      map: texturaCanvas(128, 128, (g) => {
        const l = g.createRadialGradient(64, 64, 20, 64, 64, 64);
        l.addColorStop(0, 'rgba(220,230,255,.5)'); l.addColorStop(1, 'rgba(220,230,255,0)');
        g.fillStyle = l; g.fillRect(0, 0, 128, 128);
        g.fillStyle = '#f3f5ff'; g.beginPath(); g.arc(64, 64, 24, 0, 7); g.fill();
        g.fillStyle = 'rgba(170,182,214,.55)';
        for (const [x, y, r] of [[56, 58, 6], [72, 68, 8], [64, 76, 4], [74, 54, 3]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
      }),
    }));
    this.luna.scale.setScalar(90);
    disco.renderOrder = this.luna.renderOrder = -9.2;
    domo.add(this.estrellas, this.luna);
    escena.fog.color = C(0);
  }

  _alumbrado(escena) {
    const F = this.faroles, charco = texturaCanvas(128, 128, (g) => {
      const l = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      l.addColorStop(0, 'rgba(255,214,150,.75)'); l.addColorStop(0.45, 'rgba(255,196,120,.3)'); l.addColorStop(1, 'rgba(255,190,110,0)');
      g.fillStyle = l; g.fillRect(0, 0, 128, 128);
    });
    const suma = { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false };
    const calle = F.filter((f) => !f[4]), m = new THREE.Matrix4();
    this.charcos = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: charco, ...suma, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), calle.length);
    calle.forEach(([x, , z, r], i) => this.charcos.setMatrixAt(i, m.makeScale(r, 1, r).setPosition(x, alturaSuelo(x, z) + 0.035, z)));
    this.charcos.frustumCulled = false;
    this.halos = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(calle.flatMap(([x, y, z]) => [x, y, z]), 3)),
      new THREE.PointsMaterial({ map: charco, size: 3.2, ...suma, color: 0xffe0b0 }),
    );
    // Tres luces de verdad que se prestan a los postes (o bombillos de adentro) más cercanos
    this.prestadas = [0, 1, 2].map(() => {
      const l = new THREE.PointLight(0xffcf92, 0, 20, 1.3);
      escena.add(l);
      return { l, f: null, v: 0 };
    });
    escena.add(this.charcos, this.halos);
  }

  _faros(escena) {
    const n = this.nFaros = 16;
    const haz = texturaCanvas(64, 128, (g) => {
      const d = g.createImageData(64, 128);
      for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) {
        const v = y / 127, a = Math.abs(x - 31.5) / 32 / (0.32 + 0.68 * v), f = Math.max(0, 1 - a * a) * (1 - v) ** 1.1 * Math.min(1, v * 9);
        d.data.set([255, 243, 214, f * 200], (y * 64 + x) * 4);
      }
      g.putImageData(d, 0, 0);
    });
    this.haces = new THREE.InstancedMesh(new THREE.PlaneGeometry(5.2, 13).rotateX(Math.PI / 2).translate(0, 0, 6.5), new THREE.MeshBasicMaterial({ map: haz, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), n);
    this.haces.frustumCulled = false;
    // Estelas de los stops: dos rayas rojas que se alargan con la velocidad
    const rayas = texturaCanvas(64, 64, (g) => {
      const d = g.createImageData(64, 64);
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
        const a = Math.min(Math.abs(x - 7), Math.abs(x - 56)) / 6;
        d.data.set([255, 40, 24, Math.max(0, 1 - a * a) * (y / 63) ** 1.8 * 190], (y * 64 + x) * 4);
      }
      g.putImageData(d, 0, 0);
    });
    this.estelas = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ map: rayas, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), n);
    this.estelas.frustumCulled = false;
    escena.add(this.estelas);
    const punto = texturaCanvas(64, 64, (g) => {
      const l = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      l.addColorStop(0, 'rgba(255,255,255,1)'); l.addColorStop(0.25, 'rgba(255,255,255,.5)'); l.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = l; g.fillRect(0, 0, 64, 64);
    });
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3)).setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 12), 3));
    this.brillos = new THREE.Points(geo, new THREE.PointsMaterial({ map: punto, size: 1.1, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.brillos.frustumCulled = false;
    this.faro = new THREE.SpotLight(0xfff0d2, 0, 48, 0.5, 0.6, 1.1);
    escena.add(this.haces, this.brillos, this.faro, this.faro.target);
  }

  actualizar(dt, foco, vehiculos, t, adentro = false) {
    const paso = Math.min(this.porAdelantar, SALTO * dt);
    this.porAdelantar -= paso;
    this.hora = (this.hora + (dt * 24) / DIA + paso) % 24;
    const h = this.hora, i = Math.max(0, HORAS.findIndex((k) => k[0] > h) - 1), A = HORAS[i], B = HORAS[i + 1], f = (h - A[0]) / (B[0] - A[0]);
    const { hemi, sol, dir, nubes, disco, noche } = this.luz;
    mezcla(this.u.alto.value, A, B, 1, f); mezcla(this.u.medio.value, A, B, 2, f); mezcla(this.u.bajo.value, A, B, 3, f);
    this.escena.fog.color.copy(this.u.bajo.value);
    // Calina de la madrugada que se levanta con el sol
    const calina = 1 - 0.28 * clamp(1 - Math.abs(h - 6.3) / 1.7, 0, 1);
    this.escena.fog.near = this.niebla[0] * calina;
    this.escena.fog.far = this.niebla[1] * calina;
    mezcla(sol.color, A, B, 4, f);
    // El sol y la luna se turnan la misma luz: se apaga un momento en el cambio para que las sombras no salten
    sol.intensity = lerp(A[5], B[5], f) * clamp(Math.min(Math.abs(h - 5.6), Math.abs(h - 19.3)) / 0.32, 0, 1);
    mezcla(hemi.color, A, B, 6, f);
    mezcla(hemi.groundColor, A, B, 7, f);
    hemi.intensity = lerp(A[8], B[8], f) + (adentro ? 0.5 : 0);
    // Cerca del mar hay más cielo abierto: de día rebota la arena y de noche queda el resplandor cálido de los faroles
    const costa = adentro ? 0 : clamp((-92 - foco.z) / 26, 0, 1);
    if (costa > 0) {
      hemi.color.lerp(COSTA[0], costa * 0.4 * this.noche);
      hemi.groundColor.lerp(COSTA[1], costa * (0.45 + 0.2 * this.noche));
      hemi.intensity += costa * (0.3 + 0.75 * this.noche);
    }
    for (const n of nubes.children) mezcla(n.material.color, A, B, 9, f);

    // El sol cruza de este a oeste, cargado al sur como en diciembre; de noche la misma luz hace de luna
    const a = ((h - 6) / 12) * Math.PI, dia = h > 5.6 && h < 19.3, k = Math.max(0.2, Math.sin(a));
    if (dia) dir.set(Math.cos(a) * 95, 30 + k * 78, 55); else dir.set(-38, 96, 48);
    disco.position.set(Math.cos(a) * 480, Math.sin(a) * 420 - 10, 210);
    disco.material.color.copy(sol.color);
    disco.visible = dia;
    this._ojos(dt, adentro);
    if (this.brisa) { this.brisa.t.value = t; this.brisa.fuerza.value = h > 11 && h < 19 ? 1 : 0.6; } // de tarde sopla más
    const luna = clamp((h > 12 ? h - 19 : 5.6 - h) / 1.2, 0, 1);
    this.luna.position.set(-200, 330, 330);
    this.luna.material.opacity = luna;
    this.estrellas.material.opacity = luna * 0.9;

    this.noche = clamp(h > 12 ? (h - 18.1) / 0.7 : (6.3 - h) / 0.6, 0, 1);
    const N = this.noche;
    noche.color.setScalar(0.14 + N * 0.95);
    this.charcos.material.opacity = N * 0.62;
    this.halos.material.opacity = N * 0.9;
    this.charcos.visible = this.halos.visible = this.haces.visible = this.brillos.visible = this.estelas.visible = N > 0;
    this._prestar(dt, foco, N, adentro);
    if (vehiculos) this._prender(vehiculos, foco, N);
  }

  /** Al salir de una casa el sol encandila un momento; al entrar, todo se ve oscuro hasta que la vista se acostumbra. */
  _ojos(dt, adentro) {
    if (adentro !== this.eraAdentro) { if (this.eraAdentro !== undefined) this.ojo = adentro ? 1 - 0.42 * (1 - this.noche) : 1 + 0.75 * (1 - this.noche); this.eraAdentro = adentro; }
    this.ojo = damp(this.ojo, 1, 1.5, dt);
    if (this.render) this.render.toneMappingExposure = 0.92 * this.ojo;
  }

  _prestar(dt, foco, N, adentro) {
    // Los tres postes más cercanos, buscados cada tantos cuadros y sin crear listas
    const cerca = this.cerca ??= [null, null, null], dist = this.dist ??= [0, 0, 0];
    if ((this.vuelta = (this.vuelta ?? 0) + 1) % 8 === 1 || adentro !== this.antes) {
      this.antes = adentro;
      cerca.fill(null);
      dist.fill(Infinity);
      for (const f of this.faroles) {
        if (!!f[4] !== adentro) continue;
        const d = Math.hypot(f[0] - foco.x, f[2] - foco.z);
        for (let i = 0; i < 3; i++) if (d < dist[i]) { for (let k = 2; k > i; k--) { dist[k] = dist[k - 1]; cerca[k] = cerca[k - 1]; } dist[i] = d; cerca[i] = f; break; }
      }
    }
    const max = this.prestadas.reduce((n, p) => n + (p.l.visible ? 1 : 0), 0); // en móvil queda una sola
    for (const p of this.prestadas) {
      if (!p.l.visible) { p.f = null; p.v = 0; continue; }
      const q = p.f ? cerca.indexOf(p.f) : -1, sigue = q >= 0 && q < max;
      p.v = damp(p.v, sigue ? 1 : 0, 9, dt);
      if (!sigue && p.v < 0.04) {
        p.f = cerca.find((f) => f && !this.prestadas.some((o) => o.f === f)) ?? null;
        if (p.f) p.l.position.set(p.f[0], p.f[1], p.f[2]);
      }
      p.l.distance = p.f?.[5] ? 28 : 20; // los del malecón abren más
      p.l.intensity = p.v * (p.f?.[4] ? 14 : 62 * N * (p.f?.[5] ?? 1));
    }
  }

  /** Faros y stops de lo que esté rodando cerca. */
  _prender(vehiculos, foco, N) {
    const { haces, brillos, faro, estelas } = this, m = _m, P = brillos.geometry.attributes.position, K = brillos.geometry.attributes.color;
    haces.material.opacity = N * 0.8;
    brillos.material.opacity = N;
    estelas.material.opacity = N * 0.75;
    faro.intensity = 0;
    let i = 0;
    if (N > 0) {
      for (const v of vehiculos.lista) {
        if (!v.conductor || v.modelo === 'bici' || i >= this.nFaros || Math.hypot(v.pos.x - foco.x, v.pos.z - foco.z) > 95) continue;
        const s = Math.sin(v.rumbo), c = Math.cos(v.rumbo), l = v.esp.largo / 2, w = v.esMoto ? 0 : v.esp.radio * 0.68, y = v.pos.y + (v.esMoto ? 0.95 : v.esp.alto ? 0.95 : 0.68);
        haces.setMatrixAt(i, m.makeRotationY(v.rumbo).setPosition(v.pos.x + s * l, v.pos.y + 0.045, v.pos.z + c * l));
        [[l + 0.06, w], [l + 0.06, -w], [-l - 0.06, w], [-l - 0.06, -w]].forEach(([a, b], q) => {
          const rojo = q > 1, frena = v.ctrl.gas < 0 || v.ctrl.mano;
          P.setXYZ(i * 4 + q, v.pos.x + s * a + c * b, y + (rojo ? 0.05 : 0), v.pos.z + c * a - s * b);
          if (rojo) K.setXYZ(i * 4 + q, frena ? 1 : 0.4, 0.03, 0.02); else K.setXYZ(i * 4 + q, 1, 0.93, 0.78);
        });
        const veloz = clamp((v.rapidez - 7) / 16, 0, 1);
        estelas.setMatrixAt(i, m.makeRotationY(v.rumbo).scale(_v.set(v.esMoto ? 0.22 : w * 2.3, 1, 0.01 + veloz * 5.5)).setPosition(v.pos.x - s * (l + 0.05), y, v.pos.z - c * (l + 0.05)));
        if (v.conductor === 'jugador') {
          faro.position.set(v.pos.x + s * l, y + 0.2, v.pos.z + c * l);
          faro.target.position.set(v.pos.x + s * (l + 14), 0, v.pos.z + c * (l + 14));
          faro.intensity = 150 * N;
        }
        i++;
      }
    }
    for (let k = i; k < this.nFaros; k++) {
      haces.setMatrixAt(k, m.makeScale(0, 0, 0));
      estelas.setMatrixAt(k, m);
      for (let q = 0; q < 4; q++) P.setXYZ(k * 4 + q, 0, -50, 0);
    }
    haces.instanceMatrix.needsUpdate = estelas.instanceMatrix.needsUpdate = P.needsUpdate = K.needsUpdate = true;
  }
}
