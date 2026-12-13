/**
 * `prisma migrate deploy`, tried up to four times.
 *
 * Neon's free compute sleeps when idle and can take longer to wake than
 * Prisma waits, so a deployment failed on "P1001: Can't reach database server"
 * with nothing wrong (13.12.2026). Waiting and retrying covers that; a real
 * migration error fails all four tries and the build stops as before.
 */
import { spawnSync } from 'node:child_process';

const ATTEMPTS = 4;
const WAIT_MS = 15_000;

for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
  const run = spawnSync('npx', ['prisma', 'migrate', 'deploy'], { stdio: 'inherit', shell: true });
  if (run.status === 0) process.exit(0);
  if (attempt === ATTEMPTS) break;
  console.log(`[migrate] attempt ${attempt} failed; trying again in ${WAIT_MS / 1000}s`);
  await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
}
console.error(`[migrate] failed ${ATTEMPTS} times`);
process.exit(1);
