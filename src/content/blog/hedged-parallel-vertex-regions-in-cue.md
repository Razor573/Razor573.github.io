---
title: "Hedged parallel Vertex regions in cue"
description: "Why sequential Vertex AI region failover failed under real-time desktop streaming, and how I replaced it in Razor573/cue with hedged parallel SSE streams, abort-aware readers, and a zero-duplication fallback."
pubDate: 2026-12-15
tags: ["Vertex AI", "Node.js", "Streaming", "Reliability", "cue"]
readingTime: "7 min read"
relatedProject: "cue"
relatedProjectTitle: "cue Fork"
repoUrl: "https://github.com/Razor573/cue"
---

When you call an LLM from a batch script, a 12-second tail stall or a transient HTTP 409 is an annoyance you retry in a loop. When you call Google Cloud Vertex AI from an interactive desktop assistant like `cue` (`Razor573/cue`), a single silent region breaks the entire session.

The first Vertex AI client I wrote for `cue` followed the textbook fallback pattern: pick the user's preferred region, try `streamGenerateContent?alt=sse`, and if it returns `404` (model unavailable in that location), walk sequentially to `global`, then `us-central1`, then `europe-west2`. On paper it looked sensible. Under live use on 24 October 2026, it failed in three distinct ways:

1. **Silent TCP hangs killed the turn.** One Vertex region accepted the POST request, returned `200 OK`, and emitted zero SSE bytes. Because the old client walked regions one at a time, it sat on the stalled socket until `cue`'s outer 20-second stream inactivity watchdog killed the entire request without ever trying another region.
2. **`for await` ignored `AbortSignal` while idle.** Consuming a Fetch `ReadableStream` with a plain `for await (const chunk of response.body)` loop only checks the abort flag *between* chunks. While a stalled server sends nothing, awaiting the next chunk can hang right through a timeout or user cancel.
3. **HTTP 409 serving conflicts died without retry.** Console logs showed real Vertex 409 conflicts (`2026-10-24 21:27-21:30 AZT`) terminating calls immediately because the old code retried only `404`s.

In commit `92fdf3b`, I replaced that sequential loop in `src/vertex-ai.js` with a four-layer reliability pipeline: hedged parallel regions, an abort-aware SSE reader, a 20-second first-chunk deadline with one retry round and watchdog keep-alive, and a hedged non-streaming `:generateContent` fallback.

## Racing candidate regions in parallel

The idea behind hedged requests (popularised by Dean and Barroso's *The Tail at Scale*) is simple: instead of waiting 20 seconds to learn that `europe-west2` is sluggish before trying `us-central1`, fire all candidate regions concurrently and let the first healthy stream win.

In `streamVertexGenerateContent()`, the candidate set deduplicates the user's preferred location against three defaults:

```js
// src/vertex-ai.js
const candidateLocations = Array.from(new Set([
  preferredLocation,
  'global',
  'us-central1',
  'europe-west2'
]));
```

Each location gets its own `AbortController`. `hedgedStream()` launches every regional attempt via `locations.map(...)`, and every attempt runs `fetchWithRetry()` (up to 3 tries with exponential backoff plus jitter on HTTP `429`, `409`, `500`, `502`, `503`, `504`) before consuming SSE frames. The instant *any* region emits its first real chunk (either a reasoning `thought` or an answer `token`), it claims `winner`, aborts every other controller, and clears the deadline timer:

```js
// src/vertex-ai.js
onChunk: (kind, text) => {
  if (winner === null) {
    winner = location;
    abortLosers(location);
    if (typeof onFirstChunk === 'function') onFirstChunk();
  }
  if (winner === location && typeof onChunk === 'function') onChunk(kind, text);
}
```

That `if (winner === location)` guard is essential. Even after calling `ctrl.abort()` on losing controllers, a buffered chunk already sitting in a loser's SSE line splitter might still invoke `onChunk` synchronously in the same microtask turn. Checking `winner === location` guarantees zero token interleaving from losing regions, a property locked down explicitly in `test/vertex-ai.test.js` (`hedge: fastest region wins, slow region output never leaks`).

## Making SSE reads and backoff genuinely abort-aware

Hedging only works if losing requests and stalled sockets actually unwind the moment they are aborted. Two helper primitives handle that in `src/vertex-ai.js`.

First, `sleep(ms, signal)` resolves immediately when `signal` aborts instead of waiting out the timer. If a losing region hit a `429` and is sitting in a 2-second backoff while `global` already won and finished a short answer, `Promise.all(attempts)` would otherwise hang waiting for the loser's `setTimeout` to expire.

Second, `readWithSignal(reader, signal)` races `reader.read()` directly against a one-shot `abort` listener:

```js
// src/vertex-ai.js
function readWithSignal(reader, signal) {
  if (!signal) return reader.read();
  if (signal.aborted) return Promise.resolve({ done: true, value: undefined });
  return new Promise((resolve) => {
    const onAbort = () => {
      try { reader.cancel(); } catch (_) {}
      resolve({ done: true, value: undefined });
    };
    signal.addEventListener('abort', onAbort, { once: true });
    reader.read().then(
      (res) => {
        signal.removeEventListener('abort', onAbort);
        resolve(res);
      },
      () => {
        signal.removeEventListener('abort', onAbort);
        resolve({ done: true, value: undefined });
      }
    );
  });
}
```

Because `readWithSignal` returns `{ done: true }` on abort, `consumeVertexSseStream()` exits its loop cleanly rather than throwing. That created a subtle bug during early testing: a user-cancelled request returned `{ fullText: '', usage: null }` and looked like a successful empty answer. Adding an explicit abort check right after `attemptStreamRegion()` resolves closed that hole:

```js
if (ctrl.signal.aborted) {
  const abortErr = new Error('The operation was aborted.');
  abortErr.name = 'AbortError';
  throw abortErr;
}
```

## First-chunk deadline, one retry round, and the silent keep-alive

`runHedgeWithDeadline()` wraps `hedgedStream()` in an internal `AbortController` linked to both the caller's outer signal and a 20-second `FIRST_CHUNK_TIMEOUT_MS` timer. The timer clears as soon as `onFirstChunk` fires; once tokens are flowing, long answers are never cut off by the first-chunk deadline.

If no region emits a single byte within 20 seconds, `runHedgeWithDeadline()` aborts all regions and throws an error tagged `code = 'FIRST_CHUNK_TIMEOUT'`. Notice why tagging the error matters:

```js
// src/vertex-ai.js
if (err && err.code === 'FIRST_CHUNK_TIMEOUT') {
  try {
    const res = await runHedgeWithDeadline({ ...baseArgs, signal, onChunk }, FIRST_CHUNK_TIMEOUT_MS);
    stopKeepAlive();
    return { fullText: res.fullText, usage: res.usage, region: res.location, model, authMode: auth.authMode };
  } catch (err2) {
    if (signal && signal.aborted) throw err2;
    streamingError = err2;
  }
}
```

A genuine stall earns one fresh hedge retry round. Fast deterministic failures (such as HTTP `404` across every region or an invalid project ID) skip the second 20-second wait and drop straight to the fallback stage.

There was one remaining snag with `cue`'s architecture: `main.js` enforces its own 20-second `STREAM_INACTIVITY_MS` watchdog across all providers. If the first Vertex hedge stalled for 20 seconds and rolled into a retry round or the 45-second non-streaming fallback, `main.js` saw 20 seconds of silence and aborted the outer signal right as recovery began.

The fix is a 15-second keep-alive timer (`KEEPALIVE_MS = 15000`) inside `streamVertexGenerateContent()` that calls `onThought('')` until `forwardedAny` becomes `true`. In `main.js`, receiving a thought callback resets the inactivity watchdog, while empty strings are ignored by the renderer. The UI displays nothing spurious, and the outer watchdog stays out of the way until either recovery succeeds or the inner deadlines expire.

## The zero-duplication fallback boundary

If both streaming attempts yield nothing and `forwardedAny` is still `false`, `streamVertexGenerateContent()` runs a final 45-second hedged non-streaming `:generateContent` race (`generateVertexContent()`). Streaming endpoints occasionally misbehave under proxy or serving-tier congestion even when unary JSON generation succeeds; forwarding the unary response as a single `onToken(fb.fullText)` call saves the user's turn.

Conversely, if `forwardedAny` is already `true` and the winning stream drops halfway through an answer, `streamVertexGenerateContent()` refuses to fall back:

```js
// Anything already shown must never be duplicated by a fallback answer.
if (forwardedAny) throw streamingError;
```

Showing a partial answer followed by a clean error is honest; appending a brand-new complete answer onto the end of a half-streamed paragraph is confusing garbage. And if the fallback itself fails, `streamVertexGenerateContent()` rethrows `streamingError` rather than masking the root streaming failure with a secondary fallback error.

## Testing tail failures deterministically

None of this logic is trustworthy without deterministic fault injection. In `test/vertex-ai.test.js`, I used Node's built-in `node:test` runner and generated a real ephemeral 2048-bit RSA keypair via `crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })` so `createSignedJwt()` exercises real RS256 signing against a scripted `fetchImpl` mock.

The mock exposes `stalledBody()` (a `getReader()` whose `read()` returns a never-resolving promise) and `sseBody(chunks, { delayMs, failAfter })` so unit tests verify every nasty edge case in milliseconds: fastest region winning while slow regions abort without leaking chunks, user cancel aborting a stalled hedge promptly, `409`/`429` retry with backoff, mid-stream failure refusing to duplicate output via fallback, and clean failover when the preferred region returns `404`.

## Trade-offs worth acknowledging

Immediate parallel hedging across three or four regions is not free. Every turn sends multiple concurrent requests to Vertex AI until the fastest region emits its first chunk, which slightly increases quota consumption and short-lived outbound connections compared to sequential calls. For an interactive single-user desktop assistant where tail latency hurts far more than a fraction of a second of aborted prefill, that trade-off paid for itself on day one. If I were running this behind a high-throughput multi-tenant server, I would add a staggered hedge delay (for example, launching backup regions only if the primary has not emitted a first byte after 400 ms) using the timing hooks already in `src/latency-tracer.js`.
