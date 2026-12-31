/** El menú "Acciones": todo lo de Santa Cruz a un toque. Si no estás cerca, te marca en el mapa a dónde ir. */
const CERCA = 2.4;

export class Acciones {
  /** s: { entrada, mapa, contactos, mangos, interiores, juegos, fiestas, puestos, tratos, mandados } */
  constructor(sistemas, mundo) {
    this.s = sistemas;
    this.mundo = mundo;
    this.guia = null; // { x, z, texto }
    this.marca = { x: 0, z: 0, color: '#58b4e6', r: 12, borde: true };
    const { contactos, mangos, interiores, juegos, fiestas, puestos, tratos, mandados } = sistemas;
    const contacto = (id) => contactos.lista.filter((n) => n.contacto === id).map((n) => n.pos);
    const tecla = (c) => () => sistemas.entrada.tocar(c);
    const b = mundo.bolsillo, cavas = () => fiestas.filter((f) => f.vende).flatMap((f) => f.cavas);
    /** [id, texto, detalle, hacer] */
    this.lista = [
      ['golpes', 'Rob & Run', () => (mundo.encargos.actual ? 'en marcha' : 'golpes'), () => mundo.movidas.abrir('golpes', mundo)],
      ['modos', 'Modos', () => (mundo.modos.actual ? (mundo.modos.voy ? 'en marcha' : 'únete') : 'jugar'), () => mundo.movidas.abrir('modos', mundo)],
      ['cartel', 'Cártel', () => mundo.cartel.mio?.t ?? '', () => mundo.movidas.abrir('cartel', mundo)],
      ['guardia', 'Policía', () => (mundo.turno.activo ? 'de guardia' : 'turno'), () => mundo.movidas.abrir('guardia', mundo)],
      ['puesto', 'Trabajar', () => 'puestos', () => this._ir(puestos, puestos.lista.filter((p) => p.abierto).map((p) => p.frente), 'Un puesto abierto', /Trabajar/, 'A esta hora no hay puestos abiertos')],
      ['mandado', 'Mandado', () => (mandados.actual ? 'en curso' : 'vecinos'), () => this._ir(mandados, mandados.sitios(), mandados.actual ? mandados.actual.meta.nombre : 'Un vecino con un mandado', /Ayudar|Entregarle|Darle/, 'Nadie necesita nada ahorita')],
      ['carrera', 'Hacer carrera', () => (mandados.viaje ? 'llevando' : 'mototaxi'), () => this._guiar(mandados.esperan(), mandados.viaje ? 'Donde se baja' : 'Un pasajero')],
      ['trato', 'Trato discreto', () => b.paquetes, () => this._ir(tratos, tratos.sitios(b), b.paquetes ? 'Un comprador' : 'El Kike, la mercancía', /Trato|paquete/)],
      ['birra', 'Tomar birra', () => b.birras, () => this._usar('birras', 'Digit2', cavas(), 'La cava de la rumba')],
      ['mango', 'Comer mango', () => b.mangos, () => this._usar('mangos', 'Digit1', mangos.matas, 'Una mata de mango')],
      ['chispa', 'Chispa', () => b.chispas, () => this._usar('chispas', 'Digit3', contacto('quimico'), 'El Químico')],
      ['tumbar', 'Tumbar mango', null, () => this._ir(mangos, mangos.matas, 'Una mata de mango', /mango/)],
      ['casa', 'Entrar a una casa', null, () => this._ir(interiores, interiores.puertas, 'Una casa abierta', /Entrar/)],
      ['caida', 'Jugar caída', null, () => this._ir(juegos, [juegos.puesto], 'La mesa de Don Chuy', /caída/)],
      ['basket', 'Básquet', null, () => this._ir(juegos, [juegos.basket.pos], 'El balón de básquet', /básquet/)],
      ['futbol', 'Fútbol', null, () => this._ir(juegos, [juegos.futbol.pos], 'El balón de fútbol', /Patear/)],
      ['armas', 'Armas', () => (mundo.armas.tiene ? `${mundo.armas.lista.length} de 5` : 'comprar'), () => (mundo.contactos.vendedor(mundo) ? mundo.movidas.abrir('armas', mundo) : this._guiar(contacto('catire'), 'El Catire, que vende armas'))],
      ['pana', 'Llamar un pana', () => mundo.rivales.panas[0]?.nombre ?? '$25', () => mundo.rivales.llamarPana(mundo)],
      ['minitecas', 'Minitecas', () => (mundo.minitecas.oyendo(mundo.jugador)?.miniteca.corto ?? 'música'), () => mundo.minitecas.abrir(mundo)],
      ['agachar', 'Agacharse', () => (mundo.jugador.agachado ? 'pararse' : ''), tecla('KeyC')],
      ['celebrar', 'Saludar', null, tecla('KeyV')],
      ['hora', 'Cambiar hora', () => mundo.ciclo.momento, tecla('KeyT')],
      ['sonido', 'Sonido', () => (mundo.audio.mudo ? 'apagado' : 'encendido'), tecla('KeyM')],
    ].map(([id, texto, detalle, hacer]) => ({ id, texto, detalle, hacer }));
  }

  hacer(id) { this.lista.find((a) => a.id === id).hacer(); }

  _usar(que, codigo, sitios, nombre) {
    if (this.mundo.bolsillo[que] > 0) this.s.entrada.tocar(codigo); else this._guiar(sitios, nombre);
  }

  /** Lo hace si está al alcance; si no, marca el sitio más cercano. */
  _ir(sistema, sitios, nombre, cual, sinNada) {
    const op = this.mundo.juegos.conBalon ? null : sistema.opcion(this.mundo);
    if (op && cual.test(op.texto)) op.hacer(); else this._guiar(sitios, nombre, sinNada);
  }

  _guiar(sitios, nombre, sinNada) {
    const { jugador: J, ui } = this.mundo;
    if (J.adentro) { ui.aviso('Sal primero a la calle'); return; }
    let mejor = null, dm = Infinity;
    for (const p of sitios) { const d = Math.hypot(p.x - J.pos.x, p.z - J.pos.z); if (d < dm) { dm = d; mejor = p; } }
    if (!mejor) { if (sinNada) ui.aviso(sinNada); return; }
    this.guia = { p: mejor, nombre };
    ui.aviso(`${nombre}: sigue el punto azul del mapa`);
  }

  /** Texto con la distancia mientras hay un sitio marcado. */
  actualizar() {
    const g = this.guia, J = this.mundo.jugador;
    if (!g || J.adentro) return '';
    const d = Math.hypot(g.p.x - J.pos.x, g.p.z - J.pos.z);
    if (d < CERCA) { this.guia = null; return ''; }
    this.marca.x = g.p.x;
    this.marca.z = g.p.z;
    return `${g.nombre}: ${Math.round(d)} m`;
  }
}
