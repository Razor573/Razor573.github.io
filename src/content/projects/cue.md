---
title: "cue Fork"
subtitle: "Hedged parallel Vertex AI regions, 1,200 ms decision routing, and conversation intelligence in an Electron AI assistant"
summary: "35-commit fork of Blueturboguy07/cue adding multi-region hedged Vertex AI streaming with abort-aware SSE consumption, cross-provider fast decision routing, grounded company dossiers, dual-speaker STT isolation, and a browser companion."
rank: 2
category: "AI Systems"
ownership: "fork"
ownershipLabel: "Fork — Vertex Reliability & Routing"
upstreamRepo: "Blueturboguy07/cue"
repoUrl: "https://github.com/Razor573/cue"
status: "Active · 35 commits ahead"
timeframe: "Oct 2026 – Dec 2026"
stack: ["JavaScript", "Node.js", "Electron", "Vertex AI", "SSE Streaming", "Chrome Extension", "Node Test Runner"]
highlights:
  - "Rebuilt src/vertex-ai.js (975 lines) with hedged parallel regional SSE streaming, abort-aware readers, 20 s first-chunk deadlines, 15 s watchdog keep-alive, and 45 s non-streaming fallback."
  - "Routed all providers' fast decision calls through Gemini Decision 1 with a 1,200 ms timeout and graceful fallback (commit 1ed3e7f)."
  - "Added grounded company dossier extraction, dual-speaker STT cross-talk isolation, a Manifest V3 browser companion extension with secret stripping, and dedicated Node unit test suites."
diagramId: "cue"
featured: true
---

## The problem

`cue` (`Blueturboguy07/cue`) is an open-source Electron desktop AI assistant that captures screen context and meeting audio and streams answers through user-supplied model keys. Running it interactively on Google Cloud Vertex AI exposed three concrete reliability and latency issues.

First, single-region sequential failover was too slow for live desktop interaction. Walking candidate regions one after another (`preferred`, then `global`, then `us-central1`, then `europe-west2`) meant a stalled region could hold the connection open until `cue`'s 20-second inactivity watchdog killed the whole turn. Worse, standard `for await` loops over Fetch response streams do not unblock when an `AbortSignal` fires while the server is silent, and transient serving conflicts (HTTP 409) terminated calls immediately without retry.

Second, conversational automation features (deciding whether a live transcript fragment is a real question, resolving follow-ups, or choosing fast vs smart reasoning) incurred noticeable latency when routed through large reasoning models.

Third, meeting context often lived in the browser or required structured background about a company, while dual-speaker microphone and loopback transcription suffered from cross-talk bleed between speakers.

## What I built

Upstream (`Blueturboguy07/cue`) provides the Electron shell, overlay window lifecycle, audio capture scaffolding, local Whisper support, and base provider plumbing. Over 35 commits touching 70 files, my fork (`Razor573/cue`) adds four major subsystems alongside comprehensive unit tests:

1. **Hedged parallel Vertex AI client (`src/vertex-ai.js`, `test/vertex-ai.test.js`, `test/vertex-and-ui-upgrades.test.js`).** Pure-Node RS256 JWT signing from Service Account JSON (plus Application Default Credentials fallback and token caching), paired with a four-layer streaming reliability stack: parallel regional hedging across the deduplicated set of `[preferredLocation, 'global', 'us-central1', 'europe-west2']`, abort-aware `ReadableStream` SSE parsing (`readWithSignal`), exponential backoff with jitter on HTTP 429/409/5xx (`fetchWithRetry`), a 20-second first-chunk deadline with one retry round (`runHedgeWithDeadline`), a 15-second silent keep-alive pulse so `cue`'s watchdog never kills a healthy retry, and a 45-second hedged non-streaming `:generateContent` fallback that runs only when zero chunks have been emitted.
2. **Low-latency decision routing (`src/decisions.js`, `src/llm.js`, commit `1ed3e7f`).** Routes lightweight decision calls across all configured providers through Gemini Decision 1 with a hard 1,200 ms timeout and a Settings status row, keeping interactive gating fast while degrading cleanly if the fast model is unavailable or slow.
3. **Conversation intelligence and browser companion (`src/company-dossier.js`, `src/companion-server.js`, `src/claim-verifier.js`, `src/followup-resolver.js`, `src/latency-tracer.js`, `companion-extension/`).** Added a Manifest V3 Chrome companion extension talking to a local companion server with secret-redaction tests (stripping API keys, JWTs, GitHub tokens, and private key blocks before text reaches prompts), plus persistent company dossiers populated via non-streaming Vertex grounded search (`758d189`) and black-screenshot fallback detection (`fcdcbd8`).
4. **Dual-speaker STT isolation and live thinking UX (`70624e0`, `e5d3a4e`, `92fdf3b`).** Implemented speaker cross-talk suppression tests and logic, detached the live transcript feed into an independent side card, added collapsible live thinking steps, and wired global provider/thinking cycling shortcuts (`Ctrl+Shift+Alt+Left/Right` and `Ctrl+Shift+Alt+T`) with a live status pill.

## Architecture

As shown in the architecture diagram above, incoming desktop context (screen capture, browser companion payloads, dual-speaker audio transcripts, and persisted company dossiers) passes through the decision router before hitting `src/vertex-ai.js`.

Inside `streamVertexGenerateContent()`, authentication resolves once via the in-memory `tokenCache`. `runHedgeWithDeadline()` then launches one `AbortController` per candidate region in parallel. Inside `hedgedStream()`, every region parses incoming SSE `data:` frames into typed `thought` or `token` chunks. The moment any region delivers its first chunk, `winner` locks to that location, `abortLosers()` cancels every remaining controller immediately, and the first-chunk deadline timer clears. If streaming fails or times out twice without having displayed any token, control falls through to `generateVertexContent()` over `:generateContent` across the same region set.

## Hardest technical challenge

Making cancellation deterministic across layered timeouts and stalled SSE sockets was the hardest engineering problem. In Node's Fetch implementation, awaiting `for await (const chunk of response.body)` can remain parked indefinitely if a remote endpoint accepts the TCP connection and headers (`200 OK`) and then stops sending bytes. Aborting the `AbortController` alone did not always release a stalled reader promptly across mock and real streams, which meant losing regions could leak chunks after a winner had already started streaming, or a user cancel (`Ctrl+Enter`) could hang.

I solved this by writing `readWithSignal(reader, signal)` to race `reader.read()` explicitly against a one-shot `abort` listener that calls `reader.cancel()` and resolves `{ done: true, value: undefined }` immediately. On top of that, `hedgedStream()` checks `if (ctrl.signal.aborted)` after `consumeVertexSseStream()` returns so an aborted stream never masquerades as a completed empty response, and `sleep(ms, signal)` resolves early on abort so losing regions sitting in retry backoff exit instantaneously instead of delaying `Promise.all`.

A second subtle bug involved `cue`'s own 20-second stream inactivity watchdog in `main.js`. While a Vertex retry round or the 45-second non-streaming fallback was legitimately working, silence on the UI channel tripped the outer watchdog. Emitting an empty thought (`onThought('')`) every 15 seconds until `forwardedAny` becomes true resets the watchdog timer cleanly because `main.js` only renders non-empty thoughts.

## Key decisions and trade-offs

- **Hedge immediately rather than staggered hedging.** Firing 3 to 4 regions concurrently trades modest extra request fan-out (aborted on first chunk) for predictable tail latency when one Google Cloud region is degraded. Because losing streams are aborted as soon as the first thought or token arrives, duplicate generation time is small.
- **Strict no-fallback rule after first chunk.** Once `forwardedAny` is `true`, a mid-stream failure throws the real error rather than falling back to `:generateContent`. Retrying after partial tokens are visible would duplicate text in the UI.
- **Zero-dependency crypto and Node's built-in test runner.** Signing RS256 service-account JWTs with `node:crypto` and testing with `node:test` plus generated ephemeral RSA keys (`crypto.generateKeyPairSync`) keeps the reliability layer portable and testable offline without Google SDK bloat.

## Current status

Active fork at 35 commits ahead of the last merged upstream point (`68e577c`, v0.2.5) and 129 commits behind current `Blueturboguy07/cue`. The Vertex AI reliability suite, decision routing tests, dossier tests, and companion secret-redaction tests are all committed in `test/`.

## What I would do next

1. Add a short staggered hedge delay (for example, 300–500 ms before launching secondary regions) with latency metrics from `src/latency-tracer.js` to cut redundant fan-out during healthy periods while keeping p99 protection.
2. Simplify provider authentication configuration so optional experimental OAuth providers stay isolated behind explicit runtime configuration rather than bundled client constants.
3. Rebase or merge the 129 upstream commits accumulated since October 2026 to decide which upstream refactors are worth pulling in.

## Repository

Full source code and test suites are public at [github.com/Razor573/cue](https://github.com/Razor573/cue). For a line-by-line walkthrough of the hedging state machine with code excerpts, see [Hedged parallel Vertex regions in cue](/blog/hedged-parallel-vertex-regions-in-cue).
