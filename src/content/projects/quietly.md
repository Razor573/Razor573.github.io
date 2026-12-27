---
title: "Quietly"
subtitle: "Privacy-first Android app-importance engine with on-device adaptive screen-time calibration and behavioural intelligence"
summary: "Own Kotlin and Jetpack Compose Android application (448 KB Kotlin) analysing 90 days of local UsageEvents with a 0–100 importance scoring model, timezone-safe session aggregation, regularised on-device calibration, and zero network permissions by default."
rank: 5
category: "Mobile & Android"
ownership: "own"
ownershipLabel: "Own repository"
repoUrl: "https://github.com/Razor573/Quietly"
status: "Active · v2.0.0 · CI APK builds"
timeframe: "Jul 2026 – Sep 2026"
stack: ["Kotlin", "Jetpack Compose", "Hilt", "Room SQLite", "WorkManager", "Android Keystore", "JUnit", "GitHub Actions"]
highlights:
  - "Built pure-Kotlin domain engines (ImportanceEngine, ScreenTimeAdaptiveModel, HabitIntelligenceEngine) decoupled from Android UI and backed by 5 unit test suites."
  - "Fixed real Android telemetry bugs in UsageEventAggregator: local-timezone epoch day bucketing (UTC+4 boundary bug), multi-activity session tracking, and screen-off closing."
  - "Enforced local-only privacy: no INTERNET permission for core features, Room SQLite v6 with covering indices, Keystore AES-256-GCM EncryptedSharedPreferences, and allowBackup=false."
diagramId: "quietly"
featured: true
---

## The problem

Standard Android screen-time dashboards treat every minute of phone usage as equal and push users towards blunt timers. In practice, spending 40 minutes in a banking, authenticator, or university study app is nothing like spending 40 minutes mindlessly reopening a distraction app, and an app you open once a month to check a visa or bank statement should never be flagged for uninstallation simply because its average daily minutes are low.

At the same time, raw Android `UsageStatsManager` data is surprisingly noisy. Pre-aggregated system buckets drift across timezone offsets, leave sessions open when the screen turns off, double-count multi-activity switches inside a single app, and leak passive screen-on time (such as a phone sitting awake on a desk). I wanted a completely offline Android tool that turned noisy OS telemetry into explainable, trustworthy recommendations without sending a single byte of personal behavioural data to a cloud server.

## What I built

Quietly is an original, solo-authored Kotlin and Jetpack Compose application (`Razor573/Quietly`, 448 KB of Kotlin source across data, domain, DI, UI, worker, and test packages):

1. **Timezone-safe `UsageEventAggregator` (`domain/UsageEventAggregator.kt`, `data/source/UsageStatsSource.kt`).** Reconstructs accurate daily foreground durations and launch counts directly from raw Android `UsageEvents` (`ACTIVITY_RESUMED`, `ACTIVITY_PAUSED`, `ACTIVITY_STOPPED`, `SCREEN_INTERACTIVE`, `SCREEN_NON_INTERACTIVE`, and `KEYGUARD_SHOWN`). Tracks active activities per package via `activeActivitiesByPkg` so intra-app activity transitions do not inflate launch counts or clip sessions, closes open sessions on screen-off or handover to another package, and buckets epoch days in the device's local timezone rather than UTC.
2. **90-day `ImportanceEngine` (`domain/ImportanceEngine.kt`, 337 lines).** Computes an explainable 0–100 score per installed app from five weighted signals: foreground time (up to 30 points, capped at 2 hours/day average), active days out of 90 (25 points), session frequency (20 points), linear recency decay over 90 days (15 points), and category base value (10 points). Apps in protected categories (`Finance`, `Banking`, `Security`, `Productivity`, `Accessibility`) or matching protected package prefixes receive a hard score floor of 70 and are strictly excluded from removal suggestions. Recommendations split into separate `REMOVE` (low importance, low recency) and `LIMIT` (high usage, distraction-prone) lists, each carrying a plain-English reason string and respecting per-app user overrides.
3. **On-device adaptive calibration and behavioural intelligence (`domain/ml/ScreenTimeAdaptiveModel.kt`, `domain/intelligence/HabitIntelligenceEngine.kt`).** `ScreenTimeAdaptiveModel` learns per-device retention factors for active sessions, unbroken passive sessions (>25 minutes), and media playback from user-supplied ground-truth calibration samples (`calibration_samples` table added in Room migration 5 → 6), regularised with virtual prior anchors so a handful of samples cannot overfit wildly. `HabitIntelligenceEngine` (599 lines) adds diurnal time-series trajectory forecasting for end-of-day screen time, predictive goal-breach warnings before midnight, an attention fragmentation index (0–100), and behavioural persona classification.
4. **Local persistence, security, and CI (`di/DatabaseModule.kt`, `data/prefs/SecurePreferences.kt`, `.github/workflows/ci.yml`).** Uses Room SQLite up to schema version 6 with explicit migrations (`MIGRATION_1_2` through `MIGRATION_5_6`, covering indices on `(dateEpochDay, totalTimeMs)` and `(packageName, dateEpochDay)`, plus cleanup of corrupted >24-hour rows), Android Keystore-backed `EncryptedSharedPreferences` (`AES256_SIV` keys and `AES256_GCM` values) for settings, `allowBackup="false"`, WorkManager background sync and 90%-limit reminders, five JUnit test suites, and a GitHub Actions pipeline that runs unit tests before assembling and releasing the APK.

## Architecture

The diagram above highlights Quietly's strict boundary: every piece of data acquisition, aggregation, persistence, scoring, and UI lives inside the Android application sandbox with no network calls required.

Keeping `ImportanceEngine`, `UsageEventAggregator`, `ScreenTimeAdaptiveModel`, and `HabitIntelligenceEngine` as pure Kotlin objects free of Android framework dependencies means all scoring math, session boundary rules, and calibration updates run as fast JVM unit tests in CI (`UsageEventAggregatorTest`, `UsageStatsAccuracyTest`, `ScreenTimeAdaptiveModelTest`, `HabitIntelligenceEngineTest`, and `AppsViewModelTest`) without needing an emulator.

## Hardest technical challenge

Getting screen-time totals to match Android's own Digital Wellbeing numbers across timezones and multi-activity apps was far harder than building the Compose UI. Early builds relied on coarse system stats and UTC epoch days, which broke visibly in Azerbaijan (UTC+4): late-evening usage spilled into the next day's bucket (`cbfc786`), and apps that spawned sub-activities (settings screens, media viewers, or in-app browsers) either closed foreground tracking prematurely or double-counted sessions (`5a81ed8`). On Android 11+, package-visibility restrictions also hid installed apps from the app catalogue (`0248192`).

Fixing accuracy meant dropping down to the raw `UsageEvents` stream, maintaining an active activity set per package (`activeActivitiesByPkg`), closing all open foreground sessions cleanly on `SCREEN_NON_INTERACTIVE` and `KEYGUARD_SHOWN` events, clamping dangling sessions at `nowMs`, and computing local-timezone midnight boundaries explicitly. When residual drift still remained from idle screen-on leakage on specific devices, I added `ScreenTimeAdaptiveModel` (`c4d5cc6`) so a user can anchor real daily totals and let the regularised retention model calibrate passive vs active sessions locally.

## Key decisions and trade-offs

- **Deterministic explainable scoring over black-box classification.** Every recommendation in `ImportanceEngine` outputs an exact numeric breakdown and a readable explanation string. When telling someone to remove an app from their phone, inspectability and hard safety floors (Finance/Security >= 70) beat opaque neural scores.
- **Room SQLite + EncryptedSharedPreferences instead of SQLCipher.** Preferences and PIN/retention settings are encrypted via Android Keystore (`AES-256-GCM`), while aggregated daily usage counts live in standard Room SQLite inside Android's private app directory with `allowBackup="false"`. Note that earlier README copy implied database-level encryption; the actual code uses standard Room v6 plus encrypted preferences, avoiding SQLCipher's native APK size overhead while relying on Android's file-based encryption.
- **No `INTERNET` permission by default.** Removing core network access eliminates an entire class of privacy concerns, at the cost of making rich Play Store app-category enrichment strictly opt-in.

## Current status

Working Android app at version `2.0.0` (minSdk 26, compileSdk/targetSdk 35) with five unit test suites and automated GitHub Actions test + APK builds. The ML calibration infrastructure (`ScreenTimeAdaptiveModel` and `calibration_samples` Room migration v6) was landed in the latest commits (`c4d5cc6`) and is ready for longer multi-week real-device validation.

## What I would do next

1. Update the README to match the Room v6 schema and state clearly that preferences (not SQLite pages) use `EncryptedSharedPreferences`.
2. Add longitudinal evaluation tests on anonymised multi-week `UsageEvents` traces to measure calibration error reduction across different phone OEMs (Samsung, Pixel, Xiaomi).
3. Replace `fallbackToDestructiveMigration()` in `DatabaseModule` with schema-export migration tests (`MigrationTestHelper`) so future schema changes can never silently wipe user history.

## Repository

Full Kotlin codebase, unit tests, and GitHub Actions workflow are public at [github.com/Razor573/Quietly](https://github.com/Razor573/Quietly).
