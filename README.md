# TMA Mapper — Pathology

A simple static site to help track **TMA (Tissue Microarray)** reading,
core by core, in the pathology service.

## What it does

1. You enter how many **rows** and **columns** of pink dots (cores) the TMA has.
2. After you click **OK**, the site builds a **map** of numbered cores.
3. It walks you **core by core**, highlighting the **current core** (e.g. `A1`, `B2`).
4. For each core you fill in a single field — **TMA result** — and move to the next.
5. You can click any dot, or use **Previous**, to **go back and edit** what you already filled.
6. When you're done, click **Copy results** to put all results on the clipboard,
   **stacked one per line** (in map order), ready to paste into a spreadsheet column.

The copied format is simply the results stacked, with no numbering:

```
TMA result 1
TMA result 2
TMA result 3
...
```

Empty cores are kept as blank lines so each line still matches its core position.

## Features

- Pink dots laid out as a grid map, with row letters (A, B, C…) and column numbers.
- Live **current core** indicator and a **progress** bar.
- Click any dot to **jump** straight to it.
- **Autosave** in the browser (localStorage) — close and continue later.
- Shortcut: **Ctrl/Cmd + Enter** in the result box saves and goes to the next core.

## How to use

It's a static site with no dependencies. Just open `index.html` in a browser.

To serve locally (optional):

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## GitHub Pages

This repo is meant to be published with GitHub Pages. In the repository
**Settings → Pages**, set the source to the branch root, and the site will be
served from `index.html`.

## Privacy

No data leaves your browser. Everything is stored locally until you copy it or
clear it. There is no server and no data is sent anywhere.
