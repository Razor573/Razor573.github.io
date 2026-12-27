---
title: "Mika 2 Fork"
subtitle: "Vertex AI provider, Pause Mika for banking apps, and long-term upstream fork maintenance on an Android AI agent"
summary: "Public fork of wangzan101/Mika (applicationId com.wangzan101.mika2) adding Google Cloud Vertex AI support and a persistent Pause Mika mechanism while merging 1,733 upstream commits across 16 merges."
rank: 1
category: "AI Systems"
ownership: "fork"
ownershipLabel: "Fork — Vertex AI & Pause Mika"
upstreamRepo: "wangzan101/Mika"
repoUrl: "https://github.com/Razor573/Mika"
companionRepoUrl: "https://github.com/Razor573/mika2-morphe-patches"
companionRepoLabel: "Companion: mika2-morphe-patches (2 stars)"
status: "Active · v75 (0.1.74)"
timeframe: "Nov 2026 – Dec 2026"
stack: ["Kotlin", "Android", "Jetpack Compose", "OkHttp", "Coroutines", "Vertex AI", "JUnit", "GitHub Actions"]
highlights:
  - "Built the Vertex AI provider end to end (VertexModel, RS256 service-account JWT exchange in VertexAuth, USD pricing tables, and shared GeminiCodec JSON schema sanitisation)."
  - "Created Pause Mika (originating as PR #804 Banking Mode): a single persisted PauseFlag gating tasks, triggers, MCP, BuiltinShellEngine, and AccessibilityRepair so banking apps open without unpairing."
  - "Merged 1,733 incoming upstream commits across 16 merges (up to 593 commits and 3,031 files in one merge) while keeping fork features isolated and CI passing."
diagramId: "mika"
featured: true
---

## The problem

Mika (`wangzan101/Mika`) is an open-source on-device AI agent for Android that operates apps, browses the web, and runs background tasks through an AccessibilityService and an on-device shell helper paired via wireless debugging. Using it daily exposed two practical blockers that upstream did not cover.

First, I needed Google Cloud Vertex AI as a first-class model provider. Upstream supported standard Gemini developer API keys and several other providers, but Vertex AI uses project-scoped regional endpoints (`aiplatform.googleapis.com` and regional hosts), OAuth 2.0 bearer tokens signed from a Google Cloud service-account private key, and stricter JSON Schema validation on tool declarations than the consumer Gemini endpoint.

Second, Android banking apps actively refuse to open when an AccessibilityService or wireless debugging is active. Turning those off manually every time I needed a bank transfer meant hunting through Android settings, fighting Mika's own watchdog and automatic accessibility recovery (which tried to turn the service right back on), and risking breaking the wireless debugging pairing. I wanted a single switch that stopped Mika cleanly until I resumed it, without uninstalling anything or forcing a fresh ADB pairing afterwards.

## What I built

Because this repository is a fork of `wangzan101/Mika`, the boundary between upstream and my work matters. Upstream owns the Android agent runtime, virtual-screen execution, shell pairing, channel gateways, MCP runtime, mini-apps, and core UI. My fork (`Razor573/Mika`, shipped under `applicationId = "com.wangzan101.mika2"` so it installs side by side with upstream) contributes two maintained features, the packaging guards around them, and continuous upstream synchronisation:

1. **Vertex AI provider (`core/.../model/VertexModel.kt`, `VertexAuth.kt`, `VertexPricing.kt`, and shared `GeminiCodec.kt`).** I implemented `VertexModel` against upstream's `ChatAdapter` interface for both unary (`:generateContent`) and SSE streaming (`:streamGenerateContent?alt=sse`) calls, handling automatic 401 bearer-token refresh and optional Google Search grounding when no tools are attached. `VertexAuth.kt` parses and validates service-account JSON keys, fingerprints credentials with SHA-256 without logging private keys, signs RS256 JWTs on device using `java.security.Signature`, and caches bearer tokens behind a coroutine `Mutex`. `VertexPricing.kt` tracks official Vertex endpoints and USD per-million-token tariffs (including the 2026/2027 rate bucket transition for `gemini-3.8-flash`). In commit `4b3ed0b4f`, I moved 125 lines of Gemini tool-schema sanitisation out of `GeminiModel.kt` into `GeminiCodec.kt` so Vertex AI and Gemini Developer API share the exact same schema cleanup, including stripping unsupported fields such as `exclusiveMinimum`.
2. **Pause Mika (`MikaPause.kt`, `MikaPauseControl.kt`, `TaskPauseOps.kt`, `PauseScreen.kt`, `core/.../run/PauseFlag.kt`, and 14 `strings_pause.xml` locale files).** Originally drafted on `pr/banking-mode` (PR #804) and later refactored into `MikaPause` with automatic one-time migration from `banking_mode` preferences, Pause Mika writes a single synchronous boolean flag to disk (`SharedPreferences.commit()` on `Dispatchers.IO`) before stopping running and queued tasks, clearing persistent follow-ups, disabling `MikaAccessibilityService` via `disableSelf()`, toggling wireless debugging off when `WRITE_SECURE_SETTINGS` is granted, and putting `BuiltinShellEngine` into `BuiltinShellStatus.Paused` without calling `unpair()`. Every entry point (UI tasks, scheduled triggers, channels, workflows, and remote MCP requests) reads `PauseFlag` and turns work away with explicit reason codes (`mika_paused`) rather than silently queuing tasks to fire on resume.
3. **Side-by-side fork guards and Morphe companion.** The fork keeps `com.wangzan101.mika2`, disables upstream auto-update checks so official releases cannot overwrite the fork, and updates `DownloadUrlsTest` to enforce `Razor573/Mika` APK URLs. I also published a small companion repository, [mika2-morphe-patches](https://github.com/Razor573/mika2-morphe-patches) (2 stars), containing a single no-op Kotlin patch so Morphe Manager can install Mika 2 with Morphe as installer of record.

## Architecture

The diagram above illustrates how the fork additions attach to upstream modules without scattering state across the codebase. `MikaPause` acts as the sole source of truth and exposes both a synchronous `PauseFlag` interface for the pure-Kotlin `core` module and a `StateFlow<Boolean>` for Compose UI and recovery watchers. Neither `BuiltinShellEngine` nor `AccessibilityRepair` stores its own paused copy; each re-reads the flag at every async handoff and projects `BuiltinShellStatus.Paused`.

On the model side, `VertexModel` plugs directly into upstream's `ChatAdapter` contract and delegates payload encoding, SSE parsing, and tool-schema sanitisation to `GeminiCodec`, keeping provider-specific logic confined to authentication, endpoint formatting, headers (`Authorization` and `x-goog-user-project`), and tariff lookup.

## Hardest technical challenge

Two problems stood out. The first was closing concurrency races inside Pause Mika. Stopping an Android agent is not an atomic operation: the user might tap Pause while `BuiltinShellEngine` is mid-launch, or leave `PauseScreen` before the coroutine finishes, or resume while `AccessibilityRepair` is still spinning up. On top of that, upstream introduced a `UserOffStore` (`a11y_user_off`) so Mika would respect users who manually disabled accessibility in system settings. Without careful coordination, Pause Mika turning off accessibility looked identical to the user disabling it permanently, preventing automatic recovery after resume.

The fix combined three constraints: running `pause()` and `resume()` inside `withContext(NonCancellable)` so leaving the screen never leaves half-applied state; persisting the disk flag before any downstream teardown so in-flight shell launches observe `pausedFlag()` inside `launchLock` and roll back wireless debugging if they had just enabled it; and composing `PauseFlag` directly into `AccessibilityRepair` and `MikaPauseControl.resumeNow()` so pausing never poisons `a11y_user_off`. When resuming, `awaitAccessibilityRepair()` waits up to 60 seconds (with a 1,500 ms handoff window) on a combined `StateFlow` of service attachment, shell status, and repair phase before calling the pure function `planResumeSteps()` to show the user only the manual steps still actually needed.

The second hard problem was sustaining these two features across an exceptionally fast upstream repository. Between 16 November and 27 December 2026, I merged 1,733 incoming upstream commits across 16 merges, including a single 593-commit merge (`5eeeb8752`) that touched 3,031 files. Keeping the fork green required adapting to upstream refactors such as `ProviderStore` splits, `ChatAdapter` migrations, encrypted `ProviderRequestHeaders`, prompt-size snapshot tests, and newly added locales (such as Vietnamese in `52b11d9f7`) that broke exhaustive resource checks.

## Key decisions and trade-offs

- **Persisted flag first, fail closed.** `MikaPause.set()` writes synchronously via `commit()` and leaves the in-memory `StateFlow` unchanged if disk persistence fails. This trades a small IO wait on `Dispatchers.IO` for crash safety: if Android kills the process seconds after tapping Pause, the app wakes up paused.
- **No silent replay after resume.** Scheduled triggers, workflows, and remote MCP calls blocked during pause are skipped or failed immediately with `PauseFlag.REASON` rather than queued for later. Replaying hours of stale automation the moment a user closes their banking app would be surprising and unsafe.
- **Narrow fork surface.** Earlier branches experimented with additional patches (such as custom history compaction and forced tool calling). As upstream converged on similar mechanics, I dropped overlapping experiments and kept only genuine fork exceptions (Vertex AI, Pause Mika, and `mika2` packaging) so every future upstream merge stays tractable.

## Current status

Active and up to date at version `0.1.74` (`versionCode = 75`, commit `2ead97de0` on 27 December 2026), aligned with upstream `wangzan101/Mika` commit `e128399`. Unit tests covering `MikaPauseTest`, `BuiltinShellEnginePauseTest`, `McpPauseTest`, `TriggerPauseTest`, `VertexModelTest`, `VertexAuthTest`, and `VertexPricingTest` live in the repository alongside GitHub Actions APK builds.

## What I would do next

1. Upstream the shared `GeminiCodec` schema sanitisation and `PauseFlag` hooks if upstream maintainers want them, shrinking the fork diff further.
2. Add an optional per-app quick-tile toggle (`TileService`) so pausing before opening a banking app takes a single pull-down from Android Quick Settings rather than opening Mika's settings drawer.
3. Automate a post-merge checklist script that diffs fork-owned files against the latest upstream tag and flags missing locale keys before running the full Gradle suite.

## Repository

Source code, commit history, and tests are public at [github.com/Razor573/Mika](https://github.com/Razor573/Mika), with the Morphe Manager no-op installer patch at [github.com/Razor573/mika2-morphe-patches](https://github.com/Razor573/mika2-morphe-patches). For deeper technical walkthroughs, see my blog posts on [building Pause Mika](/blog/pause-mika-banking-apps) and [merging 1,733 upstream commits](/blog/merging-hundreds-of-upstream-commits-into-a-fork).
