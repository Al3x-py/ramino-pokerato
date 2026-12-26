import { fileURLToPath } from 'node:url';
import { createRaminoServer } from './server.js';

export * from './server.js';

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const port = Number(process.env.PORT || 3001);
  const instance = createRaminoServer();
  instance.server.listen(port, () => {
    console.log(`Ramino Pokerato authoritative server listening on http://localhost:${port}`);
  });
}
