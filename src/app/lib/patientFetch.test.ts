import { createClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { patientFetch } from './patientFetch';

/** Limits short enough to test. */
const quick = patientFetch({ answerWithin: 150, resumeWithin: 150, uploadBytesPerSecond: 8 * 1024 });
const json = { headers: { 'content-type': 'application/json' } };
const after = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

/** The network: an address that never answers, stops half way, trickles, or takes its time over an upload. */
const network = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const signal = init!.signal!;
  const dropped = new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
  dropped.catch(() => undefined);
  const path = new URL(String(input)).pathname;
  if (path.endsWith('/silent')) return dropped;
  if (path.endsWith('/empty')) return new Response(null, { status: 204 });
  if (path.endsWith('/upload')) return Promise.race([after(300).then(() => new Response('"stored"', json)), dropped]);
  const parts = path.endsWith('/stops') ? ['[{"id":'] : ['[', '{"id"', ':', '"a"', '}', ']'];
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream<Uint8Array>({
      async pull(controller) {
        const part = parts.shift();
        if (part !== undefined) {
          await after(60);
          controller.enqueue(encoder.encode(part));
        } else if (path.endsWith('/stops')) await dropped.catch((reason) => controller.error(reason));
        else controller.close();
      },
    }),
    json,
  );
});

beforeEach(() => void vi.stubGlobal('fetch', network));
afterEach(() => {
  network.mockClear();
  vi.unstubAllGlobals();
});

describe('a request on a connection gone quiet', () => {
  it('fails when no answer starts, or when one stops', async () => {
    await expect(quick('http://api/silent')).rejects.toThrow('did not answer');
    const stopped = await quick('http://api/stops');
    await expect(stopped.text()).rejects.toThrow('stopped coming');
  });

  it('is left alone while anything still moves', async () => {
    // Longer than either limit in all, but never quiet for that long.
    const slow = await quick('http://api/slow');
    expect(slow.headers.get('content-type')).toBe('application/json');
    expect(await slow.json()).toEqual([{ id: 'a' }]);
    // 4 KB may take half a second to send before the answer is due.
    const sent = await quick('http://api/upload', { method: 'POST', body: 'x'.repeat(4096) });
    expect(await sent.json()).toBe('stored');
    const empty = await quick('http://api/empty');
    expect([empty.status, await empty.text()]).toEqual([204, '']);
  });

  it('still ends when the caller cancels it', async () => {
    const caller = new AbortController();
    const asked = quick('http://api/silent', { signal: caller.signal });
    caller.abort(new Error('changed my mind'));
    await expect(asked).rejects.toThrow('changed my mind');
  });

  it('is not repeated by the Supabase client, which would wait all over again', async () => {
    const client = createClient('http://api', 'key', { global: { fetch: quick }, auth: { persistSession: false } });
    const { data, error } = await client.from('silent').select('*');
    expect(data).toBeNull();
    // Nothing the server said: no code, so it is worded as a connection problem.
    expect(error?.code).toBeFalsy();
    expect(network).toHaveBeenCalledTimes(1);
  });
});
