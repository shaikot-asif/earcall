# Assistant

A cross-platform voice assistant for AI coding agents. It runs in the tray and tells you, out loud, when an agent such as Claude Code or Codex has finished or needs you.

**Status:** early development. Claude Code alerts, token counts and history work, but the hooks have to be added by hand. Codex isn't connected yet.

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

Automatic setup is planned. Until then, back up `~/.claude/settings.json` and add this `hooks` section. The port and token are in the app's `config.json`, which is in `%APPDATA%\assistant` on Windows and `~/Library/Application Support/assistant` on macOS.

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "http",
            "url": "http://127.0.0.1:7777/v1/events/claude",
            "headers": { "Authorization": "Bearer YOUR_TOKEN" },
            "timeout": 5
          }
        ]
      }
    ]
  }
}
```

Add the same entry under `UserPromptSubmit`, `StopFailure` and `Notification`. If the app is closed, Claude Code carries on as normal.

## Tokens and history

Each notification shows how many tokens the prompt used and how long it took. Click the tray icon, or choose **Open history** in its menu, to see past responses.

- Totals include cached input, which costs far less than new input. The history lists it separately.
- Subagent and advisor tokens are included. Work that a background subagent does after the response has finished is not.
- History is kept in `history.jsonl`, next to `config.json`. It holds times, project folders and token counts, never prompts or replies.

## Checks

```sh
npm run typecheck
npm test
npm run build
```

## License

MIT
