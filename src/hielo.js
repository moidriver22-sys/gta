/**
 * Cómo se encuentran dos aparatos que están en redes distintas.
 * STUN le dice a cada uno su dirección en internet, y con eso suele bastar entre casas. Cuando una red no deja
 * entrar conexiones directas (datos móviles, oficinas), hace falta TURN: un relevo por el que pasa todo.
 */
const PUBLICOS = ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'];
const { VITE_TURN_URL, VITE_TURN_USERNAME, VITE_TURN_CREDENTIAL } = import.meta.env;
const pelar = (s) => String(s ?? '').trim().replace(/^["']|["']$/g, ''); // al copiar a Vercel se cuelan espacios y comillas

/** Lee el TURN de las variables. Si algo está mal se ignora y se avisa: un dato torcido no puede tumbar la sala. */
export function leerTurn(url, usuario, clave) {
  const urls = pelar(url).split(/[\s,]+/).map(pelar).filter(Boolean), username = pelar(usuario), credential = pelar(clave);
  if (!urls.length || !window.RTCPeerConnection) return { falta: 'sin TURN configurado (VITE_TURN_URL)' };
  const buenas = urls.map((u) => (/^turns?:/i.test(u) ? u : /^[\w.-]+(:\d+)?(\?transport=(udp|tcp))?$/i.test(u) ? `turn:${u}` : null)).filter((u) => u && /^turns?:(\[[\da-f:]+\]|[\w.-]+)(:\d{1,5})?(\?transport=(udp|tcp))?$/i.test(u));
  if (!buenas.length) return { falta: 'VITE_TURN_URL no sirve: debe ser como turn:servidor.com:3478' };
  if (!username || !credential) return { falta: 'faltan VITE_TURN_USERNAME o VITE_TURN_CREDENTIAL' };
  const servidor = { urls: buenas, username, credential };
  try { new RTCPeerConnection({ iceServers: [servidor] }).close(); } catch (e) { return { falta: `el navegador no acepta VITE_TURN_URL (${e.message})` }; }
  return { servidor };
}

const turn = leerTurn(VITE_TURN_URL, VITE_TURN_USERNAME, VITE_TURN_CREDENTIAL);
export const HAY_TURN = !!turn.servidor;
/** Con ?relevo en la dirección todo pasa por el TURN: sirve para probarlo aunque los aparatos estén en la misma casa. */
export const SOLO_RELEVO = HAY_TURN && new URLSearchParams(location.search).has('relevo');

export const RED = { iceServers: [{ urls: PUBLICOS }, ...(HAY_TURN ? [turn.servidor] : [])], iceTransportPolicy: SOLO_RELEVO ? 'relay' : 'all', bundlePolicy: 'max-bundle' };

/** Se llama al entrar a una sala: deja dicho en la consola con qué se cuenta. */
export function anunciar() {
  if (HAY_TURN) console.info(`[red] STUN público y TURN (${turn.servidor.urls.join(', ')})${SOLO_RELEVO ? '. Prueba: todo por el relevo' : ''}`);
  else console.info(`[red] Solo STUN público: ${turn.falta}. Entre algunas redes móviles puede no haber voz`);
}

/** Anota qué caminos encontró una conexión, para explicar después por qué falló. */
export function vigilar(pc) {
  const v = pc.vigia = { tipos: new Set(), errores: new Map() };
  pc.addEventListener('icecandidate', ({ candidate: c }) => { const t = /typ (\w+)/.exec(c?.candidate ?? '')?.[1]; if (t) v.tipos.add(t); });
  pc.addEventListener('icecandidateerror', (e) => { if (/^turn/i.test(e.url ?? '')) v.errores.set(e.errorCode, e.errorText || ''); });
}

/** Por qué no conectó, para la consola. */
export function motivo(pc) {
  if (!pc) return 'no se armó la conexión';
  const { tipos, errores } = pc.vigia, estado = `ICE ${pc.iceConnectionState}, caminos: ${[...tipos].join(', ') || 'ninguno'}`;
  if (!pc.remoteDescription) return `el otro aparato no contestó (${estado})`;
  if (tipos.has('relay')) return `hay relevo TURN, pero no se pudo cruzar con el otro aparato (${estado})`;
  if (!HAY_TURN) return `${tipos.has('srflx') ? 'las dos redes no se dejan conectar directo' : 'esta red bloquea las conexiones directas'} y no hay TURN: ${turn.falta} (${estado})`;
  if (errores.has(401) || errores.has(403)) return `el TURN rechazó el usuario o la clave (${estado})`;
  const [codigo, texto] = [...errores][0] ?? [];
  return `el TURN no respondió${codigo ? ` (error ${codigo} ${texto})` : ''}: revisa la dirección, o si se acabó la cuota (${estado})`;
}

/** ¿La conexión pasa por el relevo? */
export async function porRelevo(pc) {
  const datos = await pc.getStats();
  let par = null;
  datos.forEach((d) => { if (d.type === 'transport' && d.selectedCandidatePairId) par = datos.get(d.selectedCandidatePairId); });
  if (!par) datos.forEach((d) => { if (d.type === 'candidate-pair' && d.nominated && d.state === 'succeeded') par = d; });
  return [par?.localCandidateId, par?.remoteCandidateId].some((i) => i && datos.get(i)?.candidateType === 'relay');
}
