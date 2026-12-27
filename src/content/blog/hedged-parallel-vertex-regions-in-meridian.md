---
title: "Hedged parallel Vertex regions in Meridian"
description: "Why sequential Vertex AI failover kept stalling live desktop sessions, and how I rebuilt src/vertex-ai.js in Meridian (originally forked from cue) with hedged parallel SSE streams, abort-aware reads, and a non-duplicating fallback."
pubDate: 2026-12-15
tags: ["Vertex AI", "Node.js", "Streaming", "Reliability", "Meridian"]
readingTime: "6 min read"
relatedProject: "meridian"
relatedProjectTitle: "Meridian"
repoUrl: "https://github.com/Razor573/meridian"
---

If a batch job hits a 12-second tail stall or a stray HTTP 409 from an LLM endpoint, you shrug and retry it in a loop. Inside an interactive desktop assistant like Meridian ([Razor573/meridian](https://github.com/Razor573/meridian), originally started as a fork of `cue`), one silent region breaks the entire turn.

My first Vertex AI client used the obvious sequential failover loop: try the user's preferred region, and if `streamGenerateContent?alt=sse` returns `404`, try `global`, then `us-central1`, then `europe-west2`. It looked completely fine in quick manual tests, then broke in three ways at once during real use on 24 October 2026:

1. **Silent `200 OK` hangs killed the turn.** A region accepted the POST request, sent back `200 OK`, and emitted zero SSE bytes. Because the old loop walked regions one at a time, it sat on that dead socket until the outer 20-second inactivity watchdog aborted the whole request without ever trying a second region.
2. **`for await` ignored `AbortSignal` while silent.** Reading a Fetch `ReadableStream` with `for await (const chunk of response.body)` only checks `signal.aborted` *between* chunks. When nothing arrives, awaiting the next chunk can park right through a timeout or user cancel.
3. **HTTP 409 conflicts died immediately.** Real console logs (`2026-10-24 21:27-21:30 AZT`) showed serving-side 409s killing calls outright because the old code only retried 404s.

In commit `92fdf3b`, I ripped out the sequential loop in `src/vertex-ai.js` and replaced it with parallel regional hedging, an abort-aware SSE reader, a 20-second first-chunk deadline with one retry round plus watchdog keep-alive, and a hedged non-streaming `:generateContent` fallback.

## Racing candidate regions in parallel

The idea behind hedged requests (from Dean and Barroso's *The Tail at Scale*) is simple: don't wait 20 seconds to discover `europe-west2` is having a bad minute before asking `us-central1`. Fire the candidate regions together and let the first stream that actually sends bytes win.

`streamVertexGenerateContent()` deduplicates the user's preferred region against three defaults:

```js
// src/vertex-ai.js
const candidateLocations = Array.from(new Set([
  preferredLocation,
  'global',
  'us-central1',
  'europe-west2'
]));
```

Each region gets its own `AbortController`. `hedgedStream()` launches every regional attempt concurrently, and each attempt runs `fetchWithRetry()` (up to 3 tries with exponential backoff plus jitter on HTTP `429`, `409`, `500`, `502`, `503`, `504`) before consuming SSE frames. The instant any region yields its first chunk (a `thought` or a `token`), it claims `winner`, aborts every other controller, and clears the deadline timer:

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

Checking `if (winner === location)` before forwarding isn't paranoia. Even after `ctrl.abort()`, a losing region can still have one buffered SSE line finishing in the same microtask turn. Locking forwarding strictly to `winner` guarantees slow regions never interleave garbage tokens into the live answer, which is locked down directly in `test/vertex-ai.test.js` (`hedge: fastest region wins, slow region output never leaks`).

## Making reads and backoff unwind immediately on abort

Hedging falls apart if aborted losers hang around holding `Promise.all` open or keep stalled readers parked. Two tiny helpers in `src/vertex-ai.js` handle both.

First, `sleep(ms, signal)` resolves early the moment `signal` fires. Without that, a losing region sitting in a 2-second `429` backoff would delay `Promise.all(attempts)` even after `global` already streamed a short answer and finished.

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

Returning `{ done: true }` cleanly on abort immediately caused one sneaky bug in early tests: a user cancel made `consumeVertexSseStream()` exit quietly and look like a successful empty reply (`fullText: ''`). Adding an explicit abort check right after `attemptStreamRegion()` resolves closed that hole:

```js
if (ctrl.signal.aborted) {
  const abortErr = new Error('The operation was aborted.');
  abortErr.name = 'AbortError';
  throw abortErr;
}
```

## First-chunk deadline, one retry round, and the 15-second keep-alive

`runHedgeWithDeadline()` wraps `hedgedStream()` with an internal `AbortController` wired to both the caller's outer signal and `FIRST_CHUNK_TIMEOUT_MS` (20 seconds). The timer clears the instant `onFirstChunk` fires, so once tokens start flowing, long answers are never cut short.

If no region sends a single chunk in 20 seconds, `runHedgeWithDeadline()` aborts all regions and throws an error tagged `code = 'FIRST_CHUNK_TIMEOUT'`. Tagging that error lets `streamVertexGenerateContent()` separate stalls from fast deterministic errors:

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

A silent stall gets one fresh retry round. Fast failures (404 everywhere, bad project ID) skip burning another 20 seconds and go straight to the fallback path.

There was still one clash left with the Electron host process: `main.js` runs its own 20-second `STREAM_INACTIVITY_MS` watchdog across all providers. Right as a Vertex stall finished its first 20-second deadline and rolled into the retry round or the 45-second fallback, `main.js` saw 20 seconds of silence and killed the outer signal.

The workaround is a 15-second timer (`KEEPALIVE_MS = 15000`) inside `streamVertexGenerateContent()` that calls `onThought('')` until `forwardedAny` turns true. `main.js` resets the watchdog on any thought callback while refusing to render empty strings, so nothing flickers in the UI and recovery gets to finish.

## Never duplicating partial output

If streaming finishes with `forwardedAny === false`, `streamVertexGenerateContent()` falls back to a 45-second hedged unary `:generateContent` call (`generateVertexContent()`) across the same regions and emits the answer via one `onToken(fb.fullText)` call. Occasionally SSE streaming gets wedged under serving congestion while unary JSON generation still answers fine.

On the other hand, once `forwardedAny` is already `true`:

```js
// Anything already shown must never be duplicated by a fallback answer.
if (forwardedAny) throw streamingError;
```

Stopping mid-sentence with a real error is annoying; appending a brand-new full response onto the end of a half-rendered paragraph is worse. And if the fallback itself fails, we rethrow `streamingError` so the user sees the real streaming failure instead of a secondary fallback error.

## Testing tail stalls offline

To verify every nasty corner without hitting Google Cloud, `test/vertex-ai.test.js` uses Node's built-in `node:test` runner and generates a real ephemeral 2048-bit RSA keypair via `crypto.generateKeyPairSync()` so `createSignedJwt()` signs for real against a scripted `fetchImpl` mock.

The mock provides `stalledBody()` (a `getReader()` whose `read()` returns a never-resolving promise) and `sseBody(chunks, { delayMs, failAfter })`. That lets unit tests prove in milliseconds that slow regions abort cleanly without leaking chunks, user cancel exits a stalled hedge right away, 409/429 backoff works, mid-stream failure never falls back, and 404 on the preferred region fails over cleanly.

## The obvious trade-off

Firing 3 to 4 regions immediately isn't free: every turn sends extra short-lived prefill requests until the fastest region emits its first chunk. For an interactive single-user desktop app where tail latency is immediately painful, that small quota overhead was an easy trade. On a busy multi-tenant backend I'd add a staggered delay (launching backup regions only if the primary hasn't answered after ~400 ms) using the timing hooks already sitting in `src/latency-tracer.js`.
