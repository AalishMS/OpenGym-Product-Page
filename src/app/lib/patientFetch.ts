/**
 * `fetch` that gives up once the connection has gone quiet, so nothing that
 * waits for an answer waits for ever: neither the browser nor the Supabase
 * client sets a limit of its own. The app's `PatientClient`, with its limits.
 *
 * It limits silence, not the whole request. A large answer over a slow
 * connection that keeps moving is left to finish.
 */
export const LIMITS = {
  /** How long the server may take to start answering, beyond the time to send the request. */
  answerWithin: 30_000,
  /** How long an answer that has started may pause. */
  resumeWithin: 20_000,
  /** The slowest upload worth waiting for. */
  uploadBytesPerSecond: 8 * 1024,
};

export function patientFetch(limits = LIMITS): typeof fetch {
  return async (input, init) => {
    const quiet = new AbortController();
    init?.signal?.addEventListener('abort', () => quiet.abort(init.signal!.reason), { once: true });
    if (init?.signal?.aborted) quiet.abort(init.signal.reason);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wait = (milliseconds: number, message: string) => {
      clearTimeout(timer);
      // Named as an abort: the client does not repeat those, and a repeat would only wait again.
      timer = setTimeout(() => quiet.abort(new DOMException(message, 'AbortError')), milliseconds);
    };
    const size = typeof init?.body === 'string' ? init.body.length : 0;
    wait(limits.answerWithin + (size / limits.uploadBytesPerSecond) * 1000, 'The server did not answer.');
    let response: Response;
    try {
      response = await fetch(input, { ...init, signal: quiet.signal });
    } catch (error) {
      clearTimeout(timer);
      throw error;
    }
    if (!response.body) {
      clearTimeout(timer);
      return response;
    }
    const resume = () => wait(limits.resumeWithin, 'The answer stopped coming.');
    const body = response.body.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        start: resume,
        transform(chunk, controller) {
          resume();
          controller.enqueue(chunk);
        },
        flush: () => clearTimeout(timer),
      }),
    );
    return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
  };
}
