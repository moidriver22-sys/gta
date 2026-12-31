/**
 * Las armas. El orden es lo que se manda por la red: lo nuevo va al final.
 *   cadencia: s entre tiros · auto: dispara mientras se mantiene · dano: por bala · balas: perdigones de cada tiro
 *   alcance: m (hasta la mitad pega completo, después va perdiendo) · abre: dispersión quieto · patada: cuánto sube la mira
 *   mano: se maneja con una sola mano, así que sirve al volante y en moto; las largas, a pie o de pasajero en un carro
 */
export const ARSENAL = {
  glock: { nombre: 'Glock', la: 'la Glock', malla: 'pistola', cargador: 17, cadencia: 0.17, auto: false, dano: 26, balas: 1, alcance: 70, abre: 0.005, recarga: 1.15, patada: 0.018, mano: true, precio: 60, caja: 34, cuesta: 15, nota: 'Pareja en todo' },
  revolver: { nombre: '.38', la: 'el .38', malla: 'revolver', cargador: 6, cadencia: 0.44, auto: false, dano: 54, balas: 1, alcance: 85, abre: 0.002, recarga: 1.9, patada: 0.036, mano: true, precio: 90, caja: 18, cuesta: 15, nota: 'Lento, pero cada tiro duele' },
  uzi: { nombre: 'Uzi', la: 'la Uzi', malla: 'uzi', cargador: 32, cadencia: 0.085, auto: true, dano: 13, balas: 1, alcance: 42, abre: 0.022, recarga: 1.5, patada: 0.009, mano: true, precio: 180, caja: 64, cuesta: 25, nota: 'Ráfagas de cerca, la mejor sobre la moto' },
  escopeta: { nombre: 'Escopeta', la: 'la escopeta', malla: 'escopeta', cargador: 6, cadencia: 0.85, auto: false, dano: 13, balas: 8, alcance: 26, abre: 0.045, recarga: 2.3, patada: 0.055, mano: false, precio: 220, caja: 18, cuesta: 20, nota: 'De cerca tumba de una; de lejos, nada' },
  fusil: { nombre: 'Fusil', la: 'el fusil', malla: 'fusil', cargador: 30, cadencia: 0.115, auto: true, dano: 25, balas: 1, alcance: 110, abre: 0.007, recarga: 1.8, patada: 0.015, mano: false, precio: 420, caja: 60, cuesta: 40, nota: 'El más largo y el más caro' },
};
export const ORDEN = Object.keys(ARSENAL);

/** Lo que le queda a una bala después de `d` metros. */
export const danoA = (e, d) => e.dano * (d < e.alcance / 2 ? 1 : Math.max(0.4, 1 - (d / e.alcance - 0.5) * 1.2));
