# shiba-cheer 🐕

[![CI](https://github.com/dojedaro/shiba-cheer/actions/workflows/ci.yml/badge.svg)](https://github.com/dojedaro/shiba-cheer/actions/workflows/ci.yml)

A [Claude Code](https://claude.com/claude-code) mod. When Claude finishes a long reply, a cartoon Shiba Inu pops up in a small window in the corner of your screen to say so.

<p align="center"><img src="assets/shiba.png" width="220" alt="A cartoon Shiba Inu with happy closed eyes, waving a paw"></p>

If you run several Claude Code sessions at once, the window tells you **which one** finished. It shows **"Done!"** and a one-line summary of what that session did:

> **Done!**
> Fixed the login bug on the settings page
> *such task. very done.*

## What it does

- **Pops up when real work finishes.** The window opens when a reply took 30 seconds or longer. Quick back-and-forth messages, replies you interrupt and background subagents stay quiet.
- **Says what was done.** A small, fast model (Haiku) reads your request and Claude's final answer and writes a short past-tense line. This adds a tiny cost to the session's usage. If the summary fails or takes more than 6 seconds, the window shows the start of your request instead.
- **Stays out of your way.** The window appears on the monitor your mouse is on, slides up into the bottom-right corner and stays on top. It doesn't take focus, so your typing isn't interrupted. It fades out after 6 seconds, or straight away when you click it.
- **Cheers task lists too.** If Claude uses a task list (TodoWrite or TaskCreate/TaskUpdate), the Shiba also appears each time a step is ticked off.
- **`/shiba` previews it.** Type `/shiba` to see the window, or `/shiba Finished my cover letter` to try your own caption.

## Requirements

- **Windows.** The window is drawn with Windows Forms through PowerShell, which ships with Windows. On macOS or Linux the mod loads, but no window appears.
- Claude Code with plugin hooks modules (2.1.332 or later).

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install shiba-cheer --marketplace dojedaro/shiba-cheer
```

Answer `y` to add the marketplace, then choose a scope. Or, from a shell:

```
claude plugin install shiba-cheer --marketplace dojedaro/shiba-cheer
```

In the desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `dojedaro/shiba-cheer`, then **Add plugin**.

## Customize

In `hooks/register.tsx`:

| Setting | Default | What it changes |
| --- | --- | --- |
| `MIN_REPLY_MS` | `30_000` | How long a reply must take before the Shiba appears |
| `SUMMARY_TIMEOUT_MS` | `6_000` | How long to wait for the one-line summary |
| `LINES` | doge phrases | The small italic line under the summary |

In `assets/shiba-popup.ps1`, `-Seconds` (default `6`) sets how long the window stays.

The art is `assets/shiba.svg`. `assets/shiba.png` is rendered from it at 400×400.

## How it works

| File | Role |
| --- | --- |
| `hooks/register.tsx` | The hooks module. It records each prompt at `turn.start`. At `turn.complete` it checks the reply's duration, asks Haiku for the summary, and starts the window. |
| `assets/shiba-popup.ps1` | Draws the window. It reads its text from environment variables, so a task name never passes through a command line. |
| `tests/shiba.test.tsx` | Tests for each trigger and the fallback caption. Run them with `claude plugin test .` |

## License

MIT
