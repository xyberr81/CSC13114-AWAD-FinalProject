import type { Config } from '@react-router/dev/config';

export default {
  ssr: false,
  // deploy.sh builds next to the version that is being served.
  buildDirectory: process.env.WEB_BUILD_DIR ?? 'build',
} satisfies Config;
