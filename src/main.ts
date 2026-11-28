/** Point d'entrée du serveur : compose l'application et démarre HTTP. */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createDemoRouter } from './adapters/http/demo-router';
import { createHttpApp } from './adapters/http/app';
import { buildContainer } from './composition';
import { seedDemoData } from './seed';

const port = Number(process.env.PORT ?? 4000);
const demo = process.env.DEMO !== 'false';
const latencyMs = Number(process.env.LATENCY_MS ?? 300);

const container = buildContainer({ latencyMs });
if (demo) {
  await seedDemoData(container);
}

const staticDir = fileURLToPath(new URL('../dist/web', import.meta.url));
const app = createHttpApp({
  useCases: container.useCases,
  directory: container.directory,
  demoRouter: demo ? createDemoRouter(container.database) : undefined,
  staticDir: existsSync(staticDir) ? staticDir : undefined,
});

const server = app.listen(port, () => {
  console.log(`API prête sur http://localhost:${port}/api (démo : ${demo ? 'oui' : 'non'})`);
});
server.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') {
    console.error(
      `Le port ${port} est déjà utilisé par un autre programme. Relancez avec PORT=<autre port>.`,
    );
    process.exit(1);
  }
  throw error;
});
