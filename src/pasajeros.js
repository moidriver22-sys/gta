const DUDA = 0.5; // s antes de decidir: a lo mejor el aviso de que lo arrestaron viene en camino
const PLAZO = 2.2; // s que se espera a que otro tome el volante

/**
 * Ir varios en el mismo vehículo. El que maneja lo mueve en su aparato, como siempre; los demás van sentados en la copia que
 * ven de él. Cada quien dice en qué puesto va y con quién, y con eso todos los sientan en el mismo sitio.
 * Si el que maneja se baja, se cae o se desconecta, el primer pasajero hereda el volante. Si lo arrestan, se bajan todos.
 */
export class Pasajeros {
  constructor(mundo) {
    this.m = mundo;
    this.t = 0; // s sin conductor
    this.espera = null; // con quién se iba, mientras otro toma el volante
  }

  /** Vehículo de alguien de la sala con puesto libre al alcance: { r, v, i, d } o null. */
  cercano(J, max = 2.4) {
    let mejor = null, dm = max;
    for (const r of this.m.multi.lista) {
      if (!r.v || r.asiento || r.adentro || r.rapidez > 5) continue;
      const d = r.v.distancia(J.pos.x, J.pos.z), i = d < dm ? r.v.puestoLibre() : 0;
      if (!i) continue;
      dm = d; mejor = { r, v: r.v, i, d };
    }
    return mejor;
  }

  /** Por qué no me puedo montar con él, o ''. */
  impide(r) {
    const { jugador: J, cartel } = this.m;
    if (!!r.poli !== !!J.poli) return r.poli ? 'Es una patrulla de guardia' : 'De guardia no te montas con particulares';
    return r.cartel && cartel.mio && r.cartel.id !== cartel.mio.id ? `Es de ${r.cartel.n}: contigo no va` : '';
  }

  subir({ r, v, i }) {
    const { jugador: J, ui, audio, multi, policia } = this.m, no = this.impide(r);
    if (no) { ui.aviso(no); return false; }
    J.con = r;
    J.subirAtras(v, i);
    this.t = 0;
    this.espera = null;
    audio.puerta();
    multi.tocar();
    ui.aviso(`Vas con ${r.nombre}. ${ui.segun('Q saca el arma, F para bajarte', 'Arma para disparar, Bajar para salir')}`, 'bien');
    if (r.buscado && policia.estrellas > 0) policia.implicar(this.m);
    return true;
  }

  actualizar(dt) {
    const { jugador: J, multi } = this.m;
    for (const r of multi.lista) this._ubicar(r);
    for (const r of multi.lista) r.meLleva = J.asiento > 0 && J.con === r;
    if (J.asiento) this._voyAtras(dt); else { J.con = null; if (this.espera) this._esperando(dt); }
  }

  /** Sienta (o levanta) a otro jugador según lo que dijo. */
  _ubicar(r) {
    const { jugador: J, multi, ui } = this.m;
    let v = null;
    if (r.asiento && r.visto) v = r.con === multi.num ? (J.maneja ? J.vehiculo : null) : multi.por(r.con)?.v ?? null;
    if (v && (r.asiento > v.esp.atras.length || (v.atras[r.asiento - 1] && v.atras[r.asiento - 1] !== r.pj))) v = null;
    if (r.enV === v && (!v || v.atras[r.asiento - 1] === r.pj)) return;
    if (r.enV) r.enV.quitarAtras(r.pj);
    const venia = r.enV;
    r.enV = v;
    if (v) { v.sentarAtras(r.asiento, r.pj); if (v === J.vehiculo && !venia) ui.aviso(`${r.nombre} se montó contigo`, 'bien'); } else if (!r.asiento && !r.v) { r.pj.grupo.rotation.set(0, r.rumbo, 0); multi.escena.add(r.pj.grupo); }
  }

  _voyAtras(dt) {
    const { jugador: J, multi } = this.m, r = J.con, v = J.vehiculo;
    if (r?.preso) return this._abajo(`Agarraron a ${r.nombre}: te tocó bajarte`);
    if (r && multi.remotos.get(r.id) === r && r.v) {
      if (r.v !== v) { if (r.v.esp.atras.length < J.asiento) return this._abajo(''); J.subirAtras(r.v, J.asiento); } // cambió de vehículo sin soltarnos
      // Dos pidieron el mismo puesto a la vez: se queda el del número menor
      const otro = multi.lista.find((o) => o !== r && o.asiento === J.asiento && o.con === r.num);
      if (otro && otro.num < multi.num) { const i = r.v.puestoLibre(); if (i && i !== J.asiento) J.subirAtras(r.v, i); else return this._abajo('Ya no hay puesto'); }
      this.t = 0;
      if (r.buscado && this.m.policia.estrellas > 0) this.m.policia.implicar(this.m);
      return undefined;
    }
    if ((this.t += dt) < DUDA) return undefined;
    // El de más adelante toma el volante; los demás esperan a que lo haga
    if (multi.lista.some((o) => o !== r && o.con === r?.num && o.asiento && o.asiento < J.asiento)) {
      this.espera = { de: r.num, i: J.asiento, t: PLAZO };
      return this._abajo('');
    }
    return this._heredar(r);
  }

  _heredar(r) {
    const { jugador: J, vehiculos, multi, ui } = this.m, a = J.vehiculo;
    J._soltar();
    const v = vehiculos.crear(a.modelo, a.pos.x, a.pos.z, a.rumbo, a.variante);
    v.vel.copy(a.vel);
    v.vida = r?.vidaV ?? 100;
    v.robado = true;
    v.convoy = !!r?.convoy;
    J.subir(v);
    J.con = null;
    multi.mandar('hereda', r?.num ?? 0);
    ui.aviso(`${r?.nombre ?? 'El chofer'} ya no maneja: tomaste el volante`, 'alerta');
  }

  /** Se quedó sin puesto: cae al lado del vehículo. */
  _abajo(texto) {
    const { jugador: J, ui } = this.m;
    J.bajar(this.m, true);
    J.con = null;
    if (texto) ui.aviso(texto, 'alerta');
  }

  _esperando(dt) {
    const e = this.espera;
    if ((e.t -= dt) <= 0) { this.espera = null; return; }
    const r = e.con ?? null;
    if (r?.v) { this.espera = null; const i = r.v.puestoLibre(); if (i) this.subir({ r, v: r.v, i }); }
  }

  /** Alguien tomó el volante del vehículo que llevaba el del número `num`. */
  heredo(r, num) {
    const { jugador: J, multi, vehiculos } = this.m;
    if (this.espera?.de === num) this.espera.con = r;
    const v = J.ultimoV;
    if (num !== multi.num || !v || v.conductor || !vehiculos.lista.includes(v)) return;
    J.ultimoV = null; // el que yo dejé ahora lo maneja otro: aquí sobra
    vehiculos.quitar(v);
  }
}
