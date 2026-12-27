---
name: run-nag-associates-website
description: Run, start, drive, test and screenshot the Nag & Associates website (static HTML/CSS/JS). Use when asked to run or preview the site, take a screenshot of a section, check a change on desktop or phone, test the enquiry form, menu or scroll animation, or check the live site after a merge.
---

A static one-page site with no build step, dependencies or test suite. Drive it with
`driver.mjs`, which serves the repo on a free local port, opens it in headless
Chromium and shuts both down when it finishes. Paths are relative to the repo root.

## Prerequisites

Node and a globally installed Playwright with Chromium. Claude Code cloud containers
have both, so there is nothing to install.

## Run (agent path)

Check everything (about 15 seconds, exits 1 on any failure):

```bash
node .claude/skills/run-nag-associates-website/driver.mjs smoke
```

It covers the four scroll stages, services list, phone menu, enquiry form, images,
font, reduced motion, page errors, and sideways scrolling at five widths.

Look at one thing by piping in commands, then open the PNG it names:

```bash
node .claude/skills/run-nag-associates-website/driver.mjs --mobile <<'CMDS'
stage 3
ss plan
goto contact
fill [name=name] Asha
fill [name=phone] 12345
click #contactForm .btn
text #formNote
opened
ss contact #contact
errors
CMDS
```

Flags: `--mobile` (iPhone 14 size), `--width 768`, `--reduced` (reduced motion).
Screenshots go to `/tmp/nag-shots/`; set `SHOTS=dir` to change that.

| command | what it does |
|---|---|
| `stage 1`-`4` | scroll the hero scene to Survey, Map, Plan or Build; prints the heading |
| `goto <id>` | jump to `clients`, `about`, `services`, `plans`, `printing`, `entities`, `vision` or `contact`, and wait for its drawing |
| `click <sel>` / `hover <sel>` / `fill <sel> <text>` | act on the page (`fill` selectors can't contain spaces) |
| `text <sel>` / `eval <js>` | read the page |
| `opened` | links the page tried to open, such as the WhatsApp message |
| `ss <name> [sel]` | screenshot of the window, or of one element |
| `errors` | script errors and failed requests so far |

Check the live site after a merge:

```bash
BASE_URL=https://nag-associates-website.sumit218.workers.dev node .claude/skills/run-nag-associates-website/driver.mjs smoke
```

## Gotchas

- **Raise `?v=` in `index.html`** when CSS or JS changes. The driver never caches, so it
  can't show you that you forgot; returning visitors would keep the old file.
- **A full-page screenshot misleads.** The hero is a tall sticky section and the About and
  Printing drawings play only once seen. Use `stage` and `goto`, which scroll and wait.
- **`ss <name> #contact` on a phone shows the header across the form.** The section is taller
  than the screen and the header is sticky. It isn't a layout bug; use `ss <name>` alone.
- **A plain dark box where the map should be** means Google Maps is still loading. Run
  `eval new Promise(r=>setTimeout(r,6000))` before `ss`.
- **Stage 1's heading is the page's `h1`; stages 2-4 are `h2`.** `.step.on h2` hangs on stage 1.
- **The enquiry form leaves the site** (WhatsApp or email). The driver records
  `window.open` instead of following it, so nothing is sent.
- **Services behave differently by width.** From 900px one is always open and hover
  switches it; below that, tapping the open one closes it.
- **`import 'playwright'` fails** for a global install, because ES modules ignore
  `NODE_PATH`. The driver uses `createRequire`.
- **The proxy must skip `127.0.0.1`.** Playwright sends loopback through a configured proxy
  unless `bypass` is set. Google Fonts still needs the proxy.
- **Chromium only.** This says nothing about Safari or Firefox.
