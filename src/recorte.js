import * as THREE from 'three';

const CADA = 12; // cuadros entre una revisión y otra
/** Capas del barrio que son puro detalle: de lejos no se distinguen y cada una es una llamada de dibujo. */
const DETALLE = /^barrio-(fino|pintura|hojitas|monte|celosia|malla)-/;
/** Las que se ven un poco más lejos, pero no al final de la calle: ropa tendida, bloques calados y santamarías. */
const MENOR = /^barrio-(tela|calado|santamaria)-/;
const _c = new THREE.Vector3();

/**
 * Deja de dibujar lo pequeño que está lejos: letreros, sillas, bolsas, matas de monte…
 * Usa las capas (layers) y no `visible`, para no pelear con los sistemas que prenden y apagan sus propias mallas.
 */
export class Recorte {
  constructor(escena) {
    this.lista = [];
    this.lejos = Infinity; // m; lo pone calidad.js
    this.n = 0;
    const mirar = (o) => {
      if (Object.hasOwn(o, 'updateMatrixWorld')) return; // muñecos, carros y casas por dentro ya se ocultan solos
      if ((o.isMesh || o.isLine) && !o.isInstancedMesh && !o.isSkinnedMesh && o.frustumCulled) {
        o.geometry.boundingSphere ?? o.geometry.computeBoundingSphere();
        const r = o.geometry.boundingSphere.radius, fino = DETALLE.test(o.name), menor = MENOR.test(o.name);
        if (menor) this.lista.push({ o, r, k: 1.4 });
        else if (fino || (r < 9 && !o.name.startsWith('barrio-'))) this.lista.push({ o, r, k: fino ? 0.8 : r < 0.6 ? 0.45 : r < 2 ? 0.75 : 1.3 });
      }
      for (const h of o.children) mirar(h);
    };
    for (const o of escena.children) if (!o.isLight && o.type !== 'Sprite') mirar(o);
  }

  actualizar(foco, ya = false) {
    if (!ya && this.n++ % CADA) return;
    for (const { o, r, k } of this.lista) {
      _c.copy(o.geometry.boundingSphere.center).applyMatrix4(o.matrixWorld);
      const dx = _c.x - foco.x, dz = _c.z - foco.z, max = this.lejos * k + r;
      o.layers.mask = dx * dx + dz * dz < max * max ? 1 : 0;
    }
  }
}
