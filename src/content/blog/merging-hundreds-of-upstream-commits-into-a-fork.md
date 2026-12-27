---
title: "What merging hundreds of upstream commits into a fork taught me"
description: "Lessons from merging 1,733 upstream commits across 16 merges into Razor573/Mika while keeping Vertex AI, Pause Mika, and CI tests green."
pubDate: 2026-12-27
tags: ["Git", "Open Source", "Kotlin", "Fork Maintenance", "Mika"]
readingTime: "7 min read"
relatedProject: "mika"
relatedProjectTitle: "Mika 2 Fork"
repoUrl: "https://github.com/Razor573/Mika"
---

Forking an open-source repository to add two features is easy. Keeping that fork alive when upstream ships dozens of commits a day is a different discipline entirely.

Between 16 November and 27 December 2026, I maintained `Razor573/Mika` (my Mika 2 fork of `wangzan101/Mika`), carrying two core fork features: a Google Cloud Vertex AI model provider and Pause Mika. Over those six weeks, I ran 16 upstream merges totalling **1,733 incoming commits** from `upstream/main`:

| Merge commit | Date | Incoming commits | Files changed |
| --- | --- | ---: | ---: |
| `f8f72cd81` | 16 Nov 2026 | 72 | 685 |
| `1cde7cc0b` | 19 Nov 2026 | 54 | 517 |
| `92485fcc1` | 21 Nov 2026 | 75 | 503 |
| `11e76a2f0` | 22 Nov 2026 | 90 | 566 |
| `86d0870a2` | 23 Nov 2026 | 95 | 1,773 |
| `51fda57d8` | 27 Nov 2026 | 108 | 879 |
| `3e84862d2` | 1 Dec 2026 | 152 | 1,482 |
| `5eeeb8752` | 13 Dec 2026 | 593 | 3,031 |
| `989944a3e` | 20 Dec 2026 | 222 | 2,395 |
| `2ead97de0` | 27 Dec 2026 | 128 | 1,376 |

*(Alongside six smaller intermediate merges of 3 to 57 commits each.)*

When a single merge (`5eeeb8752`) pulls in 593 commits and modifies 3,031 files (+140,841 / -45,553 lines), any sloppy habit in how you structured your fork comes back immediately with interest. Here is what those merges taught me.

## 1. Every line of diff you own is a recurring tax

Early in the fork's life, it was tempting to patch every minor annoyance directly on `main`: custom 15-step history compaction, a 100k input token cap, forced tool calling for Light models, custom loop breakers, and UI tweaks. Each patch looked tidy in isolation.

Two weeks later, upstream refactored `ProviderStore`, rewrote agent compaction triggers, changed `ChatAdapter`, and moved request headers to an encrypted `ProviderRequestHeaders` store. Every overlap between my experiments and upstream's new direction turned into a semantic conflict rather than a clean textual merge.

The lesson was ruthless pruning. Whenever upstream shipped a good-enough equivalent of one of my tweaks, I deleted my fork patch and adopted upstream wholesale. By `989944a3e` and `2ead97de0`, the fork policy was explicit: keep only true fork exceptions that upstream does not provide (`Vertex AI`, `Pause Mika`, and `com.wangzan101.mika2` packaging guards), and treat everything else as upstream's territory. Cutting the diff surface in half cut merge pain by more than half.

## 2. Duplicated helper logic rots silently across merges

One of the sharpest bugs I hit came from copy-pasting code instead of sharing it. When upstream's `GeminiModel.kt` evolved its JSON Schema sanitisation for tool declarations (stripping fields Vertex and Gemini reject, such as `exclusiveMinimum` and certain unsupported JSON Schema keywords), `VertexModel.kt` kept passing unsanitised schemas and began returning HTTP 400 on newer tools.

Commit `4b3ed0b4f` (`fix(vertex): share full Gemini tool schema sanitization in GeminiCodec`) solved that structurally instead of patching Vertex alone: I moved 125 lines of schema sanitisation out of `GeminiModel.kt` into `GeminiCodec.kt`, leaving `GeminiModel` and `VertexModel` calling the exact same payload builder (`GeminiCodec.buildPayload(...)`), with 86 lines of regression tests in `VertexModelTest.kt`. On the very next 128-commit merge (`2ead97de0`), upstream's own additions to Gemini sanitisation flowed to Vertex automatically.

Whenever a fork feature sits parallel to an upstream sibling (like `VertexModel` next to `GeminiModel`), extracting a thin shared codec pays off on every single future merge.

## 3. Git merges cleanly when code is still broken

Textual conflict markers are the easy part of a 222-commit merge. The hard bugs are *semantic* conflicts where `git merge` reports zero conflicts and the project fails to compile or breaks silently at runtime.

Across those 16 merges, four semantic failure modes repeated again and again:

1. **Interface drift in test doubles.** After restoring Pause Mika in `43cf81daf`, CI failed because upstream had added methods to `BuiltinShellControl` while my fake implementation inside `MikaPauseTest.kt` still matched the previous signature (`cbd10b9c4`).
2. **Snapshot and guardrail tests.** Upstream maintains strict CI invariants, including prompt-size snapshots, `DownloadUrlsTest` (verifying APK download URLs match the repo), `DrawerNavTest` (asserting the exact navigation items in the drawer), and `ProviderKeySites` checks. Restoring Pause Mika broke `DrawerNavTest` and prompt sizes (`34b977ff6`, `636cc2847`); adding Vertex broke `ProviderKeySites` until I registered `aiplatform.googleapis.com` (`479c303a1`); and updating release URLs required updating `DownloadUrlsTest.apkRulesUnchanged` to expect `Razor573/Mika` (`292c0c30d`).
3. **Exhaustive locale checks.** When upstream added Vietnamese (`values-vi`) and expanded multilingual `when` expressions (`52b11d9f7`), any fork-owned feature with string resources (`strings_pause.xml`) had to match all 14 locale directories or fail resource validation.
4. **New upstream state machines colliding with fork behaviour.** In `2ead97de0`, upstream introduced `UserOffStore` (`a11y_user_off`) to remember when a user manually turned off accessibility. Git merged `AccessibilityRepair.kt` with minimal fuss, yet without wiring `PauseFlag` into that new store, pausing Mika would have tripped `a11y_user_off` and broken auto-resume.

None of those four breakages show up in `git diff --check`. Only reading the incoming upstream diff around your touchpoints and running the full test suite catches them.

## 4. Put fork invariants behind explicit tests and package boundaries

A fork that looks identical to upstream on a phone is a hazard: Android refuses to install an APK with a different signing key over the same `applicationId`, and upstream's built-in auto-updater would happily prompt users to download an official APK that removes Vertex AI and Pause Mika.

Keeping four mechanical guardrails permanently locked in the fork saved me from shipping broken builds:

```kotlin
// app/build.gradle.kts
defaultConfig {
    applicationId = "com.wangzan101.mika2"
    versionCode = 75
    versionName = "0.1.74"
}
```

- Distinct `applicationId` (`com.wangzan101.mika2`) so Mika 2 installs cleanly alongside upstream Mika without signature conflicts.
- Disabled upstream auto-update checks, paired with `DownloadUrlsTest` verifying fork APK URLs.
- Explicit merge commit messages listing the exact upstream SHA range merged (`db66393..e128399`), which fork exceptions were verified, and what upstream refactors they were adapted to.
- Dedicated unit tests for every fork exception (`MikaPauseTest`, `BuiltinShellEnginePauseTest`, `McpPauseTest`, `TriggerPauseTest`, `VertexModelTest`, `VertexAuthTest`, `VertexPricingTest`) so a silent upstream regression turns red immediately.

## 5. Never rewrite a shared fork's `main` with giant rebases

Early on, people often suggest rebasing a fork onto `upstream/main` to keep a linear history. Once you have 100+ commits, multiple release tags (`v50` through `v75`), and 500-commit upstream jumps, rebasing is a trap: you re-resolve the same historical conflict ten times across intermediate commits that no longer matter, and you break every local clone and tag reference.

Using real merge commits (`git merge upstream/main`) preserved exact release snapshots at `v58`, `v59`, `v65`, `v66`, `v70`, and `v75`. When `Pause Mika` accidentally dropped during an aggressive upstream clean-up around `989944a3e`, the complete pre-merge implementation was sitting right there in git history, letting me restore it cleanly as a single atomic fork exception in `43cf81daf` and fix the four resulting CI issues in minutes.

## The takeaway

Maintaining a live fork taught me more about software architecture than starting greenfield repos ever did. Greenfield code lets you pretend interfaces never change. Merging 1,733 upstream commits in six weeks forces you to design narrow seams, isolate state behind tiny interfaces like `PauseFlag`, share codecs instead of copying them, and let automated tests, rather than memory, guard every boundary you intend to keep.
