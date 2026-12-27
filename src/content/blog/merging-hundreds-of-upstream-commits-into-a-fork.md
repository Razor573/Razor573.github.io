---
title: "What merging hundreds of upstream commits into a fork taught me"
description: "What actually breaks when you pull 1,733 upstream commits across 16 merges into a live Android fork (Razor573/Mika), and the habits that kept CI green."
pubDate: 2026-12-27
tags: ["Git", "Open Source", "Kotlin", "Fork Maintenance", "Mika"]
readingTime: "6 min read"
relatedProject: "mika"
relatedProjectTitle: "Mika 2 (fork)"
repoUrl: "https://github.com/Razor573/Mika"
---

Forking a repo and hacking in two features over a weekend is easy. Keeping that fork alive when upstream lands dozens of commits a day is a completely different game.

Between 16 November and 27 December 2026, I maintained `Razor573/Mika` (my Mika 2 fork of `wangzan101/Mika`), carrying two features I actually needed on my phone: a Google Cloud Vertex AI provider and Pause Mika. Over those six weeks I ran 16 upstream merges totalling **1,733 incoming commits** from `upstream/main`:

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

*(Plus six smaller merges ranging from 3 to 57 commits.)*

When one merge (`5eeeb8752`) pulls in 593 commits across 3,031 files (+140,841 / -45,553 lines), every shortcut you took in week one comes back to collect rent. These are the five habits I only learned the hard way.

## 1. Every extra line in your fork diff is a tax you pay forever

In the first two weeks, whenever something in Mika annoyed me, I patched it straight onto `main`: custom 15-step history compaction, a 100k input token cap, forced tool calling for Light models, loop-breaker tweaks, and small UI changes. Every single patch made sense on the day I wrote it.

Two weeks later, upstream split `ProviderStore`, rewrote compaction triggers, refactored `ChatAdapter`, and moved request headers to an encrypted `ProviderRequestHeaders` store. Every place where my side experiments overlapped with upstream's direction turned into a nasty semantic merge.

The fix was being ruthless about deleting my own code. The moment upstream shipped a decent equivalent of one of my tweaks, I threw my fork patch away and took upstream wholesale. By commits `989944a3e` and `2ead97de0`, the fork had a tight rule: keep only real fork exceptions that upstream doesn't provide (`Vertex AI`, `Pause Mika`, and `com.wangzan101.mika2` packaging guards), and yield everything else to upstream. Cutting the fork diff in half easily cut merge headaches by more than half.

## 2. Copy-pasted helpers rot quietly across merges

One of the most annoying bugs came from duplicating logic instead of sharing it. Upstream's `GeminiModel.kt` kept adding JSON Schema sanitisation for tool declarations (stripping fields Gemini and Vertex reject, like `exclusiveMinimum` and unsupported JSON Schema keywords). Because `VertexModel.kt` was sitting next to it building payloads separately, Vertex started throwing HTTP 400 errors on newer tools while Gemini worked fine.

In commit `4b3ed0b4f` (`fix(vertex): share full Gemini tool schema sanitization in GeminiCodec`), I pulled 125 lines of schema sanitisation out of `GeminiModel.kt` into `GeminiCodec.kt` and added 86 lines of tests in `VertexModelTest.kt`, so both `GeminiModel` and `VertexModel` call the same `GeminiCodec.buildPayload(...)`. On the very next 128-commit merge (`2ead97de0`), upstream's latest sanitisation additions flowed into Vertex with zero extra work.

If a fork feature sits beside an upstream sibling, extracting a tiny shared codec pays back every single time you pull upstream.

## 3. A clean `git merge` does not mean working code

Textual conflict markers are honestly the easiest part of a 222-commit merge. What actually eats your evening are *semantic* conflicts where Git reports zero conflicts and the build still fails or misbehaves at runtime.

Four semantic failures showed up over and over across those 16 merges:

1. **Test doubles drifting behind interface changes.** Right after restoring Pause Mika in `43cf81daf`, CI failed because upstream had added members to `BuiltinShellControl` while my fake inside `MikaPauseTest.kt` still implemented the old interface (`cbd10b9c4`).
2. **Guardrail and snapshot tests.** Upstream has strict CI checks: prompt-size snapshots, `DownloadUrlsTest`, `DrawerNavTest`, and `ProviderKeySites`. Restoring Pause broke `DrawerNavTest` and prompt-size snapshots (`34b977ff6`, `636cc2847`); adding Vertex tripped `ProviderKeySites` until I registered `aiplatform.googleapis.com` (`479c303a1`); and keeping fork releases pointed at my repo required updating `DownloadUrlsTest.apkRulesUnchanged` (`292c0c30d`).
3. **New locales breaking exhaustive resource checks.** When upstream added Vietnamese (`values-vi`, commit `52b11d9f7`) and expanded language `when` blocks, fork-owned resources like `strings_pause.xml` had to cover all 14 locale folders or CI failed.
4. **New upstream state colliding with fork features.** In `2ead97de0`, upstream added `UserOffStore` (`a11y_user_off`) to remember when a user manually turned off accessibility. Git merged `AccessibilityRepair.kt` almost untouched, yet without wiring `PauseFlag` into that new store, pausing Mika would have falsely tripped `a11y_user_off` and broken auto-resume.

None of those four show up in `git diff --check`. You only catch them by reading the incoming diff around your own seams and running the full test suite.

## 4. Lock fork identity behind tests, not memory

A fork that shares upstream's `applicationId` is a trap on Android: different signing keys prevent side-by-side installs, and upstream's auto-updater will happily offer an official APK that wipes out your fork features.

Keeping four boring guardrails permanently in the repo saved me from shipping broken APKs:

```kotlin
// app/build.gradle.kts
defaultConfig {
    applicationId = "com.wangzan101.mika2"
    versionCode = 75
    versionName = "0.1.74"
}
```

- Separate `applicationId` (`com.wangzan101.mika2`) so Mika 2 installs side by side with upstream Mika.
- Disabled upstream auto-update checks, backed by `DownloadUrlsTest` asserting `Razor573/Mika` URLs.
- Merge commit messages listing the exact upstream SHA range merged (`db66393..e128399`), which fork exceptions were checked, and which upstream refactors they adapted to.
- Unit tests dedicated to every fork exception (`MikaPauseTest`, `BuiltinShellEnginePauseTest`, `McpPauseTest`, `TriggerPauseTest`, `VertexModelTest`, `VertexAuthTest`, `VertexPricingTest`) so upstream regressions turn red right away.

## 5. Don't rebase a long-lived public fork across hundreds of commits

People love suggesting `git rebase upstream/main` to keep a tidy linear history. Once you've got 100+ commits, release tags (`v50` to `v75`), and 500-commit upstream jumps, rebasing is self-inflicted pain: you re-solve the exact same old conflict across intermediate commits nobody cares about anymore, and you break every clone and tag.

Real merge commits (`git merge upstream/main`) preserved exact snapshots at `v58`, `v59`, `v65`, `v66`, `v70`, and `v75`. When Pause Mika got dropped during an aggressive upstream clean-up around `989944a3e`, the complete working version was sitting right there in history, letting me restore it cleanly in `43cf81daf` and fix the four follow-up CI errors in a few minutes.

Maintaining a live fork taught me more about architecture than starting fresh repos ever did. Greenfield projects let you pretend interfaces stay still; pulling 1,733 upstream commits in six weeks forces you to keep your seams small, share codecs instead of copying them, and trust unit tests over memory.
