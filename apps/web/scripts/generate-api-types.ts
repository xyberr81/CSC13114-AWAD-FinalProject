import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import openapiTS, { astToString } from 'openapi-typescript';
import type { OpenAPI3 } from 'openapi-typescript';
import { buildApp } from '../../api/src/app.js';

const here = dirname(fileURLToPath(import.meta.url));
const outPath = resolve(here, '../app/api/schema.d.ts');
const checkOnly = process.argv.includes('--check');

export async function generateApiTypes(): Promise<string> {
  const app = buildApp({ db: undefined as never, jwtSecret: 'openapi-typegen-placeholder' });
  await app.ready();
  try {
    const spec = app.swagger() as unknown as OpenAPI3;
    const ast = await openapiTS(spec);
    const header =
      '// Generated from @leetkob/api OpenAPI spec. Do not edit by hand — run `npm run openapi:gen`.\n';
    return header + astToString(ast);
  } finally {
    await app.close();
  }
}

async function readExisting(): Promise<string | null> {
  try {
    return await readFile(outPath, 'utf8');
  } catch {
    return null;
  }
}

async function main() {
  const next = await generateApiTypes();
  const current = await readExisting();

  if (checkOnly) {
    if (current !== next) {
      console.error(
        'apps/web/app/api/schema.d.ts is out of date with @leetkob/api. Run `npm run openapi:gen`.',
      );
      process.exitCode = 1;
      return;
    }
    console.log('OpenAPI types are up to date.');
    return;
  }

  if (current === next) {
    return;
  }

  await writeFile(outPath, next, 'utf8');
  console.log(`Wrote OpenAPI types to ${outPath}`);
}

await main();
