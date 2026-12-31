# EarCall

Your AI agents call you when they're done. EarCall runs in the tray and tells you, out loud, when Claude Code or Codex has finished or needs you. For Windows and macOS.

**Status:** early development. Claude Code alerts, token counts, history and settings work. Codex alerts are new and still being checked. See [how it works](docs/HOW-IT-WORKS.md) for a tour of the code, and the [plan](docs/PLAN.md) for what comes next.

## Run it

Needs Node.js 22.12 or newer.

```sh
npm install
npm run dev
```

Then, in a second terminal:

```sh
npm run fake-event
npm run fake-event -- needs-input codex
```

You should see a notification and hear a voice. You can also use **Send test alert** in the tray menu.

Click a notification to open its project in VS Code.

## Connect Claude Code

Choose **Settings** in the tray menu, or in the menu at the top of the app window, then **Connect**. This adds hooks to `~/.claude/settings.json` and keeps your other settings and hooks. If the app is closed, Claude Code carries on as normal.

- **Disconnect** removes only those hooks. If nothing else has changed since, the original file is restored exactly.
- While connected, the original is kept next to it as `settings.json.earcall-backup`.
- Claude Code reports a permission prompt about six seconds after showing it, so quick answers don't trigger an alert.

## Connect Codex

Choose **Connect** under Codex in Settings, then **Approve in Codex**. VS Code opens on the Codex Hooks page, where you trust the three hooks. If you use Codex in a terminal, type `/hooks` there instead. Codex ignores the hooks until you approve them, and Settings shows "Connected" once its first message arrives.

- The hooks go in `~/.codex/hooks.json`. They run a small script in the app's data folder, which passes the message on with `curl`.
- Tokens aren't counted for Codex yet.
- Codex has no hook for errors, so a response that fails may give no alert.
- If Codex reviews approvals automatically, you may hear "needs your input" when nothing is needed.

## Settings

Settings also cover the voice, its speed, the spoken messages, the theme, and turning alerts off for each agent.

EarCall starts with the computer once it is installed, and waits in the tray. You can turn that off in Settings. Closing the window leaves it running; choose **Quit** in the tray menu to stop it.

On Windows, music and videos pause while EarCall speaks, then carry on. This works with Spotify, YouTube in a browser, and most other players that show up in the Windows media controls. Anything you had already paused stays paused. You can turn this off in Settings. It isn't available on macOS yet.

## Tokens and history

Each notification shows how many tokens the prompt used and how long it took. Click the tray icon, or choose **Open history** in its menu, to see past responses. They are grouped by project, and a dot marks projects with responses you haven't seen. Expanding a project or clicking its notification marks it as seen.

- Totals include cached input, which costs far less than new input. The history lists it separately.
- Subagent and advisor tokens are included. Work that a background subagent does after the response has finished is not.
- History is kept in `history.jsonl`, next to `config.json`. It holds times, project folders and token counts, never prompts or replies.

## Build the installer

```sh
npm run dist
```

The result is in `dist/`: an `.exe` on Windows, a `.dmg` on macOS. Build each one on its own system. They are not signed with a developer certificate, so the system warns before opening them.

Uninstalling on Windows also removes the hooks from Claude and Codex. Your EarCall settings and history are kept.

## Checks

```sh
npm run typecheck
npm test
npm run build
```

## License

MIT
