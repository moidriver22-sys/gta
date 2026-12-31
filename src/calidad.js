/** Cuánto dibuja el juego. En teléfonos arranca en "movil"; el resto, en "normal". */
export const NIVELES = {
  // px: resolución por punto de pantalla · sombra: tamaño del mapa, radio en metros y cada cuántos cuadros se rehace
  // menuda: si molduras, macetas y demás detalles también echan sombra
  // lejos / niebla: hasta dónde se ve · gente: fracción de peatones y bailarines · luces: puntuales que quedan prendidas
  // detalle: m a los que deja de dibujarse lo pequeño · relieve: textura de relieve en los muros · panel / mapa: cada cuántos cuadros se refrescan los datos y el minimapa
  // rivales: enemigos a la vez en la calle
  // luces.moviles: el faro y las luces de la patrulla alumbran de verdad (si no, solo brillan)
  movil: { nombre: 'Ultra Fluido', px: 1, sombra: null, menuda: false, relieve: false, nubes: 5, lejos: 225, niebla: [65, 212], detalle: 62, gente: 0.42, rivales: 4, verGente: 50, verCarros: 95, verFiesta: 80, salto: 3, trafico: 3, rutas: 1, luces: { fiesta: 0, poste: 1, moviles: false }, panel: 3, mapa: 6 },
  normal: { nombre: 'Normal', px: 1.5, sombra: [2048, 58, 1], menuda: true, relieve: true, nubes: 11, lejos: 900, niebla: [170, 820], detalle: 150, gente: 1, rivales: 7, verGente: 120, verCarros: 260, verFiesta: 260, salto: 2, trafico: 7, rutas: 2, luces: { fiesta: 3, poste: 3, moviles: true }, panel: 2, mapa: 2 },
  alto: { nombre: 'Alto', px: 2, sombra: [4096, 78, 1], menuda: true, relieve: true, nubes: 11, lejos: 900, niebla: [170, 820], detalle: 260, gente: 1, rivales: 9, verGente: 170, verCarros: 400, verFiesta: 400, salto: 1, trafico: 9, rutas: 2, luces: { fiesta: 3, poste: 3, moviles: true }, panel: 2, mapa: 2 },
};
/** En un teléfono o tableta, "Normal" y "Alto" también se moderan: nunca más de 1.5 de nitidez, ni sombras ni luces de computadora. */
const EN_MOVIL = {
  normal: { px: 1.35, sombra: [1024, 28, 2], lejos: 480, niebla: [110, 450], detalle: 90, gente: 0.7, rivales: 5, verGente: 75, verCarros: 150, verFiesta: 120, trafico: 5, luces: { fiesta: 1, poste: 1, moviles: true }, panel: 2, mapa: 3 },
  alto: { px: 1.5, sombra: [2048, 42, 2], lejos: 700, niebla: [140, 640], detalle: 130, gente: 0.85, rivales: 6, verGente: 100, verCarros: 200, verFiesta: 180, trafico: 7, luces: { fiesta: 1, poste: 2, moviles: true }, panel: 2, mapa: 2 },
};
const CLAVE = 'santacruz.calidad', PISO = 0.7;

const guardado = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
export const recordar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin permiso para guardar */ } };

/** ¿Se maneja con el dedo? */
export const esTactil = () => matchMedia('(pointer: coarse)').matches;
export const esMovil = () => esTactil() || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

/** La calidad con la que hay que arrancar: la elegida antes o la que le toca al aparato. */
export function calidadInicial() { const g = guardado(CLAVE); return NIVELES[g] ? g : esMovil() ? 'movil' : 'normal'; }

export class Calidad {
  /** s: { render, camara, escena, mapa, npcs, trafico, barrio, vehiculos, fiestas, ciclo, ui, jugador, recorte, sombras… } */
  constructor(sistemas) {
    this.s = sistemas;
    this.cuadros = this.tiempo = this.malos = this.buenos = this.n = 0;
    this.poner(calidadInicial(), false);
  }

  poner(nivel, guardar = true) {
    const N = this.N = { ...NIVELES[nivel], ...(esMovil() ? EN_MOVIL[nivel] : null) }, { render, camara, escena, mapa, npcs, trafico, barrio, vehiculos, fiestas, ciclo, ui, jugador } = this.s, { sol, domo } = mapa.luz;
    this.nivel = nivel;
    if (guardar) recordar(CLAVE, nivel);
    this.prueba = this.techo = null;
    this.quieta = 2; // el cambio mismo da un tirón: que no cuente
    this._px(N.px);

    // Con sombra: mapa de sombras del sol. Sin ella, manchas de contacto bajo la gente y los carros
    sol.castShadow = !!N.sombra;
    this.s.sombras.poner(!N.sombra);
    sol.shadow.map?.dispose();
    sol.shadow.map = null;
    if (N.sombra) {
      const [tam, radio, cada] = N.sombra, k = sol.shadow.camera;
      sol.shadow.mapSize.set(tam, tam);
      Object.assign(k, { left: -radio, right: radio, top: radio, bottom: -radio });
      k.updateProjectionMatrix();
      render.shadowMap.autoUpdate = cada === 1;
      render.shadowMap.needsUpdate = true;
    }
    for (const o of escena.children) if (/^barrio-(color|fino)/.test(o.name)) o.castShadow = N.menuda;
    for (const m of Object.values(mapa.mats)) {
      const b = m.userData.relieve ??= m.bumpMap ?? null, quiero = N.relieve ? b : null;
      if (b && m.bumpMap !== quiero) { m.bumpMap = quiero; m.needsUpdate = true; }
    }
    mapa.luz.nubes.children.forEach((o, i) => { o.visible = i < N.nubes; });
    this.s.recorte.lejos = N.detalle;
    this.s.recorte.actualizar(jugador.pos, true);

    // Lo que queda detrás de la niebla no se dibuja; el cielo se encoge para caber y se ve igual
    camara.cam.far = N.lejos;
    camara.cam.updateProjectionMatrix();
    ciclo.niebla = N.niebla;
    domo.scale.setScalar(Math.min(1, N.lejos / 720));

    npcs.limitar(N.gente);
    npcs.ver = N.verGente;
    this.s.audio.ligero = this.s.ambiente.ligero = this.s.efectos.ligero = nivel === 'movil';
    npcs.salto = N.salto;
    vehiculos.ver = this.s.multi.ver = N.verCarros;
    trafico.limitar(N.trafico, jugador.pos);
    barrio.limitar(N.rutas, this.s);
    this.s.rivales.tope = N.rivales;
    this.s.rivales.topePanas = nivel === 'movil' ? 1 : 2;
    this.s.policia.rondas = nivel === 'movil' ? 1 : 2;
    for (const f of fiestas) f.luces.forEach((l, i) => { l.visible = i < N.luces.fiesta; });
    ciclo.prestadas.forEach((p, i) => { p.l.visible = i < N.luces.poste; });
    for (const l of [...this.s.policia.luces, ciclo.faro]) l.visible = N.luces.moviles;
    ui.cadaMapa = N.mapa;
    ui.cadaPanel = N.panel;
  }

  _px(v) { this.px = v; this.s.render.setPixelRatio(Math.min(devicePixelRatio, v)); }

  /** Cada cuadro: sombras salteadas y, en teléfonos, resolución que baja sola si no aguanta (nunca pasa del tope del nivel). */
  cuadro(dt) {
    const cada = this.N.sombra?.[2] ?? 1;
    if (cada > 1) this.s.render.shadowMap.needsUpdate = this.n++ % cada === 0;
    if ((this.nivel !== 'movil' && !esMovil()) || dt > 0.25) return;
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
    if (this.malos >= 2 && this.px > PISO) { this.prueba = { fps, px: this.px }; this._px(Math.max(PISO, this.px - 0.15)); this.malos = 0; this.techo = this.px; }
    else if (this.buenos >= 8 && this.px < (this.techo ?? this.N.px)) { this._px(Math.min(this.techo ?? this.N.px, this.px + 0.1)); this.buenos = 0; }
  }
}
