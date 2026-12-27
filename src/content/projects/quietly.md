---
title: "Quietly"
subtitle: "An offline Android app-importance assistant with timezone-safe UsageEvents tracking and local adaptive calibration"
summary: "Solo Kotlin and Jetpack Compose Android app (448 KB Kotlin) that scores installed apps over 90 days of local UsageEvents, separates 'Remove' from 'Limit', and calibrates screen-time drift on device without an INTERNET permission."
rank: 4
category: "Mobile & Android"
ownership: "own"
ownershipLabel: "Own repo"
repoUrl: "https://github.com/Razor573/Quietly"
status: "Working v2.0.0 · CI APK builds"
timeframe: "Jul – Sep 2026"
stack: ["Kotlin", "Jetpack Compose", "Hilt", "Room SQLite", "WorkManager", "Android Keystore", "JUnit", "GitHub Actions"]
highlights:
  - "Pure-Kotlin scoring, aggregation, calibration, and habit engines decoupled from Android UI and covered by 5 JUnit test suites."
  - "Fixed real Android UsageEvents accuracy bugs: UTC+4 local-timezone day boundary drift, multi-activity double counting, and dangling screen-off sessions."
  - "Stays completely local by default: no INTERNET permission for core features, Room SQLite v6 migrations, Keystore AES-256-GCM preferences, and allowBackup=false."
diagramId: "quietly"
featured: true
---

## Why I built Quietly

Most Android screen-time apps treat every minute on your phone as the same thing. Spending 40 minutes reading lecture notes or sorting out a bank transfer gets lumped in with 40 minutes of reflexively reopening a social app. Even worse, "unused app" cleaners suggest uninstalling your authenticator or banking app just because you only open it twice a month.

I wanted a completely offline Android app that looked at 90 days of usage and answered a smarter question: which apps are actually essential, which ones are genuine time sinks to limit, and which ones are safe to uninstall? And I didn't want any of my usage history leaving the phone, so no accounts, no analytics, and no `INTERNET` permission for core functionality.

## What's inside

Quietly (`Razor573/Quietly`) is my own solo Kotlin and Jetpack Compose codebase (around 448 KB of Kotlin across data, domain, Hilt DI, Compose UI, WorkManager, and tests):

1. **Raw `UsageEvents` session aggregator (`UsageEventAggregator.kt`, `UsageStatsSource.kt`).** Instead of trusting Android's coarse pre-aggregated buckets, it reconstructs daily foreground durations and launches from raw `UsageEvents` (`ACTIVITY_RESUMED`, `ACTIVITY_PAUSED`, `ACTIVITY_STOPPED`, `SCREEN_INTERACTIVE`, `SCREEN_NON_INTERACTIVE`, and `KEYGUARD_SHOWN`). It tracks open activities per package in `activeActivitiesByPkg` so switching screens inside the same app doesn't double-count launches, closes sessions on screen-off or handover to another app, and buckets days in the device's local timezone.
2. **90-day `ImportanceEngine` (`ImportanceEngine.kt`, 337 lines).** Scores every app from 0 to 100 across five signals: foreground time (30 pts, capped at 2 h/day average), active days out of 90 (25 pts), session frequency (20 pts), linear recency decay over 90 days (15 pts), and category base value (10 pts). Protected categories (`Finance`, `Banking`, `Security`, `Productivity`, `Accessibility`) and matching package prefixes get a hard floor of 70 and can never appear in removal suggestions. Recommendations split into `REMOVE` (low importance, unused) and `LIMIT` (high usage, distraction-prone), each with a plain-English reason string and per-app user overrides.
3. **On-device calibration and habit engine (`ScreenTimeAdaptiveModel.kt`, `HabitIntelligenceEngine.kt`).** Because Android OEMs still leak passive screen-on time differently, `ScreenTimeAdaptiveModel` lets users anchor actual daily totals (stored in the `calibration_samples` table added in Room migration 5 → 6) and learns regularised retention factors for active sessions, unbroken passive sessions (>25 min), and media playback without overfitting on a handful of samples. `HabitIntelligenceEngine` (599 lines) adds diurnal end-of-day screen-time forecasts, goal-breach warnings before midnight, an attention fragmentation score (0–100), and persona labels.
4. **Local storage and CI (`DatabaseModule.kt`, `SecurePreferences.kt`, `ci.yml`).** Room SQLite up to schema version 6 (`MIGRATION_1_2` through `MIGRATION_5_6`, covering indices on `(dateEpochDay, totalTimeMs)` and `(packageName, dateEpochDay)`, plus cleanup of corrupted >24 h rows), Android Keystore-backed `EncryptedSharedPreferences` (`AES256_SIV` keys, `AES256_GCM` values) for settings, `allowBackup="false"`, WorkManager daily sync and 90%-limit reminders, five JVM unit test suites, and GitHub Actions building and releasing the APK after tests pass.

## Architecture

Everything stays inside the Android sandbox, as shown in the diagram above. The best architectural decision I made early on was keeping `UsageEventAggregator`, `ImportanceEngine`, `ScreenTimeAdaptiveModel`, and `HabitIntelligenceEngine` as pure Kotlin objects with zero Android framework imports. That means all the timezone edge cases, scoring floors, and calibration math run as fast JUnit tests on the JVM in CI without booting an emulator.

## The hardest bug: matching Digital Wellbeing in UTC+4

Building the Compose screens was straightforward; making the numbers actually match Android's own Digital Wellbeing took far more debugging than I expected.

My first builds used UTC epoch days and simpler session pairing. Living in Baku (UTC+4) exposed that immediately (`cbfc786`): anything I used between midnight and 4 am landed on the wrong calendar day. Then I noticed multi-activity apps (apps opening internal viewers or settings activities) were either clipping foreground sessions short or inflating launch counts (`5a81ed8`), and Android 11+ package-visibility rules silently hid half my installed apps from the app list (`0248192`).

Switching to the raw `UsageEvents` stream, tracking an active activity set per package, closing open sessions on `SCREEN_NON_INTERACTIVE` and `KEYGUARD_SHOWN`, clamping dangling sessions at `nowMs`, and computing local-timezone midnight boundaries explicitly finally brought the daily totals in line. Adding `ScreenTimeAdaptiveModel` (`c4d5cc6`) was the next step for handling residual OEM-specific passive screen-on drift.

## Decisions and honest caveats

I chose a transparent weighted scoring model over an opaque classifier on purpose. If an app suggests uninstalling something from your phone, you should be able to read the exact reason string and trust that a hard rule keeps banking and security apps safe.

One honest correction worth noting: an earlier draft of my README loosely phrased storage as "Encrypted storage: Room DB + EncryptedSharedPreferences." Reading `DatabaseModule.kt` directly, preferences use Android Keystore `AES-256-GCM` (`EncryptedSharedPreferences`), while Room SQLite itself is standard unencrypted SQLite inside Android's private app directory (protected by Android's file-based encryption and `allowBackup="false"`), not SQLCipher. Avoiding SQLCipher kept the APK small and simple, and I'd rather state what the code actually does than overclaim.

## Status and what I'd do next

Quietly builds cleanly at v2.0.0 (`minSdk 26`, `targetSdk 35`) with 5 test suites and CI APK releases. The ML calibration layer landed in the latest commits and still needs longer multi-week device testing across different Android OEMs.

Next steps: update the README so it reflects Room v6 accurately, replace `fallbackToDestructiveMigration()` in `DatabaseModule` with proper Room migration tests (`MigrationTestHelper`) so schema updates can never silently wipe history, and run a longer evaluation of `ScreenTimeAdaptiveModel` against real multi-week traces.

## Repo

Source code, unit tests, and CI workflow are at [github.com/Razor573/Quietly](https://github.com/Razor573/Quietly).
