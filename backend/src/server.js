import http from 'node:http';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { pubsub } from './services/pubsub.js';
import { seedAdminUser, ensureDemoMatch } from './services/seedService.js';
import { ballSimulator } from './services/simulator.js';
import { wsServer } from './ws/wsServer.js';
import { logger } from './utils/logger.js';

async function bootstrap() {
  await connectDB(env.mongoUri);
  await pubsub.init();
  await seedAdminUser();
  await ensureDemoMatch(env.demoMatchId);

  const app = createApp();
  const server = http.createServer(app);
  wsServer.attach(server);

  server.listen(env.port, () => {
    logger.info('Krikbuzz Live server started', {
      port: env.port,
      wsPath: `/ws?matchId=${env.demoMatchId}&since=0`,
      env: env.nodeEnv,
    });
  });

  if (env.simulatorEnabled) {
    await ballSimulator.start(env.demoMatchId, env.ballIntervalMs);
  }

  const shutdown = async (signal) => {
    logger.info('Graceful shutdown initiated', { signal });
    ballSimulator.stop();
    await wsServer.close();
    await pubsub.close();
    await new Promise((resolve) => server.close(resolve));
    await disconnectDB();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('Fatal startup error', { error: err.message, stack: err.stack });
  process.exit(1);
});
