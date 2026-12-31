import { clamp, lerp } from './utils.js';

/**
 * Sonido de motor por perfil. Cada uno es un lazo de explosiones que se acelera con las revoluciones:
 *   - si existe public/audio/motos/<archivo>.(wav|mp3|ogg) se usa esa grabación;
 *   - si no, se sintetiza aquí mismo.
 *
 * base:  explosiones por segundo del lazo a velocidad 1.   res: resonancias del escape [Hz, volumen, caída s].
 * vel:   velocidad del lazo en ralentí y al corte.         velArchivo: lo mismo para una grabación.
 * filtro: brillo (Hz) en ralentí y a fondo.                cuerpo: refuerzo de graves [Hz, dB].
 */
export const PERFILES = {
  // 150cc: monocilíndrica chiquita, aguda y rápida
  calle: {
    archivo: 'calle_loop', base: 32, res: [[235, 1, 0.014], [560, 0.85, 0.009], [1250, 0.5, 0.005]], ruido: 0.3,
    vel: [0.46, 2.7], velArchivo: [0.7, 2], filtro: [1700, 6800], cuerpo: [300, 3], vol: [0.1, 0.2], desigual: 0.12,
  },
  // 650cc: monocilíndrica grande, grave y ronca
  alta: {
    archivo: 'alta_loop', base: 20, res: [[58, 1, 0.055], [112, 1, 0.04], [215, 0.9, 0.022], [470, 0.5, 0.012]], ruido: 0.22,
    vel: [0.5, 2.35], velArchivo: [0.75, 1.8], filtro: [750, 2800], cuerpo: [120, 5], vol: [0.26, 0.4], desigual: 0.22,
  },
  // Diésel de autobús y camión
  diesel: {
    archivo: 'diesel_loop', base: 34, res: [[72, 1, 0.03], [150, 0.8, 0.016], [900, 0.35, 0.004]], ruido: 0.4,
    vel: [0.5, 1.7], velArchivo: [0.7, 1.6], filtro: [700, 2200], cuerpo: [90, 6], vol: [0.22, 0.34], desigual: 0.06,
  },
  // Bicicleta: solo el piñón
  bici: { archivo: 'bici_loop', base: 24, res: [[2600, 0.5, 0.002]], ruido: 0.2, vel: [0, 1.4], velArchivo: [0.3, 1.5], filtro: [3500, 6000], cuerpo: [3000, 0], vol: [0, 0.03], desigual: 0.02 },
  // Cuatro cilindros: parejo y apagado
  carro: {
    archivo: 'carro_loop', base: 88, res: [[105, 1, 0.012], [240, 0.5, 0.007]], ruido: 0.07,
    vel: [0.32, 2], velArchivo: [0.7, 1.9], filtro: [330, 2300], cuerpo: [130, 5], vol: [0.12, 0.22], desigual: 0.08,
  },
};

/** Lazo perfecto de 16 explosiones: cada una es un golpe de aire que hace sonar el escape. */
export function sintetizarLazo(ctx, p) {
  const n = 16, T = Math.round(ctx.sampleRate / p.base), L = n * T, b = ctx.createBuffer(1, L, ctx.sampleRate), d = b.getChannelData(0);
  let semilla = 7;
  const azar = () => { semilla = (semilla * 16807) % 2147483647; return semilla / 2147483647; };
  for (let k = 0; k < n; k++) {
    const amp = 1 - azar() * p.desigual * 2, ini = k * T + Math.round((azar() - 0.5) * T * p.desigual * 0.2);
    const cola = Math.round(ctx.sampleRate * 0.25);
    for (let i = 0; i < cola; i++) {
      const t = i / ctx.sampleRate;
      let v = 0;
      for (const [f, a, c] of p.res) v += a * Math.exp(-t / c) * Math.sin(2 * Math.PI * f * t);
      v += (azar() * 2 - 1) * p.ruido * Math.exp(-t / 0.008);
      d[(ini + i + L) % L] += v * amp;
    }
  }
  let m = 0;
  for (const v of d) m = Math.max(m, Math.abs(v));
  for (let i = 0; i < L; i++) d[i] = Math.tanh((d[i] / m) * 1.6) * 0.8;
  return b;
}

/** Una voz de motor. Sigue a un vehículo a través de `v.rpm` (0 ralentí .. 1 corte) y `v.ctrl.gas`. */
export class VozMotor {
  constructor(audio, posicional) {
    const c = this.ctx = audio.ctx;
    this.audio = audio;
    this.filtro = c.createBiquadFilter();
    this.filtro.type = 'lowpass';
    this.filtro.Q.value = 0.8;
    this.cuerpo = c.createBiquadFilter();
    this.cuerpo.type = 'peaking';
    this.vol = audio._gan(0);
    this.pan = posicional ? audio._pan(5, 1.6, 90) : null;
    this.filtro.connect(this.cuerpo).connect(this.vol);
    if (this.pan) this.vol.connect(this.pan).connect(audio.afuera); else this.vol.connect(audio.maestro);
    this.nombre = null;
    this.gasPrevio = false;
  }

  _poner(nombre) {
    this.nombre = nombre;
    this.fuente?.stop();
    const { lazo } = this.audio.lazos[nombre], p = PERFILES[nombre];
    this.lazo = lazo;
    this.fuente = this.ctx.createBufferSource();
    this.fuente.buffer = lazo;
    this.fuente.loop = true;
    this.fuente.connect(this.filtro);
    this.fuente.start();
    this.cuerpo.frequency.value = p.cuerpo[0];
    this.cuerpo.gain.value = p.cuerpo[1];
  }

  /** tono: 1 parado; algo más si viene, algo menos si se aleja. */
  seguir(v, volumen = 1, tono = 1) {
    const t = this.ctx.currentTime, ir = (p, x, k = 0.04) => this.audio._ir(p, x, k);
    if (!v) { ir(this.vol.gain, 0, 0.09); this.gasPrevio = false; return; }
    const nombre = v.esp.motor, p = PERFILES[nombre], datos = this.audio.lazos[nombre];
    if (this.nombre !== nombre || this.lazo !== datos.lazo) this._poner(nombre);
    const gas = v.ctrl.gas > 0 && v.corte <= 0, rpm = clamp(v.rpm, 0, 1.1), vel = datos.deArchivo ? p.velArchivo : p.vel;
    const tiembla = rpm < 0.06 ? 1 + Math.sin(t * 9) * 0.025 : 1; // ralentí que respira
    ir(this.fuente.playbackRate, lerp(vel[0], vel[1], rpm) * tiembla * tono, 0.03);
    ir(this.filtro.frequency, lerp(p.filtro[0], p.filtro[1], clamp(rpm * 0.65 + (gas ? 0.35 : 0), 0, 1)));
    ir(this.vol.gain, volumen * lerp(p.vol[0], p.vol[1], clamp(rpm * 0.5 + (gas ? 0.5 : 0), 0, 1)));
    if (this.pan) this.audio._ubicar(this.pan, v.pos);
    // Al soltar el gas arriba, el escape petardea (más en las grandes)
    if (this.gasPrevio && v.ctrl.gas <= 0 && rpm > 0.55 && v.esMoto && nombre !== 'bici') {
      const n = nombre === 'alta' ? 4 : 2, sal = this.pan ?? this.audio.maestro;
      for (let i = 0; i < n; i++) this.audio._golpeRuido(sal, t + 0.08 + i * 0.09 + Math.random() * 0.05, 0.07, (nombre === 'alta' ? 0.4 : 0.16) * volumen, 'lowpass', nombre === 'alta' ? 420 : 1500);
    }
    this.gasPrevio = v.ctrl.gas > 0;
  }
}
