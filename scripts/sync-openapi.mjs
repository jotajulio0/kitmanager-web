import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = resolve(__dirname, '..');

const localSpecPath = resolve(projectRoot, 'openapi/openapi.yaml');
const generatedTypesPath = resolve(projectRoot, 'src/app/core/api/schema.d.ts');

const candidateSources = [
  process.env.OPENAPI_SOURCE ? resolve(process.cwd(), process.env.OPENAPI_SOURCE) : null,
  resolve(projectRoot, '../kitmanager/docs/openapi.yaml'),
  resolve(projectRoot, '../kitnets/docs/openapi.yaml'),
].filter(Boolean);

const resolvedSource = candidateSources.find((candidate) => existsSync(candidate));

let specOrigin = '';

if (resolvedSource) {
  mkdirSync(dirname(localSpecPath), { recursive: true });
  copyFileSync(resolvedSource, localSpecPath);
  specOrigin = `copied from ${resolvedSource}`;
  console.log(`[api:sync] Synced OpenAPI spec -> ./openapi/openapi.yaml (${specOrigin})`);
} else if (existsSync(localSpecPath)) {
  specOrigin = 'existing committed ./openapi/openapi.yaml';
  console.log(
    '[api:sync] Notice: No sibling backend OpenAPI spec found (checked OPENAPI_SOURCE, ../kitmanager/docs/openapi.yaml, ../kitnets/docs/openapi.yaml). Continuing with existing local ./openapi/openapi.yaml.'
  );
} else {
  console.error(
    [
      '[api:sync] Error: Could not locate an OpenAPI specification.',
      'Checked:',
      '  - process.env.OPENAPI_SOURCE (not set or file not found)',
      '  - ../kitmanager/docs/openapi.yaml',
      '  - ../kitnets/docs/openapi.yaml',
      '  - ./openapi/openapi.yaml (local fallback not present)',
      '',
      'Provide the spec path via environment variable and re-run:',
      '  OPENAPI_SOURCE=/path/to/openapi.yaml npm run api:sync',
    ].join('\n')
  );
  process.exit(1);
}

mkdirSync(dirname(generatedTypesPath), { recursive: true });

const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
execFileSync(
  npxCmd,
  ['openapi-typescript', './openapi/openapi.yaml', '-o', './src/app/core/api/schema.d.ts'],
  {
    cwd: projectRoot,
    stdio: 'inherit',
  }
);

const typesSizeKb = (statSync(generatedTypesPath).size / 1024).toFixed(1);
console.log(
  `[api:sync] Done: OpenAPI spec (${specOrigin}) -> ./src/app/core/api/schema.d.ts (${typesSizeKb} kB)`
);
