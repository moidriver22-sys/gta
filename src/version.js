/* global __VERSION__ */
/** { id, fecha } del build: id es el commit de Git; fecha, cuándo se compiló (ISO). */
export const VERSION = __VERSION__;
/** Para mostrarla, en la hora de cada teléfono. */
export const TEXTO = `Versión ${new Date(VERSION.fecha).toLocaleString('es-VE', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · ${VERSION.id}`;

/** ¿Hay en el servidor una versión distinta a la que está corriendo? Sin conexión, no molesta. */
async function hayNueva() {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return false;
    const v = await r.json();
    return v.id !== VERSION.id || v.fecha !== VERSION.fecha;
  } catch { return false; }
}

/** Avisa al arrancar y al volver a la página: en el teléfono suele quedar abierta días sin recargar. */
export function vigilarVersion(avisar) {
  if (!import.meta.env.PROD) return;
  let ultima = 0;
  const mirar = async () => {
    if (document.visibilityState !== 'visible' || Date.now() - ultima < 15000) return;
    ultima = Date.now();
    if (await hayNueva()) avisar();
  };
  document.addEventListener('visibilitychange', mirar);
  window.addEventListener('pageshow', mirar);
  mirar();
}
