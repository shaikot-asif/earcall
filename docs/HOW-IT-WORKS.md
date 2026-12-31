# How EarCall works

A guide for the developer who owns this code. Read it top to bottom once. It takes about ten minutes.

## 1. The idea in one minute

You give Claude Code a long task and switch to something else. When Claude finishes, or needs your permission, this app **says so out loud** and shows a **notification**. It also counts the tokens and keeps a history.

It is a desktop app that sits in the tray (the small icons near the clock). It must be **running** to alert you. If it is closed, Claude works as normal, but you get no alert and no history entry.

## 2. What happens when Claude finishes

```
Claude Code finishes a response
      |
      |  1. Claude runs a "hook": it sends a small message to the app
      v
Local server inside the app          src/main/server/server.ts
      |  2. Checks the secret token
      v
Claude parser                        src/main/agents/claude/parse.ts
      |  3. Turns Claude's message into our own simple "event"
      v
Event handler  (the brain)           src/main/event-handler.ts
      |
      |-- 4. Speaks                  src/main/alerts/speaker.ts
      |-- 5. Counts tokens           src/main/agents/claude/usage.ts
      |-- 6. Shows a notification    src/main/alerts/notifier.ts
      '-- 7. Saves to history        src/main/storage/history.ts
```

That is the whole app. Everything else supports this path.

**What is a hook?** A Claude Code feature: "when X happens, call this address". The **Connect** button in Settings adds our address to Claude's settings file, `~/.claude/settings.json`.

| Claude's hook | Our event | What you get |
| --- | --- | --- |
| `UserPromptSubmit` | `started` | Nothing. The app only notes the time |
| `Stop` | `done` | "Boss, your Claude response is ready…" |
| `StopFailure` | `failed` | "Boss, Claude hit an error…" |
| `Notification` | `needs-input` | "Boss, Claude needs your input…" |

**Codex works almost the same way.** Its hooks can't call an address, only run a command. So they run a small script, which sends the message to the app with `curl`. After that the path is the same, except that Codex tokens aren't counted yet. Codex also makes you approve the hooks once.

`needs-input` alerts are not saved in history, and no tokens are counted for them.

## 3. Electron in one minute

Electron lets you build desktop apps with web technology. It has three parts, and so does our `src/` folder:

| Part | Folder | What it does |
| --- | --- | --- |
| **Main** | `src/main/` | The Node.js side. Files, server, tray, notifications. Most of the logic is here |
| **Renderer** | `src/renderer/` | The windows you see: web pages, with React for History and Settings |
| **Preload** | `src/preload/` | A small, safe bridge between the two |

A window can't read files or call Node directly. For example, when you expand a project in History:

```
history.tsx  ->  preload/app.ts  ->  main/index.ts  ->  storage/seen.ts
```

`src/shared/` holds types and small functions that all the parts use.

**History**, **Settings** and the first-run **Welcome** page share one window (`src/main/app-window.ts`). There is also a **hidden voice window**, which exists because the speech feature we use (Web Speech) only works inside a web page.

## 4. Where to find things

| I want to change… | Go to |
| --- | --- |
| The default spoken sentences | `src/shared/settings.ts` (`DEFAULT_MESSAGES`) |
| The notification text | `src/main/alerts/message.ts` |
| What happens on each event, and in what order | `src/main/event-handler.ts` |
| Which Claude hooks matter | `src/main/agents/claude/parse.ts` and `src/main/setup/claude.ts` |
| Pausing music while speaking | `src/main/alerts/media.ts` (the Windows part) and `speech-queue.ts` (when to pause and resume) |
| Token counting | `src/main/agents/claude/usage.ts` |
| How Codex messages are read | `src/main/agents/codex/parse.ts` |
| What Connect and Disconnect do | `src/main/setup/hooks-file.ts`, with `claude.ts` and `codex.ts` beside it |
| The tray menu | `src/main/tray.ts` |
| The History screen | `src/renderer/history.tsx` and `history.css` |
| The Settings screen | `src/renderer/settings.tsx` and `settings.css` |
| The menu at the top | `src/renderer/history.html` and `settings.html` |
| Colours and theme | `src/renderer/base.css` |
| How everything is connected at startup | `src/main/index.ts` |

## 5. Where your data is

There is no database, only files. On Windows they are in `%APPDATA%\EarCall\`, and on macOS in `~/Library/Application Support/EarCall/`.

| File | What is in it |
| --- | --- |
| `config.json` | Your settings, the port (7777) and the secret token |
| `history.jsonl` | One line per response: time, agent, project folder, tokens, duration |
| `seen.json` | What you have already viewed, used for the "new" dots |
| `earcall-codex-hook.*` | The script Codex runs, and its settings (these include the secret token) |

Prompts and replies are **never saved**. The start of a reply is shown in the notification, and that is all.

**Token counting:** Claude keeps its own log of each conversation. The app reads that log and adds up the tokens for your latest prompt. Totals look large because they include cached input, which is much cheaper than new input.

## 6. Security

- The server listens on `127.0.0.1`, so only programs on your own computer can reach it.
- Every request needs the secret token. It is made on first run and stored in `config.json`, in Claude's settings file and in `earcall-codex-hook.conf`. **Never commit or share it.**
- The app has no code that sends your data to the internet.
- Connect backs up Claude's settings first. Disconnect removes only our hooks.

## 7. Daily commands

```sh
npm install          # once, after cloning
npm run dev          # run the app
npm run fake-event   # test an alert without Claude (the app must be running)
npm run typecheck    # find type mistakes
npm test             # run the automatic tests
npm run build        # make the production files in out/
npm run dist         # make the installer in dist/
```

- **Changes in `src/renderer/`** show up straight away while `npm run dev` runs.
- **Changes in `src/main/` or `src/preload/`** need a restart: press `Ctrl+C`, then run `npm run dev` again.
- Before each commit, run `typecheck` and `test`.

## 8. When something doesn't work

Look at the terminal running `npm run dev` first. Each step prints a line. A good alert looks like this:

```
[event] claude done
[voice] started
[notification] shown
[voice] finished
```

| Problem | Check |
| --- | --- |
| No alerts at all | Is the app running? Look for the tray icon, then try **Send test alert** |
| The test alert works, but Claude's don't | Settings should say Claude is connected. If not, press the button there |
| No `[event]` line appears | Claude's message isn't arriving. Run `npm run fake-event` to test the server |
| `fake-event` prints `204` | That is success. `401` means a wrong token |
| Notification but no voice | Is the voice turned on in Settings? Is the computer muted? |
| Music doesn't pause | Is it turned on in Settings? The player must show up in the Windows media controls |
| Voice but no notification | Windows Focus Assist may be hiding it |
| Port 7777 is used by another program | Nothing to do. EarCall moves to the next free port and updates its Claude and Codex connections |
| Permission alert comes late | Normal. Claude reports it about six seconds after asking |

## 9. What is finished and what isn't

**Works on Windows:** Claude alerts, voice, notifications, tokens, duration, history by project, settings, Connect and Disconnect.

**Not done:**

- **Codex.** The code is written, but still needs a check with real Codex prompts.
- **macOS installer.** It has to be built on a Mac with `npm run dist`.
- **macOS.** The code is written for it, but it has never been run there.
- **Pausing music on macOS.** It only works on Windows.
- **Voice input and voice commands.** Planned for after v1.

**Still to check by hand:** permission alerts in the Claude VS Code extension, and clicking a notification for a project that isn't open.

See the [plan](PLAN.md) for the next stages.

## 10. Learn the code in this order

These five files explain most of the app:

1. `src/shared/events.ts`: the event, the one shape everything uses
2. `src/main/agents/claude/parse.ts`: how Claude's message becomes an event
3. `src/main/event-handler.ts`: what the app does with it
4. `src/main/server/server.ts`: how messages arrive
5. `src/main/index.ts`: how the pieces are joined

Then try a small change: edit the `done` sentence in `DEFAULT_MESSAGES`, restart, and run `npm run fake-event`. If you have set your own sentence in Settings, that one is used instead.
