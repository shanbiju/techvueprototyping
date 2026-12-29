import { describe, expect, it, vi } from 'vitest';
import { describeNetworkError, postJson } from './net.mjs';

const reply = (status, body = {}) => new Response(JSON.stringify(body), { status });
const send = (fetchImpl) => postJson('https://example.test', {}, {}, { fetchImpl, attempts: 3, baseDelayMs: 1 });

describe('postJson', () => {
  it('recovers from a dropped connection and a server error', async () => {
    const fetchImpl = vi.fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(reply(503))
      .mockResolvedValueOnce(reply(200, { upserted: 1 }));
    await expect(send(fetchImpl)).resolves.toEqual({ upserted: 1 });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('does not retry a rejected key', async () => {
    const fetchImpl = vi.fn().mockImplementation(async () => reply(401, { error: 'Unauthorized' }));
    await expect(send(fetchImpl)).rejects.toThrow('HTTP 401');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('reports the underlying cause once attempts run out', async () => {
    const err = Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } });
    const fetchImpl = vi.fn().mockRejectedValue(err);
    await expect(send(fetchImpl)).rejects.toThrow('fetch failed (ENOTFOUND)');
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
});

it('names timeouts plainly', () => {
  expect(describeNetworkError(Object.assign(new Error('x'), { name: 'TimeoutError' }))).toBe('Request timed out');
});
