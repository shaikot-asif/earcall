# EarCall: v1 plan

We build one stage at a time. Each stage ends with something you can check before the next one starts.

**Progress (30 December 2026):** stages 1 to 4 are done on Windows. Stage 5 works in VS Code. Codex approval alerts and the Codex terminal app still need a check. Stage 6 has started. Nothing has been run on macOS yet.

## Changes from the handoff
- **Claude needs no messenger.** Its hooks can now POST straight to the app over HTTP. If the app is closed, Claude carries on as normal.
- **Codex uses hooks instead of `notify`.** Hooks also cover approval requests. Using both would alert twice.
- **Codex setup is not quite one-click.** You must approve the new hooks once, with **Review hooks** in the VS Code extension or `/hooks` in the terminal.
- **Claude tokens arrive slightly late.** The app speaks first, then shows the notification once the count is ready, usually within milliseconds.
- **Claude totals include subagents and advisor calls.** Claude records these separately from the main count.
- **v1 token counts are Claude only.** Codex says its transcript format may change, so its counts come later.
- **Task duration moves into v1.** The start time comes from Claude's transcript.
- **Clicking a notification opens the project in VS Code.** Focusing the exact terminal is hard on both systems, so it comes later.

## How agents talk to the app
- The app listens on `127.0.0.1:7777` only. The port can be changed, and every request needs a secret token.
- Routes: `POST /v1/events/claude` and `POST /v1/events/codex`. Codex hooks can only run a command, so the app writes a small script that passes the message on with `curl`.
- Both become one internal event: `agent, type, sessionId, project folder, message, time`, plus what is needed to look up tokens
- Types: `started`, `done`, `needs-input`, `failed`. If Claude still has background tasks, it says so instead of "ready".

## Folder structure
- `src/main/`: `server/`, `agents/`, `alerts/`, `storage/`, `setup/`, `tray.ts`
- `src/preload/`, `src/renderer/` (History and Settings screens), `src/shared/` (types)
- `tests/fixtures/` (sample events with private text removed), `resources/` (tray icons)

## Libraries
- electron-vite, React, TypeScript, Vitest, electron-builder
- Electron's own tray and notifications, and Node's own HTTP server
- Voice: the system voices through the Web Speech API in a hidden window, so one code path covers both systems
- Storage: `electron-store` for settings and a JSONL file for history. No database in v1. SQLite is worth adding if we want search, date filters or charts

## Stages
1. ✅ **App shell:** tray icon, local server, notification and voice. *Done when a fake event makes it speak.*
2. ✅ **Claude alerts:** capture real events first, then handle done, needs-input and failed. *Done when a real prompt says "Boss, your response is ready in <project>".*
3. ✅ **Tokens, duration and history.** *Done when a prompt's count matches a manual check of its transcript.*
4. ✅ **Settings and automatic setup:** voice, messages, per-agent on/off. Setup backs up your config, keeps existing hooks and can be undone. *Done when install then undo restores the original config.*
   - Also added: history grouped by project with new indicators, and a midnight theme.
5. **Codex alerts:** done and approval requests. *Done when both work from the CLI and VS Code.*
6. **Installers:** `.exe` built on Windows, `.dmg` built on your Mac, both unsigned. *Done when both install and run.*
   - **Built, needs an install test:** the Windows `.exe`. Next: the macOS `.dmg`, on your Mac.
   - ✅ **Welcome screen** on first launch, with a Connect Claude button. It asks before changing any Claude settings.
   - ✅ **Start with computer** option in Settings.
   - ✅ **Automatic port:** if 7777 is busy, pick a free port, save it and keep using it. If Claude is already connected, update its hooks to match.

**After v1:** Codex tokens and natural voices, spoken summaries, voice input, then voice commands sent to a chosen agent. Signing and notarization wait until public release.

## Still open
- **Tray dot:** show a dot on the tray icon when any project has something new. Suggested, not agreed yet.
- **To check by hand:** permission alerts in the Claude VS Code extension, and clicking a notification for a project that isn't open.
- **Web address:** `earcall.app` and `earcall.dev` looked free on 30 December 2026. Do a trademark search before the public release.
