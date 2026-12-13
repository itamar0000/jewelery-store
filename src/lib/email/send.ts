/**
 * Sending one email, through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email).
 *
 * WHY RESEND, AND WHY NO SDK. Its free tier covers a small shop's volume, it
 * needs only DNS records on the shop's own domain, and its API is a single
 * POST - so this is `fetch`, not another dependency. Changing provider means
 * changing this file only: everything else calls `sendEmail`.
 *
 * NEVER THROWS. Email is a courtesy on top of a saved order: a provider outage
 * or a wrong key must not fail a checkout or an admin action. The outcome is
 * returned and logged (without the API key or the message body), and the
 * caller decides nothing on it.
 */

export interface EmailConfig {
  readonly apiKey: string;
  readonly from: string;
  readonly replyTo?: string;
  /**
   * False while the sender is Resend's shared test address: Resend then
   * delivers only to the account's own inbox, so the shop's notices go out
   * and the customers' are skipped (they would be refused anyway).
   */
  readonly customers: boolean;
}

export interface EmailMessage {
  readonly to: readonly string[];
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly replyTo?: string;
}

export type SendOutcome = 'sent' | 'skipped' | 'failed';

const RESEND_URL = 'https://api.resend.com/emails';

/**
 * Resend's shared sender, usable before the shop's domain is verified. It
 * delivers only to the address the Resend account was opened with.
 */
export const RESEND_TEST_SENDER = 'onboarding@resend.dev';

export interface SendResult {
  readonly outcome: SendOutcome;
  /** Resend's own words when it refused, for the admin's test button. */
  readonly error?: string;
}

export async function sendEmail(
  config: EmailConfig | null,
  message: EmailMessage,
  fetchImpl: typeof fetch = fetch,
): Promise<SendOutcome> {
  return (await deliverEmail(config, message, fetchImpl)).outcome;
}

/** `sendEmail`, keeping the reason for a refusal. Never throws either. */
export async function deliverEmail(
  config: EmailConfig | null,
  message: EmailMessage,
  fetchImpl: typeof fetch = fetch,
): Promise<SendResult> {
  const to = message.to.map((address) => address.trim()).filter(Boolean);
  if (!config || to.length === 0) return { outcome: 'skipped' };

  try {
    const response = await fetchImpl(RESEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: config.from,
        to,
        subject: message.subject,
        html: message.html,
        text: message.text,
        ...((message.replyTo ?? config.replyTo)
          ? { reply_to: message.replyTo ?? config.replyTo }
          : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      const error = await refusalReason(response);
      console.error(`[email] Resend refused "${message.subject}": ${error}`);
      return { outcome: 'failed', error };
    }
    return { outcome: 'sent' };
  } catch (error) {
    const name = error instanceof Error ? error.name : 'unknown error';
    console.error(`[email] Could not reach Resend for "${message.subject}":`, name);
    return { outcome: 'failed', error: `could not reach Resend (${name})` };
  }
}

/** "HTTP 403: You can only send testing emails to your own email address". */
async function refusalReason(response: Response): Promise<string> {
  let detail = '';
  try {
    const body: unknown = await response.json();
    if (body && typeof body === 'object' && 'message' in body) {
      detail = String((body as { message: unknown }).message).slice(0, 300);
    }
  } catch {
    // Not JSON: the status alone says enough.
  }
  return detail ? `HTTP ${response.status}: ${detail}` : `HTTP ${response.status}`;
}

/**
 * The configuration from the environment's values, or null while email is off.
 * The key alone turns it on: with no EMAIL_FROM the mail goes from Resend's
 * test sender under the shop's name, to the shop only. Setting EMAIL_FROM to an
 * address on the verified domain turns the customers' emails on.
 */
export function buildEmailConfig(
  values: {
    readonly EMAIL_API_KEY?: string;
    readonly EMAIL_FROM?: string;
    readonly EMAIL_REPLY_TO?: string;
    readonly CONTACT_EMAIL?: string;
  },
  siteName: string,
): EmailConfig | null {
  if (!values.EMAIL_API_KEY) return null;
  const from = values.EMAIL_FROM ?? `${siteName} <${RESEND_TEST_SENDER}>`;
  const replyTo = values.EMAIL_REPLY_TO ?? values.CONTACT_EMAIL;
  return {
    apiKey: values.EMAIL_API_KEY,
    from,
    customers: !from.includes(RESEND_TEST_SENDER),
    ...(replyTo ? { replyTo } : {}),
  };
}

/** "a@x.com, b@y.com" -> ["a@x.com", "b@y.com"]. */
export function splitAddresses(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}
