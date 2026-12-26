import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const game = fileURLToPath(new URL('./Game', import.meta.url));
rmSync(game, { recursive: true, force: true });
cpSync(fileURLToPath(new URL('../web/dist', import.meta.url)), game, {
  recursive: true,
  filter: path => !path.endsWith('.map')
});

// WKWebView loads a local document. Use relative resources and a classic
// deferred script so file URLs don't require module or service-worker fetches.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildSync } from 'esbuild';
const html = join(game, 'index.html');
writeFileSync(html, readFileSync(html, 'utf8')
  .replace('<script type="module" crossorigin', '<script defer')
  .replace('rel="stylesheet" crossorigin', 'rel="stylesheet"')
  .replace(/<link rel="manifest".*?<\/script>/, '')
  .replaceAll('="/', '="./'));
for (const name of readdirSync(join(game, 'assets'))) {
  const path = join(game, 'assets', name);
  if (name.endsWith('.css')) {
    writeFileSync(path, readFileSync(path, 'utf8').replaceAll('url(/assets/', 'url(./'));
  }
  if (name.endsWith('.js')) {
    const source = readFileSync(path, 'utf8').replaceAll('"/assets/', '"./assets/').replaceAll('"ramino:"', '"file:"');
    const result = buildSync({ stdin: { contents: source }, format: 'iife', write: false, minify: true });
    writeFileSync(path, result.outputFiles[0].contents);
  }
}
