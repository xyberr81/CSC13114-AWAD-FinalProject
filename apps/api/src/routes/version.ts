import type { FastifyPluginCallback } from 'fastify';

export interface VersionRouteDeps {
  /** The commit this build was made from; the image sets it (deploy/Dockerfile.api). */
  commit?: string;
}

export const versionRoutes: FastifyPluginCallback<VersionRouteDeps> = (app, { commit }, done) => {
  app.get('/version', (_request, reply) => {
    // A cached answer after a deployment would name the previous version.
    void reply.header('cache-control', 'no-store');
    return { commit: commit || 'unknown' };
  });
  done();
};
