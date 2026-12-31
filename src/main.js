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
import { RobRun } from './robrun.js';
import { Mangos } from './mangos.js';
import { Interiores } from './interiores.js';
import { Barrio } from './barrio.js';
import { Juegos } from './cancha.js';
import { Voces } from './voces.js';
import { Calidad, NIVELES, esMovil, esTactil, recordar } from './calidad.js';
import { Acciones } from './acciones.js';
import { Tactil } from './tactil.js';
import { Pantalla } from './pantalla.js';
import { Instalar } from './instalar.js';
import { Puestos } from './puestos.js';
import { Tratos } from './tratos.js';
import { Rutina } from './rutina.js';
import { Ambiente } from './ambiente.js';
import { Mandados } from './mandados.js';
import { Progreso } from './progreso.js';
import { Recorte } from './recorte.js';
import { Sombras } from './sombras.js';
import { mirarDesde } from './vista.js';
import { HAY_RED, Multijugador } from './multiplayer.js';
import { micro, canalDe } from './remotos.js';
import { Voz } from './voice.js';
import { Sala } from './sala.js';
import { Vestibulo } from './vestibulo.js';
import { Cartel } from './cartel.js';
import { Turno } from './turno.js';
import { Carcel } from './carcel.js';
import { Movidas } from './movidas.js';
import { Minitecas } from './minitecas.js';
import { ZULIA, zonaDe } from './lugares.js';
import { Rivales } from './rivales.js';
import { Pasajeros } from './pasajeros.js';
import { Modos } from './modos.js';
import { ARSENAL, ORDEN } from './arsenal.js';
import { meDieron } from './tiros.js';
import { MARCA_MUNDO } from './multiplayer.js';

const lienzo = document.getElementById('juego');
// El suavizado va siempre: con la nitidez en 1.0 hace falta, y en la tarjeta de un teléfono cuesta mucho menos que subir la resolución
const render = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, powerPreference: 'high-performance' });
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
const encargos = new RobRun(escena, jugador);
const turno = new Turno(escena), carcel = new Carcel(ui.raiz), movidas = new Movidas(ui.raiz), minitecas = new Minitecas(ui.raiz, fiestas, audio, (t) => ui.aviso(t));
const mangos = new Mangos(escena, mapa.mangos, jugador);
const juegos = new Juegos(escena, mapa.colisiones, npcs, jugador, ui);
const puestos = new Puestos(escena, mapa.colisiones, npcs, interiores.puertas, ui);
const tratos = new Tratos(npcs);
const voces = new Voces(audio, ui);
const mandados = new Mandados(escena, npcs);
const ambiente = new Ambiente(escena, mapa);
const progreso = new Progreso({ bolsillo, armas, ciclo, encargos, juegos, ui });
const rivales = new Rivales(escena, vehiculos), modos = new Modos(escena);
npcs.puertas = interiores.puertas;
ui.alAvisar = (tipo) => tipo && audio.aviso(tipo === 'bien');

/** Lo que cada sistema necesita de los demás. */
const mundo = {
  escena, colisiones: mapa.colisiones, efectos, vehiculos, trafico, npcs, fiestas, jugador, policia, audio, ui, camara,
  ciclo, bolsillo, armas, consumo, encargos, juegos, voces, puestos, tratos, mandados, progreso, ambiente, turno, carcel, movidas, minitecas, contactos, rivales, modos, liberarCursor, saludar,
  alAtropellar(v, n) {
    audio.choque(n.pos, 5);
    if (v.conductor !== 'jugador' || (jugador.poli && n.ladron)) return;
    policia.crimen(1, '¡Atropellaste a alguien!', mundo, 0.6);
    npcs.asustar(n.pos.x, n.pos.z, 22);
  },
};

const barrio = mundo.barrio = new Barrio(escena, mundo);
// Un peo lo sienten también los choferes, las rumbas y los perros
npcs.oyentes.push((x, z, radio, tipo) => {
  trafico.asustar(x, z, radio, tipo, mundo);
  for (const f of fiestas) f.asustar(x, z, radio, tipo);
  if (tipo === 'tiros') rivales.oir(x, z);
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
let opcion = null; // la de este momento; se busca unas 20 veces por segundo, y siempre al apretar E
/** Con un panel abierto (cartas, puesto o movidas), el teclado es del panel. */
const ocupado = () => juegos.jugandoCartas || !!puestos.abierto || !!movidas.abierto || !!minitecas.abierto;
const conOpciones = [encargos, mandados, puestos, tratos, juegos, interiores, contactos, mangos, armas, minitecas, ...fiestas];
const deGuardia = [turno, juegos, interiores, mangos], enLaZulia = [carcel]; // con el uniforme puesto no hay movidas
function buscarOpcion() {
  if (jugador.vehiculo || jugador.accion?.quieto || ocupado() || juegos.conBalon) return null;
  let mejor = null;
  for (const s of carcel.activa ? enLaZulia : jugador.poli ? deGuardia : conOpciones) { const o = s.opcion(mundo); if (o && (!mejor || o.d < mejor.d)) mejor = o; }
  return mejor;
}

let estado = 'inicio'; // inicio | jugando | pausa | fin. Va antes de Pantalla: en vertical, esta pide pausa al crearse

// ───────── Jugar con amigos y chat de voz ─────────
// Sin una red configurada (ver README) no aparece nada de esto y el juego queda igual que siempre
let sala = null;
const avisoRed = (t, tipo) => ui.aviso(t, tipo), cambioRed = () => { audio.enSala = multi.dentro; if (!multi.dentro) { audio.charlar(false); miMicro.visible = false; } sala?.refrescar(); };
const voz = new Voz(audio, { cambio: () => sala?.refrescar(), aviso: avisoRed });
const multi = mundo.multi = new Multijugador(escena, { cambio: cambioRed, aviso: avisoRed, par: (r) => voz.par(r), pista: (r, p) => voz.recibir(r, p), seFue: (r) => voz.soltar(r), ficha: miFicha, cambioFicha, juego: sucesoRed, tiro: recibirTiro, dano: recibirDano, mundo: recibirMundo, grupo: () => canalDe({ poli: jugador.poli, cartel: cartel.mio, combo: multi.yo?.combo, enModo: modos.voy }) });
policia.multi = rivales.multi = modos.multi = multi;
rivales.alCaer = (q, quien) => modos.cayo(q, quien, mundo);
const pasajeros = mundo.pasajeros = new Pasajeros(mundo);
const cartel = mundo.cartel = new Cartel(multi, ui, audio), vestibulo = new Vestibulo();
/** Lo que los demás saben de mí, además de dónde estoy. */
function miFicha() { return { g: jugador.genero, r: jugador.poli ? 1 : 0, c: cartel.mio, h: encargos.ficha, s: turno.sirena ? 1 : 0, p: carcel.activa || porArrestar || detenido ? 1 : 0, e: policia.conmigo ? policia.estrellas : 0, b: policia.conmigo ? 1 : 0, a: multi.activo ? 1 : 0, m: modos.voy ? 1 : 0 }; }
/** Cambió algo de otro: suena la alarma de su golpe y se entera la guardia. */
function cambioFicha(r, antes) {
  if (r.golpe && r.golpe[0] !== antes.golpe?.[0]) encargos.sonar(r.golpe[0]);
  if (r.golpe && (r.golpe[0] !== antes.golpe?.[0] || r.golpe[1] !== antes.golpe[1])) {
    turno.alarma(r, mundo);
    if (r.golpe[1] === 2 && cartel.mio && r.cartel?.id === cartel.mio.id) ui.aviso(`${r.nombre} tiene el botín: acompáñalo a entregar`);
  }
  if (r.poli !== antes.poli) ui.aviso(r.poli ? `${r.nombre} está de guardia en PoliCarabobo` : `${r.nombre} terminó su guardia`);
  if (r.cartel?.id !== antes.cartel?.id || r.poli !== antes.poli) sala?.refrescar();
}
let detenido = false; // ya me agarraron y todavía no llego a La Zulia
let porArrestar = null, frenado = 0, estrellasDichas = 0; // me agarraron con el juego en pausa · s con el motor apagado
/** Un suceso de otro jugador. Quién puede hacer qué se revisa aquí, en el aparato del que lo recibe. */
function sucesoRed(r, que, dato) {
  if (que === 'cobro') encargos.repartir(r, dato | 0, mundo);
  else if (que === 'invita') cartel.recibir(r, dato);
  else if (que === 'preso') turno.atrapado(r, mundo);
  else if (que === 'hereda') pasajeros.heredo(r, dato | 0);
  else if (que === 'delito') policia.recibirDelito(r, dato, mundo);
  else if (que === 'enfria') policia.recibirEnfria(r);
  else if (que === 'pide') modos.recibirPide(r, dato, mundo);
  else if (r.poli && !jugador.poli && !carcel.activa && !porArrestar && (estado === 'jugando' || estado === 'pausa') && !jugador.adentro && (encargos.ficha || policia.conmigo)) {
    const d = Math.hypot(r.pos.x - jugador.pos.x, r.pos.z - jugador.pos.z);
    if (que === 'arresto' && d < 7 && jugador.rapidez < 7) {
      porArrestar = r.nombre;
      multi.mandar('preso', null, r.id);
      multi.tocar();
    } else if (que === 'intercepta' && d < 16 && jugador.vehiculo && !(frenado > -10 && frenado !== 0)) { frenado = 3.2; ui.aviso(`${r.nombre} te cerró el paso: se apagó el motor`, 'alerta'); }
  }
}
/** ¿Vale que esa persona me dispare? Entre los del mismo bando nunca, y al que anda tranquilo tampoco. */
function seVale(r) {
  if (estado !== 'jugando' || jugador.adentro || jugador.vida <= 0 || carcel.activa || r.preso || rivales.gracia > rivales.t) return false;
  if (modos.enemigo(r, mundo)) return true;
  if (r.grupo && r.grupo === multi.grupo) return false;
  if (modos.voy && r.enModo) return false; // en convoy y cacería todos van juntos
  return armas.enMano || armas.ultimo < 10 || jugador.poli || policia.conmigo || (!!cartel.mio && !!r.cartel);
}
const golpeEn = { x: 0, z: 0 };
/** Un tiro de otro aparato: se ve y se oye, y si era para mí, aquí decido si me pega. d: ver Multijugador.tiro */
function recibirTiro(r, [arma, x, y, z, bx, by, bz, dano, num, tipo]) {
  const e = ARSENAL[ORDEN[arma]], J = visible().pos;
  if (!e || !r.visto || (tipo ? r !== multi.jefe : Math.hypot(x - r.pos.x, z - r.pos.z) > 12) || Math.hypot(bx - x, bz - z) > e.alcance + 60 || Math.hypot(x - J.x, z - J.z) > 160) return;
  efectos.disparo(x, y, z, bx, by, bz);
  golpeEn.x = x; golpeEn.z = z;
  audio.disparo(golpeEn, ORDEN[arma]);
  if (num !== multi.num || !(dano > 0)) { if (Math.hypot(bx - J.x, bz - J.z) < 3 && !jugador.adentro) audio.silbido(J); return; }
  if (estado !== 'jugando' || jugador.adentro || carcel.activa || Math.hypot(bx - J.x, bz - J.z) > 9) return;
  if (tipo) { if (!(rivales.gracia > rivales.t)) meDieron(Math.min(dano, 16), bx, by, bz, mundo); return; }
  if (!seVale(r) || (r.tiroListo ?? 0) > performance.now()) return;
  r.tiroListo = performance.now() + e.cadencia * 700; // no más rápido de lo que da el arma
  meDieron(Math.min(dano, e.dano * e.balas) * 0.6, bx, by, bz, mundo);
}
/** Alguien le dio a un policía, una patrulla o un rival de los que llevo yo. */
function recibirDano(r, d) { if (multi.soyMando && d.length === 4) { if (d[0] === 2) rivales.recibirDano(r, d, mundo); else policia.recibirDano(r, d); } }
/** El que lleva el mando cuenta cómo está la calle. */
function recibirMundo(_, e) {
  let i = policia.leer(e, 1, mundo);
  if (i > 0) i = rivales.leer(e, i, mundo);
  if (i > 0 && i < e.length) modos.leer(e, i);
}
const calle = new Float32Array(520);
let proximaCalle = 0, tuveJefe = false;
/** Si el mando lo tengo yo, reparto la policía, los rivales y el modo: ocho veces por segundo si pasa algo, y una si está todo tranquilo. */
function repartirCalle(dt) {
  if (tuveJefe && !multi.jefe) { policia.heredar(); rivales.heredar(); }
  tuveJefe = !!multi.jefe;
  if (!multi.soyMando || !multi.lista.length || !multi.activo || (proximaCalle -= dt) > 0) return;
  proximaCalle = policia.patrullas.length || rivales.lista.length || modos.actual || policia.calor > 0 ? 0.125 : 1;
  calle[0] = MARCA_MUNDO;
  let i = policia.empacar(calle, 1, multi);
  i = rivales.empacar(calle, i);
  i = modos.empacar(calle, i);
  multi.mandarMundo(calle.subarray(0, i));
}
const miMicro = micro();
escena.add(miMicro);
/** Siempre, también en pausa: los demás tienen que seguir viéndote y oyéndote. */
function jugarEnRed(dt) {
  cartel.actualizar();
  if (!multi.dentro) { multi.jefe = null; pasajeros.actualizar(dt); vestibulo.callar(); return; }
  const J = visible();
  voz.tecla = entrada.tecla('KeyY') && voz.listo;
  if (entrada.pulsada('KeyY') && (voz.estado === 'apagado' || voz.forma === 'abierto')) sala.tocarMicro();
  if (entrada.pulsada('KeyU')) voz.alternarModo();
  if (entrada.pulsada('KeyO')) voz.alternarForma();
  multi.actualizar(dt, J, ciclo, voz, estado === 'jugando');
  pasajeros.actualizar(dt);
  repartirCalle(dt);
  audio.ajenos.length = 0;
  for (const r of multi.lista) if (r.v && !r.adentro && r.v !== jugador.vehiculo) audio.ajenos.push(r.v);
  voz.actualizar(dt, J.pos, multi);
  sala.actualizar();
  vestibulo.anunciar(dt, multi, () => ({ zona: zonaDe(J.pos.x, J.pos.z), golpe: !!encargos.ficha || multi.lista.some((r) => r.golpe) }), sala.visible);
  const mias = policia.conmigo ? policia.estrellas : 0;
  if (estrellasDichas !== mias) { estrellasDichas = mias; multi.tocar(); }
  miMicro.visible = voz.hablando && estado !== 'inicio' && !jugador.adentro;
  if (miMicro.visible) miMicro.position.set(J.pos.x, J.pos.y + (jugador.vehiculo && !jugador.vehiculo.esMoto ? 2.3 : jugador.agachado ? 1.65 : 2.05), J.pos.z);
}

// ───────── Teléfono: calidad, controles táctiles y pantalla ─────────
const recorte = new Recorte(escena), sombras = new Sombras(escena);
const calidad = new Calidad({ recorte, sombras, render, camara, escena, mapa, npcs, trafico, barrio, vehiculos, fiestas, ciclo, ui, jugador, policia, audio, ambiente, efectos, multi, rivales });
const rutina = new Rutina({ ciclo, npcs, fiestas, trafico, barrio, puestos, mandados, ui });
const acciones = new Acciones({ entrada, mapa, contactos, mangos, interiores, juegos, fiestas, puestos, tratos, mandados }, mundo);
const tactil = new Tactil(ui.raiz, entrada, acciones);
const pantalla = new Pantalla(ui.raiz, () => tactil.activo || esTactil(), () => pausar(), (t) => ui.aviso(t));
const mostrarOpciones = () => ui.opciones({ calidad: calidad.nivel, tactil: tactil.activo, genero: jugador.genero, completa: pantalla.sePuede ? pantalla.completa : null, aparato: esMovil() });
const ponerTactil = (si) => { tactil.mostrar(si); mostrarOpciones(); };
ui.conectar({
  calidad: (n) => ponerCalidad(n),
  personaje: (g) => ponerPersonaje(g),
  graficos: () => rotarCalidad(),
  tocar: () => ponerTactil(!tactil.activo),
  completa: () => pantalla.alternar(),
  pausa: () => pausar(),
  nueva: () => progreso.empezarDeCero(),
});
function ponerPersonaje(g) { jugador.vestir(g); recordar('santacruz.personaje', g); multi.tocar(); mostrarOpciones(); }
function ponerCalidad(n) { calidad.poner(n); vehiculos.mostrar(visible().pos); mostrarOpciones(); }
/** El botón de la pantalla (o la P) pasa a la siguiente calidad sin pausar. */
function rotarCalidad() {
  const l = Object.keys(NIVELES), n = l[(l.indexOf(calidad.nivel) + 1) % l.length];
  ponerCalidad(n);
  ui.aviso(`Calidad: ${NIVELES[n].nombre}`);
}
new Instalar(ui.el.portada, (t) => ui.aviso(t)); // antes que la sala, para que su panel lo tape
if (HAY_RED) sala = new Sala(ui.raiz, ui.el.portada, ui.el.opciones, multi, voz, avisoRed, vestibulo, ponerPersonaje);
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
const ELLA = (v) => v.esMoto || /^(Buseta|Encava|Patrulla|Pick-up|Silverado|Hilux|Cheyenne|Grand|Terios|Hiace)/.test(v.nombre);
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
  const patrulla = !!v.partes.coctelera;
  if (jugador.poli) { if (conChofer) ui.aviso('Vehículo requisado por la guardia'); else if (patrulla) ui.aviso(ui.segun('L prende la sirena', 'El botón Sirena prende las luces')); }
  else if (!v.robado || patrulla) {
    v.robado = true;
    if (patrulla) policia.delito(2, '¡Te llevaste una patrulla!', mundo);
    else if (conChofer) policia.crimen(1, `Le quitaste ${v.esMoto ? 'la moto' : 'el carro'} al chofer`, mundo, 0.7);
    else if (vistos || policia.mirando()) policia.crimen(1, '¡Te vieron robando!', mundo, 0.5);
    else ui.aviso('Nadie te vio', 'bien');
    if (conChofer || vistos) npcs.asustar(x, z, 16);
  }
}

// ───────── Delitos al volante ─────────
let reposoChoque = 0;
let empujado = 0;
function vigilarManejo(dt) {
  const v = jugador.maneja ? jugador.vehiculo : null;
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
  if (v.golpe > 8.5 && !jugador.poli && empujado <= 0 && reposoChoque <= 0) {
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
    ui.aviso(f.animo <= 0 ? `${f.nombre}: ahora está recogida, arranca por la tarde` : `${f.miniteca.nombre}${r ? `: ${r.suena}` : ''}`);
  }
  rumbaActual = f;
}

// ───────── Bucle ─────────
let t = 0;
let previo = performance.now();
let tuvoPuntero = false;
let sinGente = 0; // s que la gente lleva sin actualizarse dentro de un cuadro

/**
 * Un paso de física. Con pocos cuadros por segundo se dan varios por cuadro, pero solo de lo que puede atravesar
 * paredes (jugador y vehículos); lo que piensan choferes, policías y gente va una vez, con el tiempo completo:
 * antes un teléfono lento pagaba todo doble, y eso lo ponía más lento todavía.
 */
function paso(dt, i, n) {
  const primero = i === 0, ultimo = i === n - 1;
  if (!ocupado()) jugador.actualizar(dt, entrada, camara.yaw, mundo, camara.pitch);
  if (frenado > -10) { // le cerraron el paso: el motor no responde
    frenado -= dt;
    const v = jugador.maneja ? jugador.vehiculo : null;
    if (frenado > 0 && v) { v.ctrl.gas = 0; v.vel.multiplyScalar(Math.max(0, 1 - 3.5 * dt)); }
  }
  if (primero) trafico.actualizar(dt * n, mundo);
  const preso = primero && policia.actualizar(dt * n, t, jugador.adentro ? mundoAfuera : mundo);
  vehiculos.actualizar(dt, mundo);
  jugador.sincronizar();
  vigilarManejo(dt);
  // La gente se revisa cada 33 ms como mucho, para que un carro rápido no le pase por encima sin tocarla
  sinGente += dt;
  if (ultimo || sinGente > 0.03) { npcs.actualizar(sinGente, mundo); sinGente = 0; }
  if (ultimo) efectos.actualizar(dt * n);
  if (jugador.vida <= 0) terminar('herido'); else if ((preso || porArrestar) && !carcel.activa) terminar('preso');
}

/** Se acabó la carrera: herido, y de vuelta a la cancha; o preso, y para La Zulia. */
function terminar(como) {
  const preso = como === 'preso', a = encargos.actual, causa = {
    motivo: `${a && encargos.ficha ? `robo en ${a.g.nombre}` : modos.motivo || (policia.motivo || 'andabas en algo').replace(/[¡!]/g, '')}${porArrestar ? `. Te agarró ${porArrestar}` : ''}`,
    estrellas: Math.max(1, policia.estrellas, a && encargos.ficha ? a.g.calor : 0), botin: encargos.conBotin ? a.paga : 0,
  };
  estado = 'fin';
  porArrestar = null;
  detenido = preso;
  multi.tocar();
  if (jugador.vehiculo) jugador.bajar(mundo, true); // suelta el volante ya: si llevaba gente, otro lo toma
  movidas.cerrar();
  minitecas.cerrar();
  juegos.mesa.cerrar();
  juegos.soltar();
  puestos.cancelar();
  const perdido = progreso.castigo(como, policia.estrellas, tratos); // multa, decomiso y horas que pasan
  encargos.perder(mundo);
  mandados.cancelar();
  if (preso) modos.salir(mundo); // al que agarran se le acabó; el que cae vuelve y sigue
  ui.fin(como, perdido);
  audio.aviso(false);
  setTimeout(() => {
    policia.limpiar();
    rivales.gracia = rivales.t + 5;
    consumo.limpiar();
    interiores.ocultar();
    jugador.reaparecer(preso ? ZULIA.celda : undefined);
    if (preso) carcel.entrar(mundo, causa);
    detenido = false;
    camara.reiniciar(jugador.rumbo);
    entrada.soltar();
    rutina.aplicar(true, jugador.pos);
    ui.fin('');
    if (estado === 'fin') estado = 'jugando';
  }, preso ? 3000 : 4200);
}

const TOPE = esMovil() ? 10.5 : 0; // ms: en pantallas de 120 Hz se dibujan 60, que la otra mitad es puro calor
function cuadro(ahora) {
  if (ahora - previo < TOPE) return;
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
/** Los puntos del minimapa. */
function juntarMarcas() {
  marcas.length = 0;
  marcas.push(...encargos.marcas(mundo));
  turno.marcas(marcas);
  rivales.marcas(marcas, mundo);
  modos.marcas(marcas, mundo);
  if (!jugador.poli) marcas.push(...marcasContactos, ...puestos.marcas(), ...tratos.marcas(bolsillo), ...mandados.marcas());
  for (const { v } of trafico.lista) if (v.conductor === 'policia') marcas.push({ x: v.pos.x, z: v.pos.z, color: '#7fb2ff', r: 7, borde: false }); // las de ronda
  if (acciones.guia) marcas.push(acciones.marca);
  for (const r of multi.lista) if (r.visto) {
    const busco = jugador.poli && !r.poli && (r.golpe || r.buscado);
    r.marca.color = busco && t % 0.6 < 0.3 ? '#ff3b2a' : r.tono;
    r.marca.borde = !!busco || (!!cartel.mio && r.cartel?.id === cartel.mio.id);
    marcas.push(r.marca);
  }
  return marcas;
}
// Los mismos objetos en todos los cuadros: lo que se crea sesenta veces por segundo termina en tirones cuando el navegador recoge la basura
const datosUI = { policia, bolsillo, armas, encargos: { get tarea() { return turno.activo ? turno.tarea : encargos.tarea ?? modos.tarea(mundo); } }, turno, carcel, ciclo, tratos, progreso, mandados, marcas: juntarMarcas };
const oido = { jugador, ciclo, fiestas }, datosAudio = { vehiculos }, sirenas = [];
let proximaOpcion = 0;
function avanzar(dt) {
  let accion = '', carro = null, puesto = null; // puesto: en el vehículo de otro de la sala
  if (entrada.pulsada('Tab')) ui.alternarAyuda();
  jugarEnRed(dt);
  if (entrada.pulsada('KeyM')) ui.aviso(audio.silenciar() ? 'Sonido apagado' : 'Sonido encendido');
  if (estado !== 'pausa') {
    t += dt;
    for (const f of fiestas) f.compas = audio.pulso(f);
    if (estado === 'jugando') {
      const v = jugador.vehiculo;
      if (entrada.pulsada('KeyK') || (movidas.abierto && entrada.pulsada('Escape'))) { if (movidas.abierto) movidas.cerrar(); else if (!ocupado()) movidas.abrir(jugador.poli ? 'guardia' : 'golpes', mundo); }
      if (entrada.pulsada('KeyJ') && !ocupado()) { if (cartel.invitacion) cartel.aceptar(); else movidas.abrir('cartel', mundo); }
      movidas.actualizar(dt);
      if (entrada.pulsada('KeyI') || (minitecas.abierto && entrada.pulsada('Escape'))) { if (minitecas.abierto) minitecas.cerrar(); else if (!ocupado()) minitecas.abrir(mundo); }
      minitecas.actualizar(dt, jugador);
      if (entrada.pulsada('KeyZ') && !ocupado()) liberarCursor(!entrada.suelto);
      if (entrada.pulsada('KeyT') && !ocupado()) { ciclo.adelantar(); ui.aviso('Pasan las horas…'); }
      if (entrada.pulsada('KeyV') && !ocupado() && !saludar()) jugador.gesto('celebrar', 1.5, false);
      if (entrada.pulsada('KeyN') && !ocupado()) acciones.hacer(jugador.vehiculo ? 'carrera' : 'mandado');
      if (entrada.pulsada('KeyB') && !ocupado()) acciones.hacer('puesto');
      if (entrada.pulsada('KeyX') && !ocupado()) acciones.hacer('trato');
      if (entrada.pulsada('KeyP') && !ocupado()) rotarCalidad();
      if (entrada.pulsada('KeyE') || entrada.pulsada('Clic') || quiere > 0) opcion = buscarOpcion();
      const op = opcion;
      quiere = entrada.pulsada('KeyE') ? 0.3 : quiere - dt; // E apretada un pelo antes de llegar también vale
      if (op && (quiere > 0 || (entrada.pulsada('Clic') && !armas.enMano))) { quiere = 0; op.hacer(); proximaOpcion = 0; entrada.nuevas.delete('KeyE'); entrada.nuevas.delete('Clic'); }
      const enMesa = ocupado();
      puestos.actualizar(dt, entrada, mundo);
      tratos.actualizar(dt, mundo);
      juegos.actualizar(dt, entrada, mundo);
      if (!enMesa) {
        if (!juegos.conBalon) armas.actualizar(dt, entrada, mundo);
        consumo.actualizar(dt, entrada, mundo);
      }
      encargos.actualizar(dt, entrada, mundo, t);
      turno.actualizar(dt, entrada, mundo, t);
      carcel.actualizar(dt, mundo);
      mangos.actualizar(dt, mundo);
      mandados.actualizar(dt, mundo);
      if (entrada.pulsada('KeyF') && !enMesa && !jugador.adentro) {
        if (v) {
          if (jugador.bajar(mundo)) audio.puerta();
          else if (jugador.asiento) ui.aviso(v.rapidez > 7 ? 'Va muy rápido para bajarte' : 'No hay espacio para bajarte');
          else if (v.rapidez > 7) jugador.porBajar = true; // frena solo y se baja
          else ui.aviso('No hay espacio para bajarte');
        } else {
          const c = vehiculos.cercano(jugador.pos.x, jugador.pos.z), o = pasajeros.cercano(jugador);
          if (o && (!c || o.d <= c.distancia(jugador.pos.x, jugador.pos.z))) pasajeros.subir(o); else if (c) montarse(c);
        }
      }
      if (jugador.porBajar && jugador.vehiculo && jugador.vehiculo.rapidez < 5) { if (jugador.bajar(mundo)) audio.puerta(); else jugador.porBajar = false; }
      if (v && jugador.maneja && entrada.pulsada('KeyH')) { audio.corneta(v.pos, v.esMoto); }
      const n = dt > 0.022 ? Math.ceil(dt / 0.0167) : 1; // pasos cortos para que la física sea estable
      for (let i = 0; i < n && estado === 'jugando'; i++) { paso(dt / n, i, n); entrada.nuevas.clear(); }
      if (estado === 'jugando') { rivales.actualizar(dt, mundo); modos.actualizar(dt, mundo); }
      if (!jugador.vehiculo && !jugador.adentro && !ocupado()) {
        const c = carro = vehiculos.cercano(jugador.pos.x, jugador.pos.z);
        puesto = pasajeros.cercano(jugador);
        if (puesto && (!c || puesto.d <= c.distancia(jugador.pos.x, jugador.pos.z))) accion = `${entrada.tactil ? '' : 'F   '}Montarte con ${puesto.r.nombre}`;
        else if (c) accion = `${entrada.tactil ? '' : 'F   '}${c.robado || !c.conductor ? (ELLA(c) ? 'Subirte a la' : 'Subirte al') : ELLA(c) ? 'Quitarle la' : 'Quitarle el'} ${c.nombre}`;
      }
      if (jugador.vehiculo || (proximaOpcion -= dt) <= 0) { proximaOpcion = 0.05; opcion = buscarOpcion(); }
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
    const foco = estado === 'inicio' ? LUGARES.cancha : jugador.pos;
    mapa.actualizar(t, foco);
    mirarDesde(camara.cam);
    vehiculos.mostrar(foco);
    recorte.actualizar(foco);
    sombras.actualizar(mundo, ciclo.noche);
  }
  if ((cuenta -= dt) <= 0) { cuenta = 0.5; const J = visible().pos; gente = npcs.lista.reduce((s, n) => s + (Math.hypot(n.pos.x - J.x, n.pos.z - J.z) < 22 ? 1 : 0), 0); piso = superficieEn(J.x, J.z); }
  Object.assign(oido, { gente, piso, adentro: interiores.dentroDe });
  datosAudio.jugador = visible();
  datosAudio.camYaw = camara.yaw;
  sirenas.length = 0;
  sirenas.push(...policia.patrullas);
  if (turno.sirena && jugador.maneja) sirenas.push(turno.voz);
  for (const r of multi.lista) if (r.sirena && r.v) { r.oye ??= { retira: false }; r.oye.v = r.v; r.oye.d = r.pos.distanceTo(jugador.pos); sirenas.push(r.oye); }
  datosAudio.patrullas = sirenas;
  datosAudio.alarma = estado === 'jugando' ? encargos.suena : null;
  datosAudio.ambiente = estado === 'jugando' ? oido : null;
  audio.actualizar(dt, datosAudio);
  const hayOpcion = !!opcion && estado === 'jugando';
  tactil.actualizar({ vehiculo: jugador.vehiculo, deAtras: jugador.asiento > 0, tiene: armas.tiene && !jugador.adentro, conBalon: juegos.conBalon, enMano: armas.enMano, hayOpcion, hayVehiculo: !!carro || !!puesto, jugandoCartas: ocupado(), sirena: jugador.poli && jugador.maneja && !!jugador.vehiculo.partes.coctelera, sirenaOn: turno.sirena });
  Object.assign(datosUI, { jugador: visible(), accion, hayOpcion, zona: zonaDe(visible().pos.x, visible().pos.z) + ((m) => (m ? ` · ♪ ${m.miniteca.corto}` : ''))(minitecas.oyendo(jugador)), camYaw: camara.yaw, t, suelto: entrada.suelto });
  ui.actualizar(datosUI);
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
  audio.iniciar(fiestas, minitecas.radio);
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
document.addEventListener('visibilitychange', () => { if (document.hidden) { pausar(); multi.despedir(); } });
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
/** Sube texturas y compila programas detrás de la portada; si no, cada letrero nuevo da un tirón al girar la cámara. */
function calentar() {
  const vistas = new Set();
  escena.traverse((o) => { for (const m of [o.material ?? []].flat()) for (const x of [m.map, m.bumpMap]) if (x?.image && !vistas.has(x)) { vistas.add(x); render.initTexture(x); } });
  render.compile(escena, camara.cam);
}
calentar();
render.setAnimationLoop(cuadro);

// Solo en desarrollo: acceso desde la consola del navegador
if (import.meta.env.DEV) window.juego = { mundo, rutina, ambiente, mandados, progreso, barrio, interiores, contactos, mangos, camara, render, calidad, tactil, acciones, puestos, tratos, audio, multi, voz, sala, vestibulo, cartel, turno, carcel, movidas, minitecas, rivales, modos, pasajeros, policia, armas, pantalla, entrada, avanzar, montarse, get estado() { return estado; } };
