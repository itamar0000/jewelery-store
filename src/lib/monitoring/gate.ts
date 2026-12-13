/**
 * How many alert emails may go out: the same fault once per quiet period, and
 * never more than a handful an hour in all.
 *
 * A broken page can fail on every visit; without this a busy hour would bury
 * the inbox (and spend Resend's free quota) under one problem. Pure and kept
 * in memory per server instance - a fault seen by two instances may be
 * reported twice, which is acceptable for a warning.
 */
export interface AlertGateOptions {
  /** One email per signature within this period. */
  readonly repeatAfterMs: number;
  /** At most this many emails in any `windowMs`. */
  readonly maxPerWindow: number;
  readonly windowMs: number;
}

export const DEFAULT_ALERT_GATE: AlertGateOptions = {
  repeatAfterMs: 30 * 60_000,
  maxPerWindow: 6,
  windowMs: 60 * 60_000,
};

export function createAlertGate(options: AlertGateOptions = DEFAULT_ALERT_GATE) {
  const lastSent = new Map<string, number>();
  let recent: number[] = [];

  return function allow(signature: string, now: number): boolean {
    recent = recent.filter((at) => now - at < options.windowMs);
    const last = lastSent.get(signature);
    if (last !== undefined && now - last < options.repeatAfterMs) return false;
    if (recent.length >= options.maxPerWindow) return false;
    lastSent.set(signature, now);
    recent.push(now);
    if (lastSent.size > 500) lastSent.clear();
    return true;
  };
}
