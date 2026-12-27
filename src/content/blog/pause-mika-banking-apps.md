---
title: "Building Pause so banking apps open while an Android agent is installed"
description: "How Pause Mika works in my Mika 2 fork: one persisted flag that turns off accessibility, wireless debugging, shell watchdogs, and task queues cleanly without wiping ADB pairing."
pubDate: 2026-12-21
tags: ["Android", "Kotlin", "AI Agents", "Concurrency", "Mika"]
readingTime: "6 min read"
relatedProject: "mika"
relatedProjectTitle: "Mika 2 (fork)"
repoUrl: "https://github.com/Razor573/Mika"
---

If you keep an Android AI agent installed on your actual phone instead of a test device, you find out very quickly how picky banking apps are.

Mika (`wangzan101/Mika`) operates Android apps using an `AccessibilityService` plus an on-device shell helper started over wireless debugging. Banking and payment apps treat those exact two things as tamper signals. Some pop up a full-screen warning refusing to continue while an accessibility service is active; others simply refuse to open when wireless debugging is on.

Doing it by hand every time you want to check your balance gets old in about two days: open Android Settings, disable Mika's accessibility service, dig into Developer Options, flip wireless debugging off, do your transfer, and undo everything afterwards. With Mika it's even worse, because the app actively fights you while you try. `BuiltinShellEngine` has a watchdog and `AccessibilityRepair` has an automatic recovery loop whose entire purpose is bringing the helper and accessibility service right back up when Android drops them. If you unpair the shell helper to stop the watchdog, you have to re-pair wireless debugging with a port and pairing code every single time.

I wanted one button inside Mika 2 (`Razor573/Mika`) that put the whole agent to sleep until I explicitly woke it back up, left pairing keys intact, and didn't dump a backlog of delayed automations on my screen the second I tapped Resume. It started on branch `pr/banking-mode` (PR #804) as "Banking mode", and eventually became **Pause Mika** (`MikaPause`).

## One flag, written to disk before anything else moves

Early on I refused to put separate `isPaused` booleans in `TaskService`, `BuiltinShellEngine`, `AccessibilityRepair`, `TriggerRuntime`, and `McpRuntime`. Separate flags always drift the moment Android kills and restarts a background process.

Instead, the pure-Kotlin `core` module defines a tiny `PauseFlag` interface, and the `app` module owns the single process-wide implementation, `MikaPause`:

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

Two details here saved me from subtle crashes later. First, `persist` calls `SharedPreferences.Editor.commit()` synchronously on `Dispatchers.IO`, not `apply()`. `apply()` writes asynchronously; if Android reclaims Mika two seconds after you tap Pause and switch to a banking app, an un-flushed write means Mika wakes up unpaused and starts recovering accessibility right underneath your bank screen. If `commit()` returns `false`, `_state` doesn't even flip. Second, `MikaPause.load()` migrates the older `banking_mode` prefs file (`LEGACY_PREFS`) into `mika_pause` once and deletes the old file, so upgrading across commit `54ef0fc96` didn't silently unpause anyone.

## What Pause shuts down (and what it leaves alone)

When you tap Pause, your next reflex is swiping home straight into your banking app. If the teardown coroutine lived inside the Compose screen scope, leaving `PauseScreen` would cancel it halfway through, leaving the flag written while accessibility and wireless debugging stayed on. Wrapping `pause()` in `withContext(NonCancellable)` guarantees that once it starts, it finishes:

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

The one call I deliberately left out is `BuiltinShellControl.unpair()`: it's never called. Pairing keys and port caches stay untouched. `ScreenAccessibility.instance.value?.disableSelf()` turns off Mika's accessibility service when running, and `DeveloperSettings.turnOffWirelessDebugging(cr)` flips wireless debugging off when `WRITE_SECURE_SETTINGS` is granted. If Android blocks either step (say, accessibility is stuck in `EnabledNotRunning` or secure-settings permission wasn't granted), `PauseResult` flags that exact manual step instead of pretending everything succeeded.

## Rejecting work instead of queueing surprises

I briefly considered queueing scheduled plans, incoming channel messages, or remote MCP calls while paused so they'd run after Resume. Thinking through that for five seconds killed the idea: nobody wants to finish paying rent, tap Resume, and immediately watch four stale automations start tapping across their screen.

`TaskPauseOps.kt` rejects work cleanly at both the caller entry point and a second `pausedBlocks()` check at `TaskService`:

- Scheduled triggers record `TriggerRuntime.skippedPaused()` with reason `mika_paused` and move cleanly to their next window.
- Remote MCP tasks from a laptop fail straight away with `PauseFlag.REMOTE_MESSAGE` so the client knows to resend after resume.
- Persistent follow-ups (`center.followUps`) are cleared on `stopForPause()`, leaving zero hidden backlog.
- Channel messages are acknowledged so they don't loop, and Mika sends one notice via the outbox explaining it's paused.

## Three races that only showed up in real use

Getting the normal flow working took a day. Chasing the lifecycle races took much longer and drove the unit tests in `MikaPauseTest.kt`, `BuiltinShellEnginePauseTest.kt`, `McpPauseTest.kt`, and `TriggerPauseTest.kt`.

### 1. Pausing while the shell helper is halfway through launching

If you tap Pause while `BuiltinShellEngine` is mid-launch (which itself can toggle wireless debugging on), simply setting `_status.value = Paused` isn't enough: the in-flight launch finishes half a second later, sets status back to `Running`, and leaves wireless debugging switched on.

In `BuiltinShellEngine.kt`, launches hold `launchLock` and store their coroutine in `launchJob`. When `pauseChanged()` sees `pausedFlag() == true`, it cancels `launchJob` and stops the helper. Inside the launch `finally` block, the engine checks `pausedFlag()` one more time:

```kotlin
// core/src/main/kotlin/com/wangzan101/mika/core/device/shell/BuiltinShellEngine.kt
if (turnedOnThisLaunch && pausedFlag()) {
    withContext(NonCancellable + io) { runCatching { autoOn?.turnOff() } }
}
if (pausedFlag()) _status.value = BuiltinShellStatus.Paused
```

If that launch had just turned wireless debugging on when Pause fired, it rolls it right back off inside `NonCancellable`.

### 2. Upstream's `UserOffStore` mistaking Pause for a permanent opt-out

In December (`2ead97de0`), upstream added `UserOffStore` (`a11y_user_off`) so Mika would stop fighting users who manually disabled accessibility in system settings. Without wiring Pause into it, Pause Mika calling `disableSelf()` tripped `a11y_user_off`, meaning Resume stopped auto-restoring accessibility. Passing `pausedState: StateFlow<Boolean>` into `AccessibilityRepair` and clearing `accessibilityUserOff` atomically alongside `pause.set(false)` in `resumeNow()` (rolling it back if disk commit fails) let both features coexist.

### 3. Not flashing fake manual steps on Resume

After `resumeNow()` clears the flag, flips wireless debugging back on if permitted, notifies `shell.pauseChanged()`, and rearms triggers, accessibility comes back asynchronously. If `PauseScreen` checked live state immediately, it would always flash "Open Accessibility settings" for two seconds while repair was still working.

`awaitAccessibilityRepair()` waits up to 60 seconds (`REPAIR_WAIT_MS`), with an initial 1,500 ms handoff grace window (`HANDOFF_MS`), watching a combined flow of `ScreenAccessibility.instance`, `shell.status`, and `repair.phase`. Only once repair either attaches or settles does `planResumeSteps()` inspect real system state and list whatever is genuinely still off:

```kotlin
// app/src/main/java/com/wangzan101/mika/task/MikaPauseControl.kt
fun planResumeSteps(state: PauseState): List<ResumeStep> = buildList {
    if (state.accessibility != AccessibilityState.On) add(ResumeStep.OpenAccessibilitySettings)
    if (state.helperPaired && !state.wirelessDebugging) add(ResumeStep.OpenWirelessDebuggingPage)
    if (state.helper == BuiltinShellStatus.NotPaired) add(ResumeStep.RePairHelper)
}
```

If auto-recovery did its job, the list is empty. If Android reverted wireless debugging because you're on an untrusted Wi-Fi network, `snapshot()` reads the real OS setting instead of trusting the write and shows just that one step.

Building Pause Mika was a good reminder that giving an agent deep OS hooks is the easy demo part. Treating the off switch like a real concurrency problem is what makes the app livable on a real phone.
