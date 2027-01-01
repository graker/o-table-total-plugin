# Developing Table Total

User documentation lives in [README.md](README.md). This file is about building, testing, and how things work inside.

## Where things are

| What | Path |
| --- | --- |
| Sources (this repository) | `~/Documents/Development/o-table-total-plugin/` |
| Installed plugin | `~/Documents/Obsidian/Notes/.obsidian/plugins/table-total/` |

The installed plugin is three files: `main.js`, `manifest.json`, `styles.css`. The `.obsidian` folder is excluded from the vault's git, so only the sources are versioned; the build is always produced from them again.

## Building and installing

Requires Node.js 18+ and npm.

```bash
npm install
npm run dev     # watch build straight into <vault>/.obsidian/plugins/table-total/
npm run build   # build/main.js + a copy in the vault
```

The vault path comes from the `VAULT_PATH` environment variable (default `~/Documents/Obsidian/Notes`):

```bash
VAULT_PATH=~/other-vault npm run build
```

`npm run build` produces `build/main.js` and copies `main.js`, `manifest.json`, `styles.css` into `.obsidian/plugins/table-total/`. To make Obsidian pick up the new build, toggle the plugin off and on in Settings → Community plugins — no need to restart the app. For sustained development the **Hot-Reload** plugin (pjeby, community store) is handy: it reloads a plugin whenever its `main.js` changes, so together with `npm run dev` edits are picked up automatically.

The `@codemirror/state` and `@codemirror/view` dependencies are pinned to the versions the `obsidian` package expects in its peerDependencies — otherwise npm refuses to resolve the tree.

## Tests

```bash
npm test
```

`node:test`; the files in `test/*.test.ts` are bundled by esbuild into `/tmp/opencode` (Node here has no built-in TypeScript support) and run from there. What is covered:

- `duration.test.ts`, `table.test.ts`, `total.test.ts` — value parsing, markdown table parsing and alignment, the core (sums, section boundaries), replacement in the source.
- `render.test.ts` — writing values into a real DOM (happy-dom), imitating the way Obsidian 1.12 renders and edits tables in Live Preview: regressions for "cut `=sum` and paste it into another cell" and for losing `**bold**`/`*italic*`.
- `fixtures.test.ts` — a run over the real ledgers in the vault (read-only, path in `TABLE_TOTAL_VAULT`; the tests are skipped when the files are absent).

## Structure

```
src/
  duration.ts   parsing and formatting of values (3h40m ↔ minutes)
  table.ts      markdown tables: finding, splitting rows, alignment
  total.ts      core: finding =sum, column sums, section boundaries
  render.ts     writing values into the rendered DOM (Reading view and Live Preview)
  lp.ts         CodeMirror extension: live recomputation of tables on edits in Live Preview
  replace.ts    replacing =sum with values in the source
  settings.ts   settings tab
  main.ts       entry point: commands, hooks, settings
test/           node:test tests
esbuild.config.mjs   dev/build, installation into the vault
```

The core (`duration`, `table`, `total`, `replace`) is pure functions over strings with no dependency on Obsidian. The DOM path (`render`) works through structural types and is tested on happy-dom.

## How rendering works

Rendering never changes the source: the file keeps `=sum`, values only appear in the DOM. Three paths, all leading to the same core (a grid of cells → `computeAll`/`sumColumnAbove` → `formatDuration`):

1. **Reading view and embeds.** `registerMarkdownPostProcessor` receives an `el` containing a finished `table` — the table is processed whole (`renderTableEl`).
2. **Live Preview, cell rendering.** In Obsidian 1.12 LP tables are a built-in table editor: every cell is structured as `td > div.table-cell-wrapper`, and when each cell is rendered Obsidian calls the post-processors with `el = div.table-cell-wrapper`. Only that cell is processed (`renderCellWrapper`): a sum depends only on the cells above, which are already rendered at that point.
3. **Live Preview, live recomputation.** The CodeMirror extension (`lp.ts`) runs a pass over all tables of the editor after every document change (`renderContainer`) — the total follows typing in another cell and picks up changed settings.

### DOM rules (learned from bugs)

- **Write only into the inner cell wrapper, never into the `td` itself.** Obsidian reuses the `td` and its `div.table-cell-wrapper` across updates; `td.textContent = …` destroys the wrapper, after which the table editor loses the cell (the cursor can't be placed).
- **Keep no state in the DOM.** The source text of a written cell (`=sum`) lives in a WeakMap and is valid only while the DOM shows exactly what we wrote. A data attribute on the `td` survives cutting the text and "resurrects" `=sum` in an empty cell.
- **Look for the `<strong>`/`<em>` wrapper by comparing with the current DOM text**, not with the source: on a repeated pass the DOM already holds the value. Otherwise the wrapper isn't found and gets destroyed. Nested markup (`***=sum***`) is written into the innermost element.
- **Leave a cell open in the editor alone** (it holds a nested CodeMirror, `.cm-editor`); its live text is read from `.cm-content`.
- **When a cell already shows the right value, write nothing.**

For digging into Obsidian internals its `app.js` is handy: extract the AppImage with `Obsidian-*.AppImage --appimage-extract 'resources/*'`, then `npx @electron/asar extract resources/obsidian.asar app` and `npx js-beautify app/app.js`.

## Releasing a version

1. Bump the version in `manifest.json`, add an entry to `versions.json` (`"0.2.0": "1.0.0"`), and do the same in `package.json`.
2. `npm run build`, check in Obsidian, `npm test`.
3. Publishing to the community store will need an English README (done), an `authorUrl` in `manifest.json`, and a GitHub release with `main.js`, `manifest.json`, `styles.css`.

## License

MIT.
