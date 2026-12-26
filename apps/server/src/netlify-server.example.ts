import { createRaminoServer } from './server.js';

export const config = {
  path: ['/api/*', '/ws']
};

const instance = createRaminoServer();
export default instance.server;
