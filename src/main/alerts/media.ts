import { spawn } from 'node:child_process'
import { join } from 'node:path'

export interface PausedMedia {
  /** Resolves once everything has been asked to pause, or if that failed. */
  ready: Promise<void>
  /** Plays what was paused. Resolves once that is done. */
  resume(): Promise<void>
}

/**
 * Pauses whatever Windows says is playing, then waits for a line, or for this app to close, and plays
 * the same media again. Anything that was already paused, or was changed meanwhile, is left alone.
 * Runs in Windows PowerShell, which can use the system's media controls without a native module.
 */
const SCRIPT = `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$manager = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation?1'
} | Select-Object -First 1
function Wait-Operation($operation, $type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
  if ($task.Wait(2000)) { $task.Result }
}
$paused = @()
foreach ($session in (Wait-Operation $manager::RequestAsync() $manager).GetSessions()) {
  try {
    $info = $session.GetPlaybackInfo()
    if ("$($info.PlaybackStatus)" -eq 'Playing' -and $info.Controls.IsPauseEnabled) {
      if (Wait-Operation $session.TryPauseAsync() ([bool])) { $paused += $session }
    }
  } catch {}
}
# Players report the change a moment later. Until then, they would not be recognised as paused below.
$deadline = [DateTime]::UtcNow.AddSeconds(1)
foreach ($session in $paused) {
  try {
    while ("$($session.GetPlaybackInfo().PlaybackStatus)" -ne 'Paused' -and [DateTime]::UtcNow -lt $deadline) {
      Start-Sleep -Milliseconds 20
    }
  } catch {}
}
try { [Console]::Out.WriteLine("ready $($paused.Count)") } catch {}
try { [void][Console]::In.ReadLine() } catch {}
foreach ($session in $paused) {
  try {
    if ("$($session.GetPlaybackInfo().PlaybackStatus)" -eq 'Paused') {
      [void](Wait-Operation $session.TryPlayAsync() ([bool]))
    }
  } catch {}
}
`

/** Only Windows is supported so far. */
export function pauseMedia(): PausedMedia {
  if (process.platform !== 'win32') return { ready: Promise.resolve(), resume: () => Promise.resolve() }

  const system = join(process.env['SystemRoot'] || 'C:\\Windows', 'System32')
  const powershell = join(system, 'WindowsPowerShell\\v1.0\\powershell.exe')
  const encoded = Buffer.from(SCRIPT, 'utf16le').toString('base64')
  // Started through cmd so that it outlives this app, and plays the media again if the app closes while
  // speaking. Node stops its direct children, and PowerShell does not run when started as detached.
  const helper = spawn(
    join(system, 'cmd.exe'),
    ['/d', '/c', powershell, '-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }
  )
  let answered = false
  const exited = new Promise<void>((resolve) => {
    helper.once('error', (error) => {
      console.error('[media] could not pause:', error)
      resolve()
    })
    helper.once('exit', (code) => {
      if (code || !answered) console.error(`[media] helper failed with code ${code}`)
      resolve()
    })
  })
  const ready = new Promise<void>((resolve) => {
    helper.stdout.once('data', (data: Buffer) => {
      answered = true
      console.log(`[media] paused ${data.toString().trim().replace('ready ', '')}`)
      resolve()
    })
    void exited.then(resolve)
  })
  // Writing to a helper that has already stopped is harmless.
  helper.stdin.on('error', () => {})

  return {
    ready,
    resume: () => {
      helper.stdin.end('\n')
      return exited
    }
  }
}
