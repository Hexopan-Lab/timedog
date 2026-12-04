# Contributing to TimeDog

Thanks for wanting to help. TimeDog is small on purpose, and the aim is to keep it that way: a calm screen for today's tasks and meetings.

## Reporting a bug or suggesting something

Open an [issue](https://github.com/Hexopan-Lab/timedog/issues). For a bug, say what you did, what you expected, what happened, and your macOS version. A screenshot helps.

For a new feature, please open an issue before writing code. TimeDog says no to most features so that it stays minimal, and it is better to find that out before you spend an evening on it.

## Working on the code

You need a Mac and Node.js 22 or newer.

```bash
git clone https://github.com/Hexopan-Lab/timedog.git
cd timedog
npm install
npm run dev
```

Where things are:

| Path | What it holds |
|---|---|
| `src/main/index.ts` | The window, and loading and saving `timedog.json` |
| `src/preload/index.ts` | The small bridge between the two |
| `src/shared/types.ts` | The data model |
| `src/renderer/src/store.ts` | State and every action that changes it |
| `src/renderer/src/App.tsx` | The interface |
| `src/renderer/src/styles.css` | All styling and the colour tokens |

## Before you open a pull request

- Run `npm run typecheck`; it must pass.
- Run the app and try your change in both light and dark mode.
- Keep the pull request to one change, and describe what it does and why.
- If you change how data is stored, make sure files written by older versions still load.

## Design rules

- Colour carries meaning: green is done, red is priority and "now", gold is meetings and the timer. Everything else is black and white.
- Everything must be reachable from the keyboard.
- No network access. The data stays on the user's Mac.
- macOS only.

By contributing you agree that your work is released under the [MIT License](LICENSE).
