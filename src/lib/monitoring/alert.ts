import { SITE_NAME } from '@/lib/config/site';
import { buildEmailConfig, sendEmail, splitAddresses } from '@/lib/email/send';
import { siteProblemEmail, type SiteProblem } from '@/lib/email/templates';
import { env } from '@/lib/env';

import { createAlertGate } from './gate';

/**
 * "Something broke": one email to whoever looks after the site, so a fault is
 * known before a customer phones about it.
 *
 * Sent to ALERT_EMAIL_TO, else to the shop's own notice address. Only the
 * technical facts travel - the page, the error's name and message, the digest
 * to search the Vercel logs by - never the request's body, cookies or
 * headers, which can carry a customer's details.
 *
 * Never throws: reporting a failure must not become a second one.
 */
const gate = createAlertGate();

export async function reportProblem(problem: SiteProblem, now = Date.now()): Promise<void> {
  try {
    const config = buildEmailConfig(env, SITE_NAME);
    const to = splitAddresses(env.ALERT_EMAIL_TO ?? env.ORDER_NOTIFY_TO ?? env.CONTACT_EMAIL);
    if (!config || to.length === 0) return;
    if (!gate(`${problem.kind}|${problem.where}|${problem.message.slice(0, 200)}`, now)) return;
    await sendEmail(config, { to, ...siteProblemEmail(problem, new Date(now)) });
  } catch (error) {
    console.error(
      '[alert] could not report a problem:',
      error instanceof Error ? error.name : error,
    );
  }
}

/** An Error, or whatever was thrown, as the few words an alert needs. */
export function describeError(error: unknown): { name: string; message: string; digest?: string } {
  if (error instanceof Error) {
    const digest = (error as Error & { digest?: unknown }).digest;
    return {
      name: error.name,
      message: error.message.slice(0, 500),
      ...(typeof digest === 'string' ? { digest } : {}),
    };
  }
  return { name: 'Thrown value', message: String(error).slice(0, 500) };
}
