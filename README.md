# Assistant

A cross-platform voice assistant for AI coding agents. It runs in the tray and tells you, out loud, when an agent such as Claude Code or Codex has finished or needs you.

**Status:** early development. The app shell works with fake events. It isn't connected to any agent yet.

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

## Checks

```sh
npm run typecheck
npm test
npm run build
```

## License

MIT
