---
title: "Building Pause so banking apps open while an Android agent is installed"
description: "How I built Pause Mika in my Mika 2 Android fork: a single persisted flag that shuts down accessibility, wireless debugging, shell watchdogs, and task queues cleanly without breaking ADB pairing."
pubDate: 2026-12-21
tags: ["Android", "Kotlin", "AI Agents", "Concurrency", "Mika"]
readingTime: "7 min read"
relatedProject: "mika"
relatedProjectTitle: "Mika 2 Fork"
repoUrl: "https://github.com/Razor573/Mika"
---

If you install an on-device Android AI agent on your daily phone, you hit a brick wall the first time you try to check your bank balance.

Mika (`wangzan101/Mika`) operates Android apps by combining an `AccessibilityService` with an on-device shell helper started over wireless debugging. Banking and payment apps treat those exact two signals as high-risk tamper indicators. Some display a blocking screen refusing to proceed while an accessibility service is enabled; others exit outright when wireless debugging is toggled on.

The naive workaround is doing it by hand: open Android Settings, disable Mika's accessibility service, open Developer Options, turn off Wireless Debugging, do your transfer, and reverse everything afterwards. On Mika, even that fails. Mika runs a watchdog inside `BuiltinShellEngine` and an automatic recovery loop inside `AccessibilityRepair` whose whole job is keeping the helper alive and re-enabling accessibility if Android kills it. Turn things off manually and the agent fights you. Unpair the shell helper and you have to redo wireless pairing codes and ports afterwards.

What I wanted was a single button in Mika 2 (`Razor573/Mika`) that puts the entire agent to sleep until I explicitly wake it up, leaves all pairing keys and data intact, and never silently replays queued automations the second I resume. It started on branch `pr/banking-mode` (PR #804) as "Banking mode", and evolved after upstream alignment into **Pause Mika** (`MikaPause`). Here is how the state machine works and which subtle concurrency bugs bit me along the way.

## One source of truth, written to disk first

My first design constraint was refusing to scatter boolean `isPaused` fields across five managers (`TaskService`, `BuiltinShellEngine`, `AccessibilityRepair`, `TriggerRuntime`, `McpRuntime`). Distributed flags drift the moment Android kills and restarts a background service.

Instead, the `core` module defines a minimal functional interface, `PauseFlag`, and the `app` module owns a single process-wide implementation, `MikaPause`:

```kotlin
// core/src/main/kotlin/com/wangzan101/mika/core/run/PauseFlag.kt
fun interface PauseFlag {
    fun paused(): Boolean

    companion object {
        val Never = PauseFlag { false }
        const val REASON = "mika_paused"
        const val REMOTE_MESSAGE =
            "Mika is paused on the phone, so it did not start or queue this request. Resume Mika on the phone, then send it again."
    }
}
```

```kotlin
// app/src/main/java/com/wangzan101/mika/settings/MikaPause.kt
class MikaPause internal constructor(
    initial: Boolean,
    private val persist: (Boolean) -> Boolean,
) : PauseFlag {
    private val _state = MutableStateFlow(initial)
    val state: StateFlow<Boolean> = _state.asStateFlow()

    override fun paused(): Boolean = _state.value

    @Synchronized
    fun set(paused: Boolean): Boolean {
        if (_state.value == paused) return true
        if (!persist(paused)) return false
        _state.value = paused
        return true
    }
}
```

Two details here matter more than they look. First, `persist` uses `SharedPreferences.Editor.commit()`, not `apply()`. `apply()` returns immediately and writes asynchronously; if the OS reclaims the process right after the user taps Pause, Mika could restart unpaused and re-trigger recovery while a banking app is in the foreground. Writing synchronously on `Dispatchers.IO` and refusing to mutate `_state` if `commit()` returns `false` guarantees crash consistency. Second, `MikaPause.load()` performs a one-time migration from the older `banking_mode` preferences file (`LEGACY_PREFS`) into `mika_pause`, clearing the legacy file afterwards so existing fork users stayed paused across the rename in commit `54ef0fc96`.

## What Pause actually turns off (and what it refuses to touch)

`MikaPauseControl.pause()` executes inside `withContext(NonCancellable)`. Users tap Pause and immediately swipe home to open their banking app; if the coroutine were tied to the Compose screen's lifecycle, leaving the screen mid-teardown would leave the flag written while accessibility and wireless debugging remained active.

Once `pause.set(true)` succeeds on `Dispatchers.IO`, teardown runs in strict order:

```kotlin
// app/src/main/java/com/wangzan101/mika/task/MikaPauseControl.kt
suspend fun pause(): PauseResult? = withContext(NonCancellable) { pauseNow() }

private suspend fun pauseNow(): PauseResult? {
    val tasksRunning = hasRunningTasks()
    if (!withContext(Dispatchers.IO) { pause.set(true) }) return null
    val before = snapshot()
    shell.pauseChanged()
    stopTasksAndPairing()
    var a11yOff = before.accessibility == AccessibilityState.Off
    var a11yNeedsManual = false
    if (!a11yOff) {
        a11yOff = disableAccessibility()
        a11yNeedsManual = !a11yOff
    }
    var wirelessOff = !before.wirelessDebugging
    var wirelessNeedsManual = false
    if (!wirelessOff) {
        wirelessOff = canWriteSecureSettings() && turnOffWireless()
        wirelessNeedsManual = !wirelessOff
    }
    return PauseResult(tasksRunning, a11yOff, a11yNeedsManual, wirelessOff, wirelessNeedsManual,
        helperPaused = shell.status.value == BuiltinShellStatus.Paused)
}
```

`BuiltinShellControl.unpair()` is never called: pairing keys and port caches stay intact. `ScreenAccessibility.instance.value?.disableSelf()` turns off accessibility from inside the app when running, and `DeveloperSettings.turnOffWirelessDebugging(cr)` toggles wireless debugging off when `WRITE_SECURE_SETTINGS` is granted. If Android blocks either step (for example, accessibility is stuck in `EnabledNotRunning` or secure-settings permission was not granted), `PauseResult` flags that exact manual step instead of reporting false success.

## Rejecting work at the door instead of queuing a surprise

An early question was what should happen to scheduled plans, incoming channel messages, workflows, or remote MCP calls from a laptop while Mika is paused. Queuing them up to run on resume sounds helpful until you imagine closing a banking app, tapping Resume, and watching three stale automations launch over your screen at once.

`TaskPauseOps.kt` enforces a stricter rule. Every entry point checks `PauseFlag` before requesting work, and `TaskService` checks `pausedBlocks()` a second time at the service boundary to close the race where the user paused between dispatch and `onStartCommand`. Any blocked request is closed immediately according to its source:

- Scheduled triggers record `TriggerRuntime.skippedPaused()` with reason `mika_paused` and advance cleanly to their next window.
- Remote MCP tasks fail immediately with `PauseFlag.REMOTE_MESSAGE` so the desktop client knows to retry after resume.
- Persistent follow-up queues (`center.followUps`) are cleared on `stopForPause()`, leaving no hidden backlog.
- Channel messages are acknowledged so the channel does not redeliver them in a loop, and Mika sends a single notice via the reliable outbox telling the sender that Mika is paused.

## The races that only appear under real Android lifecycles

Building the happy path took a day. Closing the race conditions took much longer and drove the tests in `MikaPauseTest.kt`, `BuiltinShellEnginePauseTest.kt`, `McpPauseTest.kt`, and `TriggerPauseTest.kt`.

### Race 1: pausing while the shell helper is mid-launch

Suppose the user taps Pause while `BuiltinShellEngine` is halfway through launching the helper (which can itself turn wireless debugging on automatically). If `pauseChanged()` simply set `_status.value = Paused` without cancelling the active `launchJob`, the in-flight launch could finish half a second later, overwrite the status back to `Running`, and leave wireless debugging turned on.

In `BuiltinShellEngine.kt`, launches hold `launchLock` and track their active coroutine in `launchJob`. When `pauseChanged()` sees `pausedFlag() == true`, it cancels `launchJob`, stops the helper, and projects `BuiltinShellStatus.Paused`. Even inside the launch `finally` block, the engine re-checks `pausedFlag()`:

```kotlin
// core/src/main/kotlin/com/wangzan101/mika/core/device/shell/BuiltinShellEngine.kt
if (turnedOnThisLaunch && pausedFlag()) {
    withContext(NonCancellable + io) { runCatching { autoOn?.turnOff() } }
}
if (pausedFlag()) _status.value = BuiltinShellStatus.Paused
```

If a launch had just flipped wireless debugging on when Pause arrived, it rolls that switch back inside `NonCancellable` before exiting.

### Race 2: upstream's `UserOffStore` misreading Pause as permanent opt-out

In December 2026 (commit `2ead97de0`), upstream added `UserOffStore` (`a11y_user_off`): if a user manually disables Mika in Android Accessibility Settings, `AccessibilityRepair` records that preference and stops trying to re-enable accessibility automatically.

Without composition, Pause Mika calling `disableSelf()` looked indistinguishable from a manual opt-out, causing Resume to stop auto-restoring accessibility. Composing the two meant passing `pausedState: StateFlow<Boolean>` into `AccessibilityRepair` so it ignores transitions while paused, and clearing `accessibilityUserOff` atomically alongside `pause.set(false)` inside `MikaPauseControl.resumeNow()` (rolling it back if disk persistence fails).

### Race 3: honest Resume checklists without guessing

After `resumeNow()` clears the flag, turns wireless debugging back on (if paired and permitted), notifies `shell.pauseChanged()`, and rearms triggers, accessibility restoration happens asynchronously. Showing "Open Accessibility Settings" immediately would flash false instructions while `AccessibilityRepair` is still bringing the service back up.

`awaitAccessibilityRepair()` handles this by waiting up to `REPAIR_WAIT_MS` (60 seconds), with an initial `HANDOFF_MS` (1,500 ms) grace period so the repair watcher has time to transition out of `Idle`, combining `ScreenAccessibility.instance`, `shell.status`, and `repair.phase` into a single flow. Only once repair either attaches or settles does `planResumeSteps(snapshot())` compute the exact remaining manual actions from live OS state:

```kotlin
// app/src/main/java/com/wangzan101/mika/task/MikaPauseControl.kt
fun planResumeSteps(state: PauseState): List<ResumeStep> = buildList {
    if (state.accessibility != AccessibilityState.On) add(ResumeStep.OpenAccessibilitySettings)
    if (state.helperPaired && !state.wirelessDebugging) add(ResumeStep.OpenWirelessDebuggingPage)
    if (state.helper == BuiltinShellStatus.NotPaired) add(ResumeStep.RePairHelper)
}
```

If automatic restoration succeeded, `planResumeSteps` returns an empty list and `PauseScreen` simply says "Mika is back on." If the device was on a Wi-Fi network where Android reverted the wireless debugging toggle, `snapshot()` reads the real system setting rather than assuming the write stuck, and lists only that one step.

## What this taught me

Designing Pause Mika showed me that giving an Android agent OS-level privileges is easy to demo and hard to live with unless the off switch is treated as a concurrency problem from day one. Persisting the flag synchronously, running teardown inside `NonCancellable`, preserving pairing state, and checking `PauseFlag` across every coroutine boundary made Mika 2 usable on my own phone.
