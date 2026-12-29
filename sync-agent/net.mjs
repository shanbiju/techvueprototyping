/**
 * Network helper for the sync agent: every request has a timeout, and short
 * outages (DNS blips, dropped Wi-Fi, 5xx/429) are retried with backoff.
 */

const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

export function describeNetworkError(err) {
  if (!(err instanceof Error)) return String(err);
  if (err.name === 'TimeoutError') return 'Request timed out';
  // Node reports most network faults as a bare "fetch failed"; the reason is in `cause`
  const cause = err.cause;
  const detail = cause?.code || cause?.message;
  return detail ? `${err.message} (${detail})` : err.message;
}

export async function postJson(url, body, headers, options = {}) {
  const {
    attempts = 4,
    timeoutMs = 30_000,
    baseDelayMs = 1_000,
    fetchImpl = fetch,
  } = options;

  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) return await res.json();

      const text = (await res.text()).slice(0, 300);
      lastError = new Error(`HTTP ${res.status}: ${text}`);
      if (!RETRYABLE_STATUS.has(res.status)) throw Object.assign(lastError, { permanent: true });
    } catch (err) {
      if (err?.permanent) throw err;
      lastError = err;
    }
    if (attempt < attempts) {
      await new Promise((r) => setTimeout(r, baseDelayMs * 2 ** (attempt - 1)));
    }
  }
  throw new Error(describeNetworkError(lastError));
}
