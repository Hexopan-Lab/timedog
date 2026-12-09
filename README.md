<p align="center">
  <img src="build/icon.png" width="128" alt="TimeDog icon">
</p>

<h1 align="center">TimeDog</h1>

<p align="center">A minimal daily task board for macOS. Your tasks on the left, your meetings on the right, nothing else.</p>

<p align="center">
  <a href="https://github.com/Hexopan-Lab/timedog/releases/latest"><b>Download for Mac</b></a>
  ·
  <a href="#keys">Keys</a>
  ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

<p align="center">
  <img src="docs/screenshot-dark.png" width="820" alt="TimeDog in dark mode: tasks on the left, a timeline of meetings and the plan for the day on the right">
</p>

TimeDog is for days that start with a list and fill up with meetings. In the morning you write down what matters. In each meeting you type the tasks you are handed. Later, at your desk or in the lab, everything you owe is on one screen, next to the meeting it came from.

It is free, open source, and keeps your data on your Mac. No account, no sync, no network.

## How it works

- **My day (left)**: the tasks you already know about. Mark the important ones as priorities and they stay on top.
- **Timeline (right)**: the day in order. Add a meeting, then type the tasks you are given. Each task is stamped with the time you wrote it. A red line shows where "now" is, the meeting you are in is highlighted, and the next one shows how long you have until it starts.
- **Plan**: the free time between now and your next meetings is filled with what is still open, in order: the task you are timing, today's priorities, tasks carried over from earlier days, then the rest. Each task gets half an hour; anything that does not fit is counted at the bottom.
- **Tick things off**: done tasks stay where they are, struck through, so you can see the day fill in.
- **Carried over**: anything you did not finish stays at the top of the left panel, grouped by the day you added it ("Yesterday", "6 days ago") with the meeting it came from, until you tick it. Click the heading to fold it away.
- **Timer**: start a timer on the task you are working on; the time stays with the task.
- **Light and dark**: follows your system setting.

<p align="center">
  <img src="docs/screenshot-light.png" width="820" alt="TimeDog in light mode">
</p>

## Install

1. Download the latest `.dmg` from [Releases](https://github.com/Hexopan-Lab/timedog/releases/latest): `arm64` for Apple Silicon Macs, `x64` for Intel Macs.
2. Open it and drag TimeDog into Applications.
3. The first time you open it, macOS will say it cannot check the app, because TimeDog is not notarized by Apple. Open **System Settings → Privacy & Security**, scroll down, and click **Open Anyway**. Or run this once in Terminal:

   ```bash
   xattr -dr com.apple.quarantine /Applications/TimeDog.app
   ```

Requires macOS 12 or newer.

## Keys

| Key | Action |
|---|---|
| `N` or `/` | Add a task |
| `Tab` (in the task input) | Toggle priority |
| `!` at the start or end of a task | Make it a priority |
| `M` or `⌘M` | New meeting |
| `↑` `↓` `←` `→` | Move between tasks and panels |
| `Space` or `X` | Tick a task |
| `S` | Start or stop the timer |
| `P` | Toggle priority |
| `E` or double-click | Edit |
| `⌫` | Delete (`⌘Z` to undo) |
| `⌘[` / `⌘]` | Previous / next day |
| `⌘T` | Back to today |

A meeting can carry its time and length: type `Lab sync 14:00`, `Lab sync 14:00-15:30` or `Lab sync 14:00 45m`. Without a time it gets the current time; without a length it counts as 30 minutes. Double-click a meeting to change either.

## Your data

Everything lives in one JSON file on your Mac:

```
~/Library/Application Support/TimeDog/timedog.json
```

A backup of the previous save sits next to it as `timedog.json.bak`. Copy the file to move your data to another Mac.

## Build from source

Requires macOS and Node.js 22 or newer.

```bash
git clone https://github.com/Hexopan-Lab/timedog.git
cd timedog
npm install
npm run dev          # run in development
npm run typecheck
npm run app:mac      # TimeDog.app in dist/
npm run dist:mac     # .dmg and .zip for Apple Silicon and Intel
```

TimeDog is built with Electron, React and TypeScript. The whole app is small: `src/main` stores the data, `src/renderer` is the interface, `src/shared` holds the types.

## Contributing

Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
