/** Cuánto dibuja el juego. En teléfonos arranca en "movil"; el resto, en "normal". */
export const NIVELES = {
  // px: resolución por punto de pantalla · sombra: tamaño del mapa, radio en metros y cada cuántos cuadros se rehace
  // menuda: si molduras, macetas y demás detalles también echan sombra
  // lejos / niebla: hasta dónde se ve · gente: fracción de peatones y bailarines · luces: puntuales que quedan prendidas
  movil: { nombre: 'Ultra Fluido', px: 1.25, sombra: [1024, 24, 2], menuda: false, lejos: 290, niebla: [75, 275], gente: 0.5, verGente: 60, verCarros: 110, verFiesta: 90, salto: 3, trafico: 4, rutas: 1, luces: { fiesta: 0, poste: 1 }, mapa: 3 },
  normal: { nombre: 'Normal', px: 1.5, sombra: [2048, 58, 1], menuda: true, lejos: 900, niebla: [170, 820], gente: 1, verGente: 120, verCarros: 260, verFiesta: 400, salto: 2, trafico: 7, rutas: 2, luces: { fiesta: 3, poste: 3 }, mapa: 1 },
  alto: { nombre: 'Alto', px: 2, sombra: [4096, 78, 1], menuda: true, lejos: 900, niebla: [170, 820], gente: 1, verGente: 170, verCarros: 400, verFiesta: 400, salto: 1, trafico: 9, rutas: 2, luces: { fiesta: 3, poste: 3 }, mapa: 1 },
};
const CLAVE = 'santacruz.calidad', PISO = 0.8, TECHO = 1.5;

const guardado = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
export const recordar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin permiso para guardar */ } };

/** ¿Se maneja con el dedo? */
export const esTactil = () => matchMedia('(pointer: coarse)').matches;
export const esMovil = () => esTactil() || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

/** La calidad con la que hay que arrancar: la elegida antes o la que le toca al aparato. */
export function calidadInicial() { const g = guardado(CLAVE); return NIVELES[g] ? g : esMovil() ? 'movil' : 'normal'; }

export class Calidad {
  /** s: { render, camara, escena, mapa, npcs, trafico, barrio, vehiculos, fiestas, ciclo, ui, jugador } */
  constructor(sistemas) {
    this.s = sistemas;
    this.cuadros = this.tiempo = this.malos = this.buenos = this.n = 0;
    this.poner(calidadInicial(), false);
  }

  poner(nivel, guardar = true) {
    const N = this.N = NIVELES[nivel], { render, camara, escena, mapa, npcs, trafico, barrio, vehiculos, fiestas, ciclo, ui, jugador } = this.s, { sol, domo } = mapa.luz;
    this.nivel = nivel;
    if (guardar) recordar(CLAVE, nivel);
    this._px(N.px);

    const [tam, radio, cada] = N.sombra, k = sol.shadow.camera;
    sol.shadow.mapSize.set(tam, tam);
    sol.shadow.map?.dispose();
    sol.shadow.map = null;
    Object.assign(k, { left: -radio, right: radio, top: radio, bottom: -radio });
    k.updateProjectionMatrix();
    for (const o of escena.children) if (o.name.startsWith('barrio-color')) o.castShadow = N.menuda;
    render.shadowMap.autoUpdate = cada === 1;
    render.shadowMap.needsUpdate = true;

    // Lo que queda detrás de la niebla no se dibuja; el cielo se encoge para caber y se ve igual
    camara.cam.far = N.lejos;
    camara.cam.updateProjectionMatrix();
    ciclo.niebla = N.niebla;
    domo.scale.setScalar(Math.min(1, N.lejos / 720));

    npcs.limitar(N.gente);
    npcs.ver = N.verGente;
    this.s.audio.ligero = this.s.ambiente.ligero = this.s.efectos.ligero = nivel === 'movil';
    npcs.salto = N.salto;
    vehiculos.ver = N.verCarros;
    trafico.limitar(N.trafico, jugador.pos);
    barrio.limitar(N.rutas, this.s);
    this.s.policia.rondas = nivel === 'movil' ? 1 : 2;
    for (const f of fiestas) f.luces.forEach((l, i) => { l.visible = i < N.luces.fiesta; });
    ciclo.prestadas.forEach((p, i) => { p.l.visible = i < N.luces.poste; });
    ui.cadaMapa = N.mapa;
  }

  _px(v) { this.px = v; this.s.render.setPixelRatio(Math.min(devicePixelRatio, v)); }

  /** Cada cuadro: sombras salteadas y, en móvil, resolución que se acomoda sola a lo que aguante el teléfono. */
  cuadro(dt) {
    const cada = this.N.sombra[2];
    if (cada > 1) this.s.render.shadowMap.needsUpdate = this.n++ % cada === 0;
    if (this.nivel !== 'movil' || dt > 0.25) return;
    this.cuadros++;
    if ((this.tiempo += dt) < 1.5) return;
    const fps = this.cuadros / this.tiempo;
    this.cuadros = this.tiempo = 0;
    if (this.prueba) { // ¿sirvió bajar la nitidez? Si no, lo lento es el procesador: se devuelve
      if (fps < this.prueba.fps * 1.08) { this._px(this.prueba.px); this.quieta = 20; }
      this.prueba = null;
      return;
    }
    if (this.quieta > 0) { this.quieta--; return; }
    this.malos = fps < 42 ? this.malos + 1 : 0;
    this.buenos = fps > 56 ? this.buenos + 1 : 0;
    if (this.malos >= 2 && this.px > PISO) { this.prueba = { fps, px: this.px }; this._px(Math.max(PISO, this.px - 0.15)); this.malos = 0; this.tope = this.px; }
    else if (this.buenos >= 8 && this.px < (this.tope ?? TECHO)) { this._px(Math.min(this.tope ?? TECHO, this.px + 0.1)); this.buenos = 0; }
  }
}
