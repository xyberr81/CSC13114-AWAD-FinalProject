import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { reactRouter } from '@react-router/dev/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

const execFileAsync = promisify(execFile);

const webPort = Number(process.env.WEB_PORT ?? 5173);
const apiTarget = process.env.API_TARGET ?? 'http://127.0.0.1:3000';
const apiSrcDir = resolve(import.meta.dirname, '../api/src');

/** Auto-regenerates app/api/schema.d.ts on startup and whenever apps/api/src changes. */
function openApiCodegenPlugin(): Plugin {
  let running = false;
  let queued = false;

  async function syncTypes(log: (msg: string) => void) {
    if (running) {
      queued = true;
      return;
    }
    running = true;
    try {
      const { stdout } = await execFileAsync('npm', ['run', '--silent', 'openapi:gen'], {
        cwd: import.meta.dirname,
      });
      if (stdout.trim()) log(stdout.trim());
    } catch (err) {
      log(`openapi:gen failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      running = false;
      if (queued) {
        queued = false;
        await syncTypes(log);
      }
    }
  }

  return {
    name: 'leetkob-openapi-codegen',
    async buildStart() {
      await syncTypes((msg) => this.info(msg));
    },
    configureServer(server) {
      server.watcher.add(apiSrcDir);
      const onApiChange = (file: string) => {
        if (file.startsWith(apiSrcDir) && file.endsWith('.ts')) {
          void syncTypes((msg) => server.config.logger.info(`[openapi] ${msg}`));
        }
      };
      server.watcher.on('change', onApiChange);
      server.watcher.on('add', onApiChange);
      server.watcher.on('unlink', onApiChange);
    },
  };
}

export default defineConfig({
  plugins: [openApiCodegenPlugin(), tailwindcss(), reactRouter()],
  resolve: {
    tsconfigPaths: true,
  },
  server: {
    host: '127.0.0.1',
    port: webPort,
    strictPort: true,
    proxy: {
      '/v1': {
        target: apiTarget,
        changeOrigin: true,
      },
      '/docs': {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
});
