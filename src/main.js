import * as THREE from 'three';
import { crearMapa, LUGARES, superficieEn } from './map.js';
import { Entrada } from './input.js';
import { Jugador, Camara } from './player.js';
import { Vehiculos, estacionar } from './vehicles.js';
import { NPCs } from './npc.js';
import { Trafico } from './trafico.js';
import { Policia } from './police.js';
import { Fiesta, RUMBAS } from './party.js';
import { Efectos } from './effects.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';
import { Ciclo } from './ciclo.js';
import { Armas } from './armas.js';
import { Bolsillo, Consumo } from './consumo.js';
import { Contactos } from './contactos.js';
import { Encargos } from './encargos.js';
import { Mangos } from './mangos.js';
import { Interiores } from './interiores.js';
import { Barrio } from './barrio.js';
import { Juegos } from './cancha.js';
import { Voces } from './voces.js';
import { Calidad, calidadInicial, esMovil, esTactil } from './calidad.js';
import { Acciones } from './acciones.js';
import { Tactil } from './tactil.js';
import { Pantalla } from './pantalla.js';
import { Puestos } from './puestos.js';
import { Tratos } from './tratos.js';
import { Rutina } from './rutina.js';
import { Ambiente } from './ambiente.js';
import { Mandados } from './mandados.js';
import { Progreso } from './progreso.js';

const lienzo = document.getElementById('juego');
const render = new THREE.WebGLRenderer({ canvas: lienzo, antialias: calidadInicial() !== 'movil', powerPreference: 'high-performance' });
render.shadowMap.enabled = true;
render.shadowMap.type = THREE.PCFShadowMap;
render.toneMapping = THREE.ACESFilmicToneMapping;
render.toneMappingExposure = 0.92;

const escena = new THREE.Scene();
const mapa = crearMapa(escena);
const entrada = new Entrada(lienzo);
const camara = new Camara(innerWidth / innerHeight);
const audio = new Audio();
const ui = new UI(mapa);
const efectos = new Efectos(escena);
const vehiculos = new Vehiculos(escena);
estacionar(vehiculos);
const trafico = new Trafico(vehiculos);
const npcs = new NPCs(escena);
const fiestas = RUMBAS.map((r) => new Fiesta(escena, mapa.colisiones, npcs, r));
const jugador = new Jugador(escena);
const policia = new Policia(escena, vehiculos);
const interiores = new Interiores(escena, mapa, jugador); // antes que el ciclo: agrega los bombillos de adentro
const ciclo = new Ciclo(escena, mapa);
ciclo.render = render;
const bolsillo = new Bolsillo();
const armas = new Armas(jugador, camara);
const consumo = new Consumo(jugador, bolsillo);
const contactos = new Contactos(escena, npcs);
const encargos = new Encargos(escena, jugador);
const mangos = new Mangos(escena, mapa.mangos, jugador);
const juegos = new Juegos(escena, mapa.colisiones, npcs, jugador, ui);
const puestos = new Puestos(escena, mapa.colisiones, npcs, interiores.puertas, ui);
const tratos = new Tratos(npcs);
const voces = new Voces(audio, ui);
const mandados = new Mandados(escena, npcs);
const ambiente = new Ambiente(escena, mapa);
const progreso = new Progreso({ bolsillo, armas, ciclo, encargos, juegos, ui });
npcs.puertas = interiores.puertas;
ui.alAvisar = (tipo) => tipo && audio.aviso(tipo === 'bien');

/** Lo que cada sistema necesita de los demás. */
const mundo = {
  escena, colisiones: mapa.colisiones, efectos, vehiculos, trafico, npcs, fiestas, jugador, policia, audio, ui, camara,
  ciclo, bolsillo, armas, consumo, encargos, juegos, voces, puestos, tratos, mandados, progreso, ambiente, liberarCursor, saludar,
  alAtropellar(v, n) {
    audio.choque(n.pos, 5);
    if (v.conductor !== 'jugador') return;
    policia.crimen(1, '¡Atropellaste a alguien!', mundo, 0.6);
    npcs.asustar(n.pos.x, n.pos.z, 22);
  },
};

const barrio = mundo.barrio = new Barrio(escena, mundo);
// Un peo lo sienten también los choferes, las rumbas y los perros
npcs.oyentes.push((x, z, radio, tipo) => {
  trafico.asustar(x, z, radio, tipo, mundo);
  for (const f of fiestas) f.asustar(x, z, radio, tipo);
  ambiente.asustar(x, z, radio);
});

/** Saludar a quien esté cerca: contestan, y de vez en cuando suma respeto. */
let proximoSaludo = 0;
function saludar() {
  const J = jugador.pos, cerca = npcs.lista.filter((n) => n.modo !== 'caido' && n.modo !== 'huye' && Math.hypot(n.pos.x - J.x, n.pos.z - J.z) < 6);
  if (!cerca.length || jugador.vehiculo || jugador.adentro) return false;
  jugador.gesto('saludar', 1.3, false);
  for (const n of cerca.slice(0, 4)) { n.atento = 1.6; n.mirada = { x: J.x, z: J.z }; if (!n.sentado) n.saluda = 1.3; }
  voces.vecino('saludo', J, cerca[0].nombre ?? 'Vecino');
  if (t > proximoSaludo && !policia.estrellas) { proximoSaludo = t + 60; progreso.sumar(1); }
  return true;
}
/** Lo que se hace con E: cada sistema dice qué ofrece donde está parado el jugador, y gana lo más cercano. */
let opcion = null; // la de este momento; se busca una vez por cuadro
/** Con un panel abierto (cartas o puesto), el teclado es del panel. */
const ocupado = () => juegos.jugandoCartas || !!puestos.abierto;
const conOpciones = [encargos, mandados, puestos, tratos, juegos, interiores, contactos, mangos, armas, ...fiestas];
function buscarOpcion() {
  if (jugador.vehiculo || jugador.accion?.quieto || ocupado() || juegos.conBalon) return null;
  let mejor = null;
  for (const s of conOpciones) { const o = s.opcion(mundo); if (o && (!mejor || o.d < mejor.d)) mejor = o; }
  return mejor;
}

let estado = 'inicio'; // inicio | jugando | pausa | fin. Va antes de Pantalla: en vertical, esta pide pausa al crearse

// ───────── Teléfono: calidad, controles táctiles y pantalla ─────────
const calidad = new Calidad({ render, camara, escena, mapa, npcs, trafico, barrio, vehiculos, fiestas, ciclo, ui, jugador, policia, audio, ambiente, efectos });
const rutina = new Rutina({ ciclo, npcs, fiestas, trafico, barrio, puestos, mandados, ui });
const acciones = new Acciones({ entrada, mapa, contactos, mangos, interiores, juegos, fiestas, puestos, tratos, mandados }, mundo);
const tactil = new Tactil(ui.raiz, entrada, acciones);
const pantalla = new Pantalla(ui.raiz, () => tactil.activo || esTactil(), () => pausar(), (t) => ui.aviso(t));
const mostrarOpciones = () => ui.opciones({ calidad: calidad.nivel, tactil: tactil.activo, completa: pantalla.sePuede ? pantalla.completa : null, aparato: esMovil() });
const ponerTactil = (si) => { tactil.mostrar(si); mostrarOpciones(); };
ui.conectar({
  calidad: (n) => { calidad.poner(n); mostrarOpciones(); },
  tocar: () => ponerTactil(!tactil.activo),
  completa: () => pantalla.alternar(),
  pausa: () => pausar(),
  nueva: () => progreso.empezarDeCero(),
});
ui.partida(progreso);
pantalla.alCambiar(mostrarOpciones);
ponerTactil(esTactil());
// Una laptop con pantalla táctil: los controles aparecen con el primer toque sobre el juego
lienzo.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !esMovil()) ponerTactil(true); });

/** Mientras está dentro de una casa, el resto del barrio lo ubica en la puerta por la que entró. */
const afuera = Object.create(jugador, {
  pos: { get: () => jugador.afuera }, vel: { value: new THREE.Vector3() }, vehiculo: { value: null },
});
const mundoAfuera = Object.create(mundo, { jugador: { value: afuera } });
const visible = () => (jugador.adentro ? afuera : jugador);

// ───────── Subir y bajar ─────────
function montarse(v) {
  const conChofer = v.conductor === 'npc';
  const { x, z } = v.pos;
  const vistos = npcs.testigos(x, z, mapa.colisiones);
  if (conChofer) {
    // Al chofer lo bajan y sale corriendo
    trafico.soltar(v);
    v.bajar();
    v.vel.multiplyScalar(0.3);
    const l = v.esp.radio + 0.7, n = npcs.agregar(x + Math.cos(v.rumbo) * l, z - Math.sin(v.rumbo) * l, 'huye');
    Object.assign(n, { base: 'parado', reloj: 7, huyeDe: { x, z } });
  }
  jugador.subir(v);
  audio.puerta();
  if (!v.robado) {
    v.robado = true;
    if (conChofer) policia.crimen(1, `Le quitaste ${v.esMoto ? 'la moto' : 'el carro'} al chofer`, mundo, 0.7);
    else if (vistos || policia.mirando()) policia.crimen(1, '¡Te vieron robando!', mundo, 0.5);
    else ui.aviso('Nadie te vio', 'bien');
    if (conChofer || vistos) npcs.asustar(x, z, 16);
  }
}

// ───────── Delitos al volante ─────────
let reposoChoque = 0;
let empujado = 0;
function vigilarManejo(dt) {
  const v = jugador.vehiculo;
  reposoChoque -= dt;
  for (const o of vehiculos.lista) {
    if (o.roza > 4 && Math.hypot(o.pos.x - jugador.pos.x, o.pos.z - jugador.pos.z) < 60) { // raspando lata
      const p = o.rozaEn;
      efectos.roce(p.x, p.y, p.z, o.vel.x, o.vel.z);
      audio.roce(p, o.roza);
      if (o === v) camara.sacudida = Math.max(camara.sacudida, 0.12);
    }
    if (o.golpe > 2.4 && o.trafico) trafico.chocar(o, o.golpe, mundo);
    if (o.golpe < 3.2 || (o !== v && Math.hypot(o.pos.x - jugador.pos.x, o.pos.z - jugador.pos.z) > 60)) continue;
    if ((o.reposo ?? 0) > performance.now()) continue;
    o.reposo = performance.now() + 220;
    audio.choque(o.pos, o.golpe);
    const s = Math.sin(o.rumbo) * o.esp.largo * 0.5, k = Math.cos(o.rumbo) * o.esp.largo * 0.5;
    efectos.chispas(o.pos.x + s, o.pos.y + 0.5, o.pos.z + k, Math.min(12, Math.round(o.golpe)));
  }
  if (!v) return;
  if (v.golpe > 3) camara.sacudida = Math.min(1, v.golpe / 16);
  // Si te embisten, ni ese choque ni la pared contra la que te mandan son delito tuyo
  if (v.golpe > 3 && v.golpeA && !v.culpa) empujado = 1.5; else empujado -= dt;
  if (v.golpe > 8.5 && empujado <= 0 && reposoChoque <= 0) {
    reposoChoque = 1.4;
    const aPolicia = v.golpeA?.conductor === 'policia';
    // Un roce no es delito: cuenta lo que vean, y solo un golpe duro vale una estrella de una vez
    if (aPolicia) { if (v.golpe > 11) policia.delito(1, '¡Chocaste una patrulla!', mundo); else policia.sospechar(0.7, '¡Chocaste una patrulla!', mundo); }
    else if (policia.estrellas < 3) { if (v.golpe > 14) policia.crimen(1, 'Choque fuerte', mundo, 0.25); else policia.sospechar(0.4, 'Manejo peligroso', mundo); }
  }
  if (v.ctrl.provocar && policia.estrellas < 3) policia.sospechar(0.5 * dt, 'Estás provocando a la policía', mundo);
}

// ───────── Rumbas ─────────
let rumbaActual = null;
function anunciarRumba() {
  const f = fiestas.find((o) => Math.hypot(o.pos.x - jugador.pos.x, o.pos.z - jugador.pos.z) < (o === rumbaActual ? 26 : 17)) ?? null;
  if (f && f !== rumbaActual) {
    const r = audio.rumbas.find((o) => o.fiesta === f);
    ui.aviso(f.animo <= 0 ? `${f.nombre}: ahora está recogida, arranca por la tarde` : r ? `${f.nombre}: ${r.suena}` : f.nombre);
  }
  rumbaActual = f;
}

// ───────── Bucle ─────────
let t = 0;
let previo = performance.now();
let tuvoPuntero = false;

function paso(dt) {
  if (!ocupado()) jugador.actualizar(dt, entrada, camara.yaw, mundo, camara.pitch);
  trafico.actualizar(dt, mundo);
  const preso = policia.actualizar(dt, t, jugador.adentro ? mundoAfuera : mundo);
  vehiculos.actualizar(dt, mundo);
  jugador.sincronizar();
  vigilarManejo(dt);
  npcs.actualizar(dt, mundo);
  efectos.actualizar(dt);
  if (jugador.vida <= 0) terminar('herido'); else if (preso) terminar('preso');
}

/** Se acabó la carrera: preso o herido, y de vuelta a la cancha. */
function terminar(como) {
  estado = 'fin';
  juegos.mesa.cerrar();
  juegos.soltar();
  puestos.cancelar();
  const perdido = progreso.castigo(como, policia.estrellas, tratos); // multa, decomiso y horas que pasan
  encargos.cancelar();
  mandados.cancelar();
  ui.fin(como, perdido);
  audio.aviso(false);
  setTimeout(() => {
    policia.limpiar();
    consumo.limpiar();
    interiores.ocultar();
    jugador.reaparecer();
    camara.reiniciar(jugador.rumbo);
    entrada.soltar();
    rutina.aplicar(true, jugador.pos);
    ui.fin('');
    if (estado === 'fin') estado = 'jugando';
  }, 4200);
}

function cuadro(ahora) {
  const dt = Math.min(0.066, Math.max(0, (ahora - previo) / 1000));
  calidad.cuadro((ahora - previo) / 1000);
  previo = ahora;
  avanzar(dt);
  render.render(escena, camara.cam);
}

let cuenta = 0, gente = 0, piso = 'acera'; // lo que oye el fondo: se mira dos veces por segundo
let quiere = 0; // s que le quedan a una E apretada antes de tiempo
const marcas = [];
const marcasContactos = contactos.lista.map((n) => ({ get x() { return n.pos.x; }, get z() { return n.pos.z; }, color: n.contacto === 'quimico' ? '#6fe0d4' : '#ffffff', r: 7, borde: false }));
function avanzar(dt) {
  let accion = '', carro = null;
  if (entrada.pulsada('Tab')) ui.alternarAyuda();
  if (entrada.pulsada('KeyM')) ui.aviso(audio.silenciar() ? 'Sonido apagado' : 'Sonido encendido');
  if (estado !== 'pausa') {
    t += dt;
    for (const f of fiestas) f.compas = audio.pulso(f);
    if (estado === 'jugando') {
      const v = jugador.vehiculo;
      if (entrada.pulsada('KeyZ') && !ocupado()) liberarCursor(!entrada.suelto);
      if (entrada.pulsada('KeyT') && !ocupado()) { ciclo.adelantar(); ui.aviso('Pasan las horas…'); }
      if (entrada.pulsada('KeyV') && !ocupado() && !saludar()) jugador.gesto('celebrar', 1.5, false);
      if (entrada.pulsada('KeyN') && !ocupado()) acciones.hacer(jugador.vehiculo ? 'carrera' : 'mandado');
      if (entrada.pulsada('KeyB') && !ocupado()) acciones.hacer('puesto');
      if (entrada.pulsada('KeyX') && !ocupado()) acciones.hacer('trato');
      const op = opcion;
      quiere = entrada.pulsada('KeyE') ? 0.3 : quiere - dt; // E apretada un pelo antes de llegar también vale
      if (op && (quiere > 0 || (entrada.pulsada('Clic') && !armas.enMano))) { quiere = 0; op.hacer(); entrada.nuevas.delete('KeyE'); entrada.nuevas.delete('Clic'); }
      const enMesa = ocupado();
      puestos.actualizar(dt, entrada, mundo);
      tratos.actualizar(dt, mundo);
      juegos.actualizar(dt, entrada, mundo);
      if (!enMesa) {
        if (!juegos.conBalon) armas.actualizar(dt, entrada, mundo);
        consumo.actualizar(dt, entrada, mundo);
      }
      encargos.actualizar(dt, entrada, mundo, t);
      mangos.actualizar(dt, mundo);
      mandados.actualizar(dt, mundo);
      if (entrada.pulsada('KeyF') && !enMesa && !jugador.adentro) {
        if (v) {
          if (jugador.bajar(mundo)) audio.puerta();
          else if (v.rapidez > 7) jugador.porBajar = true; // frena solo y se baja
          else ui.aviso('No hay espacio para bajarte');
        } else {
          const c = vehiculos.cercano(jugador.pos.x, jugador.pos.z);
          if (c) montarse(c);
        }
      }
      if (jugador.porBajar && jugador.vehiculo && jugador.vehiculo.rapidez < 5) { if (jugador.bajar(mundo)) audio.puerta(); else jugador.porBajar = false; }
      if (v && entrada.pulsada('KeyH')) { audio.corneta(v.pos, v.esMoto); }
      const n = dt > 0.022 ? Math.ceil(dt / 0.0167) : 1; // pasos cortos para que la física sea estable
      for (let i = 0; i < n && estado === 'jugando'; i++) { paso(dt / n); entrada.nuevas.clear(); }
      if (!jugador.vehiculo && !jugador.adentro && !ocupado()) {
        const c = carro = vehiculos.cercano(jugador.pos.x, jugador.pos.z);
        if (c) accion = `${entrada.tactil ? '' : 'F   '}${c.robado || !c.conductor ? 'Subirte a' : 'Quitarle'} ${c.esMoto ? 'la' : 'el'} ${c.nombre}`;
      }
      opcion = buscarOpcion();
      if (opcion) accion = `${entrada.tactil ? '' : 'E   '}${opcion.texto}${accion ? `     ${accion}` : ''}`;
      const guia = acciones.actualizar();
      accion = accion || (ocupado() ? '' : puestos.texto(mundo) || mandados.texto(mundo) || guia);
      camara.actualizar(dt, entrada, jugador, mapa.colisiones);
      if (estado === 'jugando') progreso.actualizar(dt, policia);
    } else if (estado === 'inicio') {
      // Paseo de cámara alrededor de la cancha detrás de la portada
      npcs.actualizar(dt, mundo);
      const a = t * 0.06 + 0.4;
      camara.cam.position.set(33 + Math.sin(a) * 34, 11, -10 + Math.cos(a) * 26);
      camara.cam.lookAt(33, 1.5, -13);
    }
    rutina.actualizar(dt, estado === 'inicio' ? LUGARES.cancha : visible().pos, estado === 'jugando');
    barrio.actualizar(dt, mundo);
    ambiente.actualizar(dt, mundo, !!jugador.adentro);
    interiores.actualizar(dt);
    for (const f of fiestas) f.actualizar(dt, ciclo.noche, estado === 'inicio' ? LUGARES.cancha : jugador.pos, calidad.N.verFiesta);
    if (estado === 'jugando') { if (!jugador.adentro) anunciarRumba(); voces.actualizar(dt, mundo); }
    ciclo.actualizar(dt, estado === 'inicio' ? LUGARES.cancha : jugador.pos, vehiculos, t, !!jugador.adentro);
    mapa.actualizar(t, estado === 'inicio' ? LUGARES.cancha : jugador.pos);
  }
  if ((cuenta -= dt) <= 0) { cuenta = 0.5; const J = visible().pos; gente = npcs.lista.reduce((s, n) => s + (Math.hypot(n.pos.x - J.x, n.pos.z - J.z) < 22 ? 1 : 0), 0); piso = superficieEn(J.x, J.z); }
  audio.actualizar(dt, { jugador: visible(), camYaw: camara.yaw, vehiculos, patrullas: policia.patrullas, ambiente: estado === 'jugando' ? { jugador, adentro: interiores.dentroDe, ciclo, fiestas, gente, piso } : null });
  const hayOpcion = !!opcion && estado === 'jugando';
  tactil.actualizar({ vehiculo: jugador.vehiculo, conBalon: juegos.conBalon, enMano: armas.enMano, hayOpcion, hayVehiculo: !!carro, jugandoCartas: ocupado() });
  marcas.length = 0;
  marcas.push(...encargos.marcas(), ...marcasContactos, ...puestos.marcas(), ...tratos.marcas(bolsillo), ...mandados.marcas());
  for (const { v } of trafico.lista) if (v.conductor === 'policia') marcas.push({ x: v.pos.x, z: v.pos.z, color: '#7fb2ff', r: 7, borde: false }); // las de ronda
  if (acciones.guia) marcas.push(acciones.marca);
  ui.actualizar({ jugador: visible(), policia, accion, hayOpcion, camYaw: camara.yaw, t, bolsillo, armas, encargos, ciclo, suelto: entrada.suelto, marcas, tratos, progreso, mandados });
  entrada.finCuadro();
}

// ───────── Inicio, pausa y puntero ─────────
function capturar() {
  if (entrada.tactil || esTactil()) return; // con los dedos no hay ratón que capturar
  // Si el navegador no deja capturar el puntero, el juego sigue igual con el ratón libre
  try { lienzo.requestPointerLock()?.catch?.(() => {}); } catch { /* sin captura */ }
}
/** Suelta el ratón para tocar los botones o las cartas sin pausar el juego, y lo vuelve a capturar. */
function liberarCursor(si) {
  entrada.suelto = si;
  if (si) document.exitPointerLock?.(); else capturar();
}
ui.alTocar = (tecla) => { if (estado === 'jugando') entrada.tocar(tecla); };
function jugar() {
  if (estado === 'jugando' || estado === 'fin') return;
  audio.iniciar(fiestas);
  audio.pausar(false);
  estado = 'jugando';
  entrada.activa = true;
  entrada.soltar();
  ui.portada(false);
  if (!ocupado()) liberarCursor(false);
}
function pausar() {
  if (estado !== 'jugando') return;
  estado = 'pausa';
  entrada.activa = false;
  entrada.soltar();
  audio.pausar(true);
  progreso.guardar();
  ui.partida(progreso);
  ui.portada(true, true);
}
ui.el.portada.addEventListener('click', jugar);
lienzo.addEventListener('click', () => { if (estado === 'jugando' && !document.pointerLockElement && !ocupado()) liberarCursor(false); });
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement) tuvoPuntero = true;
  else if (tuvoPuntero) { tuvoPuntero = false; if (!entrada.suelto) pausar(); }
});
addEventListener('keydown', (e) => { if (e.code === 'Escape' && !document.pointerLockElement && !ocupado()) pausar(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pausar(); });
// Tocar cualquier cosa despierta el sonido si el teléfono lo durmió
for (const e of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, () => { if (estado === 'jugando') audio.despertar(); }, { capture: true, passive: true });
addEventListener('pagehide', () => { if (estado !== 'inicio') progreso.guardar(); });
addEventListener('resize', ajustar);
addEventListener('orientationchange', () => setTimeout(ajustar, 300)); // iOS avisa antes de cambiar el tamaño
function ajustar() {
  render.setSize(innerWidth, innerHeight, false);
  camara.cam.aspect = innerWidth / innerHeight;
  camara.cam.updateProjectionMatrix();
}
ajustar();
render.setAnimationLoop(cuadro);

// Solo en desarrollo: acceso desde la consola del navegador
if (import.meta.env.DEV) window.juego = { mundo, rutina, ambiente, mandados, progreso, barrio, interiores, contactos, mangos, camara, render, calidad, tactil, acciones, puestos, tratos, audio, pantalla, entrada, avanzar, montarse, get estado() { return estado; } };
