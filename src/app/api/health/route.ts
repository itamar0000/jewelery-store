import { prisma } from '@/lib/db';
import { reportProblem } from '@/lib/monitoring/alert';

/**
 * Is the site able to serve a customer? It answers, and the database answers.
 *
 * Polled from outside every half hour (.github/workflows/uptime.yml); a 503 or
 * no answer fails that check, and GitHub emails the repository's owner. When
 * the site is up but the database is not, the site also emails the alert
 * address itself.
 *
 * Says nothing beyond ok / not ok: no versions, hosts or error text.
 */
export const dynamic = 'force-dynamic';

const DB_TIMEOUT_MS = 8_000;

export async function GET() {
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('database timeout')), DB_TIMEOUT_MS),
      ),
    ]);
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    await reportProblem({
      kind: 'database-down',
      where: 'GET /api/health',
      name: error instanceof Error ? error.name : 'Error',
      message: error instanceof Error ? error.message.slice(0, 300) : 'no answer',
    });
    return Response.json({ ok: false }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
