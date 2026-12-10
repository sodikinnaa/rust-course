// Bundles the browser app with esbuild into public/ (served by the Worker's static assets).
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const result = await build({
  entryPoints: { app: join(root, 'web/src/main.ts') },
  outdir: out,
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  loader: { '.woff2': 'file' },
  assetNames: 'assets/[name]-[hash]',
  publicPath: '/',
  logLevel: 'info',
  metafile: true,
});

copyFileSync(join(root, 'web/index.html'), join(out, 'index.html'));
copyFileSync(join(root, 'web/_headers'), join(out, '_headers'));

const bytes = Object.entries(result.metafile.outputs)
  .filter(([f]) => /\.(js|css)$/.test(f))
  .map(([f, o]) => `${f.split('/').pop()} ${(o.bytes / 1024).toFixed(0)} KB`)
  .join(', ');
console.log(`web: ${bytes}`);
