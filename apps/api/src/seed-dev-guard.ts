// Decides whether the dev seed may run. Its accounts have a password the README publishes, so it
// runs only against a database on this machine unless ALLOW_DEV_SEED=1 says otherwise.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function databaseHost(databaseUrl: string): string {
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL is not a valid URL');
  }
  // pg lets a `host` query parameter override the host of the URL.
  const host = url.searchParams.get('host') ?? url.hostname;
  return host.replace(/^\[(.*)\]$/, '$1').toLowerCase();
}

export function devSeedDatabaseUrl(env: NodeJS.ProcessEnv): string {
  if (env.NODE_ENV === 'production') {
    throw new Error('Refusing to run dev seed when NODE_ENV=production.');
  }
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required');
  const host = databaseHost(databaseUrl);
  if (!LOCAL_HOSTS.has(host) && env.ALLOW_DEV_SEED !== '1') {
    throw new Error(
      `Refusing to run dev seed: the DATABASE_URL host "${host}" is not localhost, 127.0.0.1 or ::1. ` +
        'Set ALLOW_DEV_SEED=1 to seed it anyway.',
    );
  }
  return databaseUrl;
}
