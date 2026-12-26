import { onShutdown, type Config } from '@netlify/server';
import { createRaminoServer } from '../../apps/server/src/server.js';

export const config: Config = {
  path: ['/api/*', '/ws']
};

const instance = createRaminoServer();

onShutdown(async ({ drained }) => {
  for (const client of instance.wss.clients) {
    try {
      client.close(1012, 'Server restarting');
    } catch {
      // ignore already-closing socket
    }
  }
  await drained;
  instance.shutdown();
});

export default instance.server;
