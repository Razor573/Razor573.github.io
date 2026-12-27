---
title: "Mika 2 (fork)"
subtitle: "Adding Google Cloud Vertex AI and Pause Mika to an Android AI agent, and keeping the fork alive through 1,733 upstream commits"
summary: "My fork of wangzan101/Mika (installed side by side as com.wangzan101.mika2). Adds a Vertex AI provider and a one-tap Pause switch so banking apps open without wiping ADB pairing."
rank: 1
category: "AI Systems"
ownership: "fork"
ownershipLabel: "Fork — Vertex AI & Pause Mika"
upstreamRepo: "wangzan101/Mika"
repoUrl: "https://github.com/Razor573/Mika"
companionRepoUrl: "https://github.com/Razor573/mika2-morphe-patches"
companionRepoLabel: "Companion: mika2-morphe-patches (2 stars)"
status: "Active · v75 (0.1.74)"
timeframe: "Nov – Dec 2026"
stack: ["Kotlin", "Android", "Jetpack Compose", "OkHttp", "Coroutines", "Vertex AI", "JUnit", "GitHub Actions"]
highlights:
  - "Built the Vertex AI provider in Kotlin (VertexModel, service-account JWT signing in VertexAuth, USD pricing tables, and shared GeminiCodec schema sanitisation)."
  - "Built Pause Mika (originally PR #804 Banking Mode): one persisted flag gating tasks, triggers, MCP, BuiltinShellEngine, and AccessibilityRepair so banking apps open without unpairing."
  - "Merged 1,733 upstream commits across 16 merges (up to 593 commits and 3,031 files in one go) while keeping CI green."
diagramId: "mika"
featured: true
---

## Why I forked Mika

Mika (`wangzan101/Mika`) is an open-source Android AI agent that runs apps, browses the web, and carries out background tasks using an `AccessibilityService` and an on-device shell helper paired over wireless debugging. I wanted to keep it installed on my actual phone, not just test it on an emulator, and I immediately ran into two annoyances that upstream didn't support.

The first was model billing and auth. I had Google Cloud Vertex AI credits and wanted to run Gemini through Vertex rather than a consumer Gemini Developer API key. Vertex isn't a simple URL swap: it uses project-scoped regional hosts (`aiplatform.googleapis.com` and regional endpoints), OAuth 2.0 bearer tokens signed from a service-account PEM key, and stricter JSON Schema validation on tool calls than the consumer API.

The second problem was far more frustrating in daily use: Android banking apps flatly refuse to open when an AccessibilityService or wireless debugging is turned on. Disabling both manually every time I needed to make a transfer was tedious enough, except Mika actively fought me while I did it. Its watchdog inside `BuiltinShellEngine` and its automatic recovery loop inside `AccessibilityRepair` are designed to turn those exact capabilities back on if Android drops them. Unpairing the shell helper stopped the watchdog, but then I had to re-pair wireless debugging with a port and code afterwards. I wanted one switch that put the entire agent to sleep until I told it to wake up, without touching pairing state.

## Upstream vs what I wrote

Because this is a fork, it's worth drawing the line clearly. Upstream (`wangzan101/Mika`) owns the agent runtime, virtual-screen execution, shell pairing, channel gateways, MCP runtime, mini-apps, and the vast majority of the UI. My fork (`Razor573/Mika`, built with `applicationId = "com.wangzan101.mika2"` so it sits alongside upstream on the same phone) adds two maintained features plus the packaging guards to keep them working across merges.

The first is the Vertex AI provider (`VertexModel.kt`, `VertexAuth.kt`, `VertexPricing.kt`, and shared `GeminiCodec.kt`). `VertexModel` plugs into upstream's `ChatAdapter` for both unary (`:generateContent`) and SSE streaming (`:streamGenerateContent?alt=sse`) calls, refreshes expired bearer tokens once on HTTP 401, and attaches Google Search grounding when no tools are passed. `VertexAuth` validates service-account JSON, hashes credentials with SHA-256 so private keys never touch logs, signs RS256 JWTs locally via `java.security.Signature`, and caches tokens behind a coroutine `Mutex`. `VertexPricing` maps official Vertex endpoints to USD per-million-token tariffs (including the 2026 to 2027 rate shift for `gemini-3.8-flash`). In commit `4b3ed0b4f`, I also pulled 125 lines of tool-schema sanitisation out of `GeminiModel.kt` into `GeminiCodec.kt` so Vertex stopped rejecting newer tools over unsupported fields like `exclusiveMinimum`.

The second feature is Pause Mika (`MikaPause.kt`, `MikaPauseControl.kt`, `TaskPauseOps.kt`, `PauseScreen.kt`, `core/.../run/PauseFlag.kt`, and `strings_pause.xml` across 14 locale folders). It started on branch `pr/banking-mode` (PR #804) as "Banking mode" and later became `MikaPause` with an automatic one-time migration from `banking_mode` prefs. Tapping Pause writes a single synchronous boolean to disk (`SharedPreferences.commit()` on `Dispatchers.IO`), stops running and queued tasks, clears persistent follow-ups, asks `MikaAccessibilityService` to call `disableSelf()`, switches wireless debugging off if `WRITE_SECURE_SETTINGS` is granted, and moves `BuiltinShellEngine` to `BuiltinShellStatus.Paused` without calling `unpair()`. Every entry point (UI, scheduled triggers, channels, workflows, and remote MCP calls) checks `PauseFlag` and rejects new work with `mika_paused` instead of quietly queueing tasks to fire on resume.

On the packaging side, the fork disables upstream auto-update checks so official releases can't overwrite Mika 2, and updates `DownloadUrlsTest` to expect `Razor573/Mika` URLs. I also put up a small companion repo, [mika2-morphe-patches](https://github.com/Razor573/mika2-morphe-patches) (2 stars), with a single no-op Kotlin patch so Morphe Manager lets users install Mika 2 with Morphe as the installer of record.

## How the pieces fit together

The diagram at the top of the page shows how those fork additions hook into upstream without duplicating state. `MikaPause` is the only place that stores whether Mika is paused. The pure-Kotlin `core` module only sees a tiny `PauseFlag` functional interface, while Compose screens and `AccessibilityRepair` watch its `StateFlow<Boolean>`. Neither `BuiltinShellEngine` nor `AccessibilityRepair` keeps a local copy of the paused state; they re-read it at every async handoff and project `BuiltinShellStatus.Paused` from it.

On the model side, sharing `GeminiCodec` meant `VertexModel` only deals with service-account auth, regional URL formatting, headers (`Authorization` and `x-goog-user-project`), and pricing. Whenever upstream updates Gemini payload parsing or schema stripping, Vertex picks it up for free.

## The bugs that actually took time

Closing the concurrency races in Pause Mika was much harder than building the UI. Tapping Pause and immediately swiping home to open a banking app meant the teardown coroutine couldn't live in the Compose screen scope, or leaving the screen would cancel it halfway through. Worse, if the user hit Pause while `BuiltinShellEngine` was halfway through launching the helper (which can toggle wireless debugging on), the finishing launch would overwrite `Paused` back to `Running`.

Then in December, upstream added `UserOffStore` (`a11y_user_off`) so Mika would stop auto-enabling accessibility if a user turned it off by hand. That collided straight into Pause Mika: calling `disableSelf()` during Pause tripped `a11y_user_off`, so Resume stopped restoring accessibility automatically.

I fixed all three together: wrapping `pause()` and `resume()` in `withContext(NonCancellable)`, committing the disk flag before any teardown so in-flight shell launches observe `pausedFlag()` inside `launchLock` and roll back wireless debugging if they had just turned it on, and feeding `pausedState` into `AccessibilityRepair` while resetting `a11y_user_off` atomically inside `resumeNow()`. On resume, `awaitAccessibilityRepair()` waits up to 60 seconds (after a 1,500 ms handoff window) on a combined flow of service attachment, shell state, and repair phase, then runs the pure function `planResumeSteps()` against live OS state so the screen only lists manual steps that genuinely failed.

Keeping all of this alive against upstream was its own ongoing job. Between 16 November and 27 December 2026 I merged 1,733 incoming commits across 16 merges, including one 593-commit jump (`5eeeb8752`) across 3,031 files. Most merge breakages weren't textual conflicts at all; they were upstream interface changes breaking test fakes (`cbd10b9c4`), new locales like Vietnamese failing exhaustive checks (`52b11d9f7`), or prompt-size and drawer snapshot tests shifting (`34b977ff6`, `636cc2847`).

## Trade-offs I settled on

`MikaPause.set()` uses synchronous `commit()` on `Dispatchers.IO` and refuses to flip memory if the write fails. That adds a tiny disk wait, which I'd take every time over Android killing the process right after Pause and waking Mika up while a bank app is open.

Blocked tasks during Pause are rejected outright rather than queued for resume. Queuing sounded polite until I pictured closing my bank app, resuming Mika, and watching three stale automations suddenly take over the screen.

I also learned to delete my own earlier fork experiments (custom compaction tweaks, forced tool calling) whenever upstream shipped a decent equivalent. Every extra file in the fork diff is something you have to nurse through the next 200-commit merge.

## Current status and next steps

The fork is active at v75 (`0.1.74`, commit `2ead97de0`, synced with upstream `e128399`), with unit tests across `MikaPauseTest`, `BuiltinShellEnginePauseTest`, `McpPauseTest`, `TriggerPauseTest`, `VertexModelTest`, `VertexAuthTest`, and `VertexPricingTest` plus GitHub Actions APK builds.

Next, I want to add an Android Quick Settings tile (`TileService`) so pausing before opening a banking app is one swipe from the notification shade instead of opening Mika's settings drawer, and add a small post-merge script that diffs fork-owned files and checks all 14 locale XML files before running Gradle.

## Repo and related posts

Code and commit history live at [github.com/Razor573/Mika](https://github.com/Razor573/Mika) (companion patch at [mika2-morphe-patches](https://github.com/Razor573/mika2-morphe-patches)). I also wrote two longer posts about the guts of this work: [building Pause for banking apps](/blog/pause-mika-banking-apps) and [what merging 1,733 upstream commits taught me](/blog/merging-hundreds-of-upstream-commits-into-a-fork).
