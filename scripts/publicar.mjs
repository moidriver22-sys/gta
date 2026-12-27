// npm run publicar -- "qué cambió"   compila, hace commit, sube a GitHub y espera a que Vercel lo publique
// npm run verificar                  solo compara lo publicado con tu último commit
import { spawnSync } from 'node:child_process';

const SITIO = process.env.SITIO ?? 'https://mkdir-santa-cruz-gta-cd-santa-cruz.vercel.app';
const ESPERA = 6 * 60; // s
const git = (...a) => { const r = spawnSync('git', a, { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : null; };
const correr = (cmd, ...a) => { if (spawnSync(cmd, a, { stdio: 'inherit' }).status !== 0) salir(`Falló: ${cmd} ${a.join(' ')}`); };
const ver = (v) => `${new Date(v.fecha).toLocaleString('es-VE', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · ${v.id}`;
const salir = (m) => { console.error(`\n✖ ${m}`); process.exit(1); };

const solo = process.argv[2] === '--verificar', mensaje = process.argv.slice(2).join(' ') || 'Actualiza el juego';

if (!solo) {
  if (git('branch', '--show-current') !== 'main') salir('No estás en la rama main.');
  if (!git('remote', 'get-url', 'origin')) salir('Falta conectar GitHub: git remote add origin <dirección>');
  correr(process.execPath, 'node_modules/vite/bin/vite.js', 'build'); // si no compila, no se sube
  correr('git', 'add', '-A');
  if (git('status', '--porcelain')) correr('git', 'commit', '-m', mensaje); else console.log('Sin cambios nuevos; subo lo que falte.');
  correr('git', 'push', '-u', 'origin', 'main');
}

const id = git('rev-parse', 'HEAD')?.slice(0, 7);
if (!id) salir('Todavía no hay ningún commit.');
console.log(`\nEspero la versión ${id} en ${SITIO}`);
for (let s = 0; s <= (solo ? 0 : ESPERA); s += 10) {
  const v = await fetch(`${SITIO}/version.json?t=${Date.now()}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (v?.id === id) { console.log(`✔ Publicada: ${ver(v)}. Recarga el enlace en el teléfono.`); process.exit(0); }
  if (solo) salir(`En la web está ${v ? `${ver(v)}` : 'una versión anterior a este sistema'}.`);
  await new Promise((r) => setTimeout(r, 10000));
}
salir('Vercel no la publicó a tiempo. Mira el error en vercel.com, en la pestaña Deployments del proyecto.');
