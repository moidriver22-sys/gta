import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

// Carpetas de public/ que el juego llena con archivos tuyos.
const CARPETAS = {
  texturas: ['texturas', /\.(jpe?g|png|webp)$/i],
  motos: ['audio/motos', /\.(wav|mp3|ogg)$/i],
  armas: ['audio/armas', /\.(wav|mp3|ogg)$/i],
  rumba: ['audio/rumba', /\.(wav|mp3|ogg)$/i],
};

// Expone la lista de archivos que existen en esas carpetas como módulo virtual.
// Así el juego nunca pide un archivo que no está (cero 404 en consola) y,
// en desarrollo, la página se recarga sola cuando agregas o quitas uno.
function pluginArchivos() {
  const ID = 'virtual:archivos';
  const RESUELTO = '\0' + ID;
  let raiz, salida;
  const listar = ([carpeta, tipo]) => {
    const dir = path.join(raiz, carpeta);
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir, { recursive: true }).map((f) => String(f).replaceAll('\\', '/')).filter((f) => tipo.test(f)).sort();
  };
  return {
    name: 'archivos-santa-cruz',
    configResolved(c) { raiz = c.publicDir; salida = path.resolve(c.root, c.build.outDir); },
    // Las fotos de referencia son solo para trabajar: no salen en el juego publicado
    closeBundle() { fs.rmSync(path.join(salida, 'referencias'), { recursive: true, force: true }); },
    resolveId(id) { return id === ID ? RESUELTO : undefined; },
    load(id) {
      if (id !== RESUELTO) return undefined;
      return `export default ${JSON.stringify(Object.fromEntries(Object.entries(CARPETAS).map(([k, c]) => [k, listar(c)])))};`;
    },
    configureServer(server) {
      const recargar = (archivo) => {
        const rel = path.relative(raiz, path.resolve(archivo)).replaceAll('\\', '/');
        if (!Object.values(CARPETAS).some(([c, tipo]) => rel.startsWith(`${c}/`) && tipo.test(rel))) return;
        const mod = server.moduleGraph.getModuleById(RESUELTO);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('add', recargar).on('unlink', recargar).on('change', recargar);
    },
  };
}

// Qué versión es esta: el commit (Vercel lo da; en tu computadora se le pregunta a Git) y cuándo se compiló.
function version(desarrollo) {
  let id = process.env.VERCEL_GIT_COMMIT_SHA;
  try { id ||= execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch { /* sin Git todavía */ }
  const fecha = new Date().toISOString();
  return { id: desarrollo ? 'desarrollo' : id?.trim().slice(0, 7) || 'local', fecha };
}

// Deja la versión en version.json, para que el juego abierto en un teléfono sepa si ya salió otra.
const pluginVersion = (v) => ({ name: 'version-santa-cruz', apply: 'build', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify(v) }); } });

export default defineConfig(({ command }) => {
  const v = version(command === 'serve');
  return {
  base: '/', // absoluta: así abre bien desde cualquier dirección del sitio
  define: { __VERSION__: JSON.stringify(v) },
  plugins: [pluginArchivos(), pluginVersion(v)],
  build: { chunkSizeWarningLimit: 1200 },
  };
});
