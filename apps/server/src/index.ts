import { Accounts } from './database.js';
import sirv from 'sirv';
import { fileURLToPath } from 'node:url';
import { createRaminoServer } from './server.js';

export * from './server.js';

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const port = Number(process.env.PORT || 3001);
  const serveWeb = sirv(fileURLToPath(new URL('../../web/dist/', import.meta.url)), {
    etag: true,
    setHeaders(res, path) {
      res.setHeader('Cache-Control', path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
    }
  });
  const instance = createRaminoServer(serveWeb, Accounts.configured());
  instance.server.listen(port, () => {
    console.log(`Ramino Pokerato authoritative server listening on http://localhost:${port}`);
  });
}
