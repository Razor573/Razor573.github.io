---
title: "Meridian"
subtitle: "Multimodal desktop AI assistant with hedged parallel Vertex AI regions, 1,200 ms decision routing, and a browser companion"
summary: "Standalone GPL-3.0 desktop AI assistant (originated from Blueturboguy07/cue at ~24k LOC; expanded by +29,064 lines across 78 files and 568 passing unit tests) with hedged Vertex AI streaming, fast decision routing, grounded company dossiers, and dual-speaker STT isolation."
rank: 2
category: "AI Systems"
ownership: "own"
ownershipLabel: "Standalone hard fork · +29k LOC"
upstreamRepo: "Blueturboguy07/cue (GPL-3.0 base at 18f3887)"
repoUrl: "https://github.com/Razor573/meridian"
status: "Active · v1.0.0 · 568/568 tests passing"
timeframe: "Oct – Dec 2026"
stack: ["JavaScript", "Node.js", "Electron", "Vertex AI", "SSE Streaming", "Chrome Extension", "Node Test Runner"]
highlights:
  - "Rewrote src/vertex-ai.js (975 lines) to race Vertex AI regions in parallel with abort-aware SSE reading, a 20 s first-chunk deadline, a 15 s watchdog keep-alive, and a 45 s non-streaming fallback."
  - "Routed fast decision calls across all providers through Gemini Decision 1 with a 1,200 ms timeout and Settings status row (commit 1ed3e7f)."
  - "Added grounded company dossiers, dual-speaker STT cross-talk isolation, a Manifest V3 browser companion with secret redaction, security/lifecycle fixes, and 568 passing Node unit tests."
diagramId: "meridian"
featured: true
---

## How Meridian started and what broke first

Meridian started from `Blueturboguy07/cue` (a ~24,000-line GPL-3.0 Electron desktop overlay providing the base window shell, audio capture plumbing, local Whisper support, and starter providers). Over 46 commits across October to December 2026, my additions grew past the original codebase (`+29,064` insertions and `-1,207` deletions across 78 files), so I split it out as its own standalone GPL-3.0 repository ([Razor573/meridian](https://github.com/Razor573/meridian)) while keeping the full upstream git history and GPL-3.0 attribution intact in `NOTICE` and `LICENSE`.

The work kicked off as soon as I wired Google Cloud Vertex AI into the desktop app and started using it interactively. My first pass walked regions sequentially: try the user's preferred region, and on a 404 fall over to `global`, then `us-central1`, then `europe-west2`. In real sessions on 24 October 2026, that fell apart in three ways at once. Sometimes a region accepted the POST request, sent back `200 OK`, and sat silent until the outer 20-second inactivity watchdog killed the whole turn without trying another region. Worse, consuming a Fetch `ReadableStream` with a plain `for await` loop ignores `AbortSignal` while no bytes are arriving, so stalled sockets wouldn't unwind cleanly even when cancelled. On top of that, Vertex started throwing intermittent HTTP 409 conflicts, and the old code only retried 404s.

Two other problems showed up alongside streaming: lightweight routing decisions (deciding whether a live transcript fragment actually needs an answer or which reasoning tier to pick) felt sluggish when routed through large models, and dual-speaker audio transcription leaked cross-talk between the microphone and system loopback channels.

## What I built on top of the base

While the initial Electron shell, overlay lifecycle, and base Whisper integration came from `Blueturboguy07/cue` (commit `18f3887`), Meridian's core AI reliability, context, and security layers are my work (`+29,064 / -1,207` lines):

1. **Hedged parallel Vertex AI client (`src/vertex-ai.js`, `test/vertex-ai.test.js`, `test/vertex-and-ui-upgrades.test.js`).** Pure-Node RS256 service-account JWT signing (with Application Default Credentials fallback and an in-memory `tokenCache`) paired with a multi-region streaming engine. Instead of walking regions serially, it fires `[preferredLocation, 'global', 'us-central1', 'europe-west2']` concurrently, retries HTTP 429, 409, and 5xx with jittered exponential backoff, races every stream read against an `AbortSignal`, aborts every losing region on the first thought or token, enforces a 20-second first-chunk deadline with one retry round, pulses a silent keep-alive every 15 seconds so the outer watchdog doesn't kill a live retry, and falls back to a 45-second hedged `:generateContent` call only if zero chunks have been displayed.
2. **1,200 ms decision routing (`src/decisions.js`, `src/llm.js`, commit `1ed3e7f`).** Routes quick decision calls across all configured providers through Gemini Decision 1 with a hard 1,200 ms timeout and a Settings status row, degrading cleanly if the fast endpoint isn't available or misses the budget.
3. **Browser companion and grounded company dossiers (`src/company-dossier.js`, `src/companion-server.js`, `src/claim-verifier.js`, `src/followup-resolver.js`, `src/latency-tracer.js`, `companion-extension/`).** Added a Manifest V3 Chrome extension talking to a local companion HTTP server with tested secret redaction (stripping OpenAI keys, Google API keys, GitHub tokens, JWTs, and private-key blocks before browser text reaches a prompt), persisted company dossiers fetched via non-streaming Vertex grounded search (`758d189`), and black-screenshot detection falling back to companion capture (`fcdcbd8`).
4. **Dual-speaker STT isolation, live thinking UI, and lifecycle hardening (`70624e0`, `e5d3a4e`, `b261966`–`0163cf8`).** Added cross-talk suppression logic and tests, pulled the live transcript feed out into its own floating side card, streamed collapsible thinking steps, wired provider/thinking keyboard toggles (`Ctrl+Shift+Alt+Left/Right` and `Ctrl+Shift+Alt+T`), and landed an 11-commit security and lifecycle hardening pass fixing HTML escaping on OAuth callbacks, URL scheme validation, audio start/stop races, watchdog stream aborts, and split-brain auto-answer double dispatch.

## How it fits together

The diagram above traces a request from desktop inputs (screen capture, Chrome companion text, dual-speaker transcripts, and persisted dossiers) through the decision router and into `src/vertex-ai.js`.

Inside `streamVertexGenerateContent()`, auth resolves once via `tokenCache`, then `runHedgeWithDeadline()` spins up a separate `AbortController` per candidate region. Every region streams SSE `data:` lines into `consumeVertexSseStream()`. The moment any region produces its first `thought` or `token`, `winner` locks to that region, `abortLosers()` cancels every other in-flight fetch and reader immediately, and the 20-second deadline timer clears. If both streaming attempts fail with zero tokens shown, `generateVertexContent()` runs one final hedged non-streaming `:generateContent` race with a 45-second cap.

## The nastiest part: aborting stalled streams cleanly

The hardest bug to get right was deterministic cancellation. When a remote socket stalls after sending `200 OK` headers, `for await (const chunk of response.body)` simply parks until the next packet arrives, which might be never. Even after calling `ctrl.abort()`, losing regions sitting in retry backoff (`setTimeout`) or blocked inside `reader.read()` either hung `Promise.all` or leaked buffered SSE chunks after another region had already won.

Two small helpers fixed both issues. `sleep(ms, signal)` listens for `abort` and resolves immediately so a losing region in 429 backoff exits on the spot. `readWithSignal(reader, signal)` races `reader.read()` against a one-shot `abort` listener that calls `reader.cancel()` and resolves `{ done: true }`. Because a cancelled reader returns `{ done: true }` cleanly instead of throwing, I also had to add an explicit `if (ctrl.signal.aborted)` check after the SSE loop so a user cancel wouldn't look like a successful empty answer.

The other sneaky interaction was `main.js`'s own 20-second `STREAM_INACTIVITY_MS` watchdog. While a retry round or the 45-second fallback was legitimately working, 20 seconds of UI silence caused `main.js` to abort the request from outside. Calling `onThought('')` every 15 seconds until `forwardedAny` turns true keeps the watchdog happy without rendering anything, since `main.js` ignores empty thoughts.

## Decisions and trade-offs

Firing 3 to 4 regions immediately costs extra short-lived prefill requests compared to staggered hedging, since every turn hits multiple regions until the fastest one sends its first byte. For an interactive single-user desktop tool where a 15-second hang ruins the moment, trading a bit of fan-out for predictable time-to-first-token was worth it.

Once `forwardedAny` is `true`, there is strictly no fallback. If the winning region dies halfway through a paragraph, throwing the error is ugly, yet falling back to `:generateContent` and pasting a second copy of the answer underneath the half-finished stream is far worse.

Writing the JWT signer with `node:crypto` and testing with Node's built-in `node:test` runner plus ephemeral generated RSA keys (`crypto.generateKeyPairSync`) avoided pulling in heavy cloud SDKs and keeps all 568 unit tests running offline in roughly 5 seconds.

## Status and what I'd change next

Meridian is published at v1.0.0 with all **568 unit tests passing** (`npm test`: 568 pass, 0 fail).

If I put another pass into it, I'd add a short staggered hedge delay (around 300–500 ms) informed by `src/latency-tracer.js` to trim redundant requests when the primary region is healthy, move experimental OAuth provider config strictly into runtime configuration, and package clean release builds under the Meridian branding.

## Repo and deeper write-up

Full source code, GPL-3.0 `NOTICE`, and all 568 unit tests live at [github.com/Razor573/meridian](https://github.com/Razor573/meridian). I also wrote a code walkthrough of the hedging state machine in [Hedged parallel Vertex regions in Meridian](/blog/hedged-parallel-vertex-regions-in-meridian).
