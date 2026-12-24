import { PrismaClient } from '@prisma/client';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const api = fileURLToPath(new URL('../', import.meta.url));
const profile = new URL('../.env.supabase', import.meta.url);
const config = existsSync(profile) ? parseEnv(readFileSync(profile, 'utf8')) : {};
const uri = process.env.SUPABASE_DATABASE_URL || config.SUPABASE_DATABASE_URL;
const password = process.env.SUPABASE_DB_PASSWORD || config.SUPABASE_DB_PASSWORD;

function stop(message) {
  console.error(message);
  process.exit(1);
}

if (!uri) stop('Set SUPABASE_DATABASE_URL in apps/api/.env.supabase to the Session pooler URI.');
let url;
try {
  url = new URL(uri);
} catch {
  stop('Invalid Supabase database URI. Copy the full PostgreSQL Session pooler URI.');
}
if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
    !url.hostname.endsWith('.pooler.supabase.com') || url.port !== '5432' ||
    !url.username.includes('.') || url.pathname !== '/postgres' || url.hash) {
  stop('Use the Session pooler URI from Connect, with a project-specific username and port 5432.');
}
if (password) url.password = encodeURIComponent(password);
if (!url.password || (!password && /^(%5b.*%5d|\[.*\])$/i.test(url.password))) {
  stop('Set SUPABASE_DB_PASSWORD in apps/api/.env.supabase.');
}
// Use a private schema and a small session pool for this long-running API.
url.search = new URLSearchParams({
  schema: 'arcivo', sslmode: 'require', connection_limit: '3', connect_timeout: '15',
}).toString();
process.env.DATABASE_URL = url.href;
const command = process.argv[2];
if (!['check', 'deploy', 'dev', 'start'].includes(command)) stop('Choose check, deploy, dev or start.');

async function check() {
  const db = new PrismaClient({ datasourceUrl: url.href });
  try {
    const [info] = await db.$queryRaw`
      SELECT (SELECT extnamespace::regnamespace::text FROM pg_extension WHERE extname = 'pg_trgm') AS trgm,
        to_regclass('arcivo.users') IS NOT NULL AS initialized,
        EXISTS (SELECT FROM pg_namespace WHERE nspname = 'arcivo') AS present`;
    if (info.trgm && info.trgm !== 'arcivo') {
      stop('pg_trgm is installed outside the arcivo schema. Check extension placement before migrating.');
    }
    if (info.present) {
      const [state] = await db.$queryRaw`
        SELECT EXISTS (SELECT FROM pg_tables WHERE schemaname = 'arcivo') AS occupied,
          to_regclass('arcivo._prisma_migrations') IS NOT NULL AS managed`;
      if (state.occupied && !state.managed) stop('The arcivo schema contains other tables. Inspect it before using it.');
    }
    console.log('Connected to Supabase PostgreSQL. Arcivo tables ' +
      (info.initialized ? 'detected.' : 'not yet initialized.'));
    if (['start', 'dev'].includes(command) && !info.initialized) stop('Run npm run db:supabase:deploy first.');
  } catch (error) {
    stop('Supabase connection check failed (' + (error.errorCode || error.code || 'connection') +
      '). Verify the project, session URI, password, network and database permissions.');
  } finally {
    await db.$disconnect();
  }
}

await check();
if (command === 'deploy') {
  const cli = createRequire(import.meta.url).resolve('prisma/build/index.js');
  const result = spawnSync(process.execPath, [cli, 'migrate', 'deploy'], { cwd: api, stdio: 'inherit' });
  process.exitCode = result.status ?? 1;
} else if (command === 'dev') {
  const cli = createRequire(import.meta.url).resolve('@nestjs/cli/bin/nest.js');
  const result = spawnSync(process.execPath, [cli, 'start', '--watch'], { cwd: api, stdio: 'inherit' });
  process.exitCode = result.status ?? 1;
} else if (command === 'start') {
  await import('../dist/main.js');
}
