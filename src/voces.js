import { clamp } from './utils.js';

/** Lo que dice cada quien. Para cambiar o agregar frases, edita estas listas. */
export const FRASES = {
  dj: [
    '¿Quién está activo?', '¡Súbele el volumen!', '¡Se prendió Santa Cruz!', '¡A gozar!', '¡Manos arriba, mi gente!', '¡Esto es Puerto Cabello, papá!',
    '¡Que nadie se quede sentado!', '¡Un saludo pa la gente de la cancha!', '¡Dale que esto apenas arranca!', '¡El que no baila, lava los corotos!', '¡Bájale dos a la pena y súbele tres al bajo!', '¡Qué chévere está esta vaina!',
  ],
  djVallenato: ['¡Ay, hombe!', '¡Pa los enamorados del malecón!', '¡Échale sentimiento, compadre!', '¡Con brisa de mar suena mejor!', '¡Un brindis por los que están lejos!'],
  djSalsa: ['¡Azúcar pa la avenida!', '¡El que sabe, sabe! ¡Muévelo!', '¡Salsa brava en Santa Cruz!', '¡Saquen a bailar a la vecina!', '¡Epa, ese pie izquierdo!'],
  saludo: ['¡Épale, mi pana!', '¿Qué más, chamo?', '¡Háblame claro!', '¿Cómo está la vaina?', '¡Qué calorón, vale!', '¡Dios te cuide, mijo!', '¿Todo fino?', '¿Y entonces, el mío?'],
  rumba: ['¡Esto está demasiado bueno!', '¡Pásame una fría!', '¡Dale, que yo pago la otra!', '¡Esa es mi canción, chamo!', '¡Qué nota!', '¡Fino, fino!'],
  susto: ['¡Corre, que se prendió el peo!', '¡Al suelo, al suelo!', '¡Ay, mi madre!', '¡Epa, epa, epa!', '¡Métete pa la casa!'],
  atraco: ['¡Tranquilo, llévatelo todo!', '¡No me hagas nada, vale!', '¡Qué broma contigo, chamo!'],
  trago: ['¡Ya estás prendido, compadre!', '¡Bájale dos, que te vas a caer!', '¡Ese ya habla en inglés!'],
  mango: ['¡Déjame uno, vale!', '¡Cuidado con la cabeza!', '¡Esos están pintones!', '¡Ese mango es de hilacha, el mejor!'],
  juego: ['¡Triple, papá!', '¡Naguará, qué cesta!', '¡Golazo!', '¡Ese es mi gallo!'],
  peques: ['¡Pásala, pásala!', '¡Gol!', '¡Te toca a ti!', '¡No se vale!'],
  chofer: ['¡Mira por dónde vas, chamo!', '¡Epa! ¿Y eso quién me lo paga?', '¡Aprende a manejar, vale!', '¡Me rayaste la nave!', '¡Cónchale, vale, fíjate!'],
  adios: ['¡Vaya con Dios!', '¡Nos vemos, el mío!', '¡Vuelva cuando quiera!', '¡Cuídate, que la calle está dura!'],
  gracias: ['¡Eres un sol, mijo!', '¡Dios te lo pague!', '¡Así da gusto, vale!', '¡Con vecinos así, qué más!'],
  paseo: ['¡Dale suave, que no traigo casco!', '¡Qué brisa tan sabrosa!', '¡Cuidado con ese hueco!', '¡Métele, que voy tarde!'],
  catire: ['Habla claro y rápido, el mío.', 'Aquí nadie ha visto nada.', 'Pilas con la ronda, menor.'],
  banda: ['¿Qué buscas por aquí?', 'Sigue tu camino, menor.', 'Esta cuadra tiene dueño.', '¿Se te perdió algo?'],
  bandaArma: ['¡Guarda esa vaina, que se va a prender!', '¡Baja el hierro, pana!', '¿Tú vienes a buscar peo?'],
  pana: ['¡Háblame, que yo te cubro!', '¡Activo, el mío! ¿Pa dónde es?', '¡Dale, que voy contigo!'],
  quimico: ['Esto es pura chispa, socio.', 'Poquito, que después viene el bajón.'],
};
const CATEGORIA_DJ = { vallenato: 'djVallenato', salsa_y_calle: 'djSalsa' };

/** Voces del barrio: clips de public/audio/rumba/voces/, o la voz en español del navegador. Siempre con subtítulo. */
export class Voces {
  constructor(audio, ui) {
    this.audio = audio;
    this.ui = ui;
    this.reposo = 4; // s para que otro vecino pueda hablar
    this.turnoDJ = 6;
    this.ultimas = [];
    this.sintesis = window.speechSynthesis ?? null;
    if (this.sintesis) { this._elegir(); this.sintesis.addEventListener?.('voiceschanged', () => this._elegir()); }
  }

  /** Prefiere venezolano, luego latino, luego cualquier español; y voces instaladas antes que las de internet. */
  _elegir() {
    const nota = (v) => { const l = v.lang.replace('_', '-').toLowerCase(); return (l === 'es-ve' ? 8 : /^es-(co|mx|us|419|do|pr|pe|ec)/.test(l) ? 5 : l.startsWith('es') ? 2 : -99) + (v.localService ? 2 : 0); };
    this.lista = this.sintesis.getVoices().filter((v) => nota(v) > 0).sort((a, b) => nota(b) - nota(a));
  }

  _frase(cat) {
    const l = FRASES[cat].filter((f) => !this.ultimas.includes(f)), f = l[Math.floor(Math.random() * l.length)] ?? FRASES[cat][0];
    this.ultimas.push(f);
    if (this.ultimas.length > 10) this.ultimas.shift();
    return f;
  }

  /** Dice algo desde `pos`. Devuelve los segundos aproximados que dura. */
  _decir(quien, cat, clip, pos, { alcance, tono: agudo = 1, ritmo = 1.08 }) {
    const a = this.audio, d = Math.hypot(pos.x - this.J.x, pos.z - this.J.z), cerca = clamp(1.15 - d / alcance, 0, 1);
    if (cerca <= 0) return 0;
    if (a.ctx) {
      const l = a.muestras.voces[clip];
      if (l?.length) { const s = a._muestra('voces', clip, a._en(pos), 1.6); this.ui.dialogo(quien, '', s); return s; }
    }
    const texto = this._frase(cat), dura = 0.9 + texto.length * 0.062;
    this.ui.dialogo(quien, texto, dura + 1);
    if (this.sintesis && this.lista?.length && !a.mudo && a.ctx) {
      if (this.sintesis.speaking || this.sintesis.pending) return dura;
      const u = new SpeechSynthesisUtterance(texto), v = this.lista[Math.floor(Math.random() * Math.min(3, this.lista.length))];
      Object.assign(u, { voice: v, lang: v.lang, volume: cerca, pitch: agudo, rate: ritmo });
      this.sintesis.speak(u);
    }
    return dura;
  }

  /** Una frase exacta (Don Chuy en la mesa, el que pide un mandado), con la misma voz y subtítulo. */
  frase(quien, texto) {
    this.ui.dialogo(quien, texto, 1.6 + texto.length * 0.055);
    if (!this.sintesis || !this.lista?.length || this.audio.mudo || !this.audio.ctx || this.sintesis.speaking) return;
    this.reposo = 4;
    this.sintesis.speak(Object.assign(new SpeechSynthesisUtterance(texto), { voice: this.lista[0], lang: this.lista[0].lang, volume: 0.9, pitch: 0.8, rate: 1.05 }));
  }

  /** Un vecino reacciona. Con `ya` interrumpe la espera entre frases. */
  vecino(cat, pos, quien = 'Vecino', ya = true) {
    if (!this.J || (!ya && this.reposo > 0) || this.reposo > 9) return;
    if (this._decir(quien, cat, cat, pos, { alcance: 22, tono: cat === 'peques' ? 1.7 : 0.8 + Math.random() * 0.45 })) this.reposo = 5 + Math.random() * 5;
  }

  actualizar(dt, mundo) {
    this.J = mundo.jugador.pos;
    this.reposo -= dt;
    this.turnoDJ -= dt;
    if (mundo.jugador.adentro) return;
    const { audio, fiestas, npcs } = mundo;
    if (this.turnoDJ <= 0) {
      const f = fiestas.find((o) => o.suena && Math.hypot(o.pos.x - this.J.x, o.pos.z - this.J.z) < 38);
      this.turnoDJ = f ? 11 + Math.random() * 9 : 2;
      if (f) {
        const propia = CATEGORIA_DJ[f.genero], s = this._decir('DJ', propia && Math.random() < 0.55 ? propia : 'dj', 'dj', f.pos, { alcance: 44, tono: 0.75, ritmo: 1.12 });
        const r = audio.rumbas.find((o) => o.fiesta === f);
        if (s && r) { r.agache = 0.38; clearTimeout(this.sube); this.sube = setTimeout(() => { r.agache = 1; }, s * 1000 + 250); }
        if (s) this.reposo = Math.max(this.reposo, s + 1.5);
      }
    }
    if (this.reposo <= 0 && mundo.policia.estrellas < 2) {
      this.reposo = 1;
      const n = npcs.lista.find((o) => !o.callado && ['camina', 'baila', 'guion', 'parado'].includes(o.modo) && Math.hypot(o.pos.x - this.J.x, o.pos.z - this.J.z) < 5);
      if (n && Math.random() < 0.4) this.vecino(n.modo === 'baila' ? 'rumba' : 'saludo', n.pos, n.nombre ?? 'Vecino');
    }
  }
}
