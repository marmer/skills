---
name: opencode-project-icon
description: Propose and set project icons for OpenCode Desktop (the current project, named projects or "all").
disable-model-invocation: true
---

Give OpenCode projects a **glanceable** icon: recognised at 16 px by colour first, symbol second. Talk to the user in their language.

`ICONS` below stands for `node <this skill's directory>/scripts/icons.mjs`. Keep working files in a fresh directory under `/tmp/opencode/`.

## 1. Scope

Run `ICONS list`. It prints every current project with its stored colour, its image with the colour that image shows, whether it is a git repo, and its **environment**: the OpenCode server it lives on, if the user has configured several.

Read [environments.md](environments.md) when the user mentions projects on another server or machine, wants frames, or `list` reports an environment it did not reach.

- **No argument**: the project of the current directory (worktrees resolve to their project).
- **Names**: those projects.
- **`all`** (also `alle`): every listed git repo without an image. Name the ones you leave out, and any environment that was not reached.

Done when each project in scope is matched to one line of the list.

## 2. Motif

For each project, read what it is about (README, GLOSSARY, AGENTS.md, manifest) and collect concrete, drawable nouns from its domain. Prefer the noun only this project would have: a cooker hood says more than a house, a flask more than a gear.

**Official logo.** A project about one company or product (a customer, an app, a tool) gets the official logo as a proposal, ahead of drawn ones. Take it from the maker's own site or repo, SVG first, then the app icon. A wordmark is unreadable at 16 px, so prefer the emblem alone, on the brand colour. Tell the user where it came from.

Pick colours by meaning, then by distance: first the ones no other project shows, and once all nine are taken, the least used. An image counts with the colour it shows, not with the stored one. The same project in another environment gets the same icon. A colour the user already chose stays:

- several projects: keep it.
- one project: at least one proposal keeps it, the others may differ.

Done when every proposal has one noun or logo, and one colour.

## 3. Draw

Write `spec.json`, one entry per proposal:

```json
[{ "key": "A", "directory": "/path/to/project", "label": "Cooker hood", "color": "green",
   "glyph": "<path d='M13 5h6v8l7 7v3H6v-3l7-7z' fill='FG'/>" }]
```

- `color` is the OpenCode colour behind the image: one of the nine.
- `background` (optional) is any hex colour for the tile, such as `"#ffe600"`; `ink` (optional) one for the symbol.
- `image` replaces `glyph` for a finished file, such as a logo: SVG, PNG or ICO, relative to `spec.json`. `"current"` takes the image the project already has.
- `env` names the environment, for every project outside the local one. Its frame is added by `build`: draw without one, and give a transparent logo a `background`.

- One project: three entries, `A` to `C`, with three different nouns. Vary the colour too.
- Several projects: one entry each, keys `1`, `2`, …

The glyph sits on a 32×32 canvas; the script adds the coloured background. `FG` is the symbol colour and `BG` the background colour, for cut-outs. Glanceable means: one silhouette filling about 20 to 24 units, centred, at most three shapes, strokes and gaps of at least 3 units, no text.

Run `ICONS build spec.json <workdir>`. It writes one image per key (`<key>.svg`, or `<key>.png` for other formats) and `preview.html`: each proposal with its 16 px raster magnified, and a mock sidebar in light and dark with the other projects' current icons.

Build every further round (another colour, another logo, a comparison with the current icon) the same way, into the same work directory, with new keys.

## 4. Look, then show

Screenshot the preview (viewport by viewport: full-page captures can repeat the first screen) and judge the magnified 16 px rasters yourself. Redraw any glyph whose noun you could not name from the raster alone, or that resembles a neighbour. Done when every proposal passes.

Show the preview to the user in the in-app browser. It opens workspace files only, so serve the work directory as a background job on a free port (`python3 -u -m http.server 0 --bind 127.0.0.1` prints the port) and open the URL. Keep that server and tab for all rounds and reload the page; stop the server once the last icon is set. Without the browser, give the file path.

Then ask with the question tool. A ticked option always means **set this one**:

- One project: "Which icon should I set?", always, even when the colour seems obvious.
- Several: "Which icons should I set?", multiple choice, one option per project plus "All". Redraw the ones left unticked and ask again.

If a project already has an image, ask separately whether to replace it.

## 5. Set

For each accepted proposal: `ICONS set <directory> <color> <workdir>/<key>.<svg or png>`, plus `--env <name>` outside the local environment. Quote Windows paths.

It sets image and colour, reads both back, and fails if they differ. It refuses to overwrite an existing image; add `--replace` only after the user agreed to that project. The old image is backed up first and its path printed; pass that path on to the user.

Undo: `ICONS set <directory> <color> <backup file> --replace` restores an image, `ICONS clear <directory>` removes it and leaves the colour, both with the same `--env`. `set` takes any image file and converts what is not SVG to PNG.

## When OpenCode behaves differently

If the API rejects a call or the app shows an icon other than the preview did, read the source instead of guessing: `anomalyco/opencode` via `gh`, at the tag `v<version>` matching `opencode --version`.

- Saving: `packages/core/src/project.ts`
- Drawing in the desktop app: `packages/desktop/crates/project-icon/src/lib.rs`
- Colour values: `packages/ui/src/theme/v2/avatar.ts`

Then fix the scripts: `scripts/icons.mjs` holds a copy of the colours, `scripts/environments.mjs` calls the API.
