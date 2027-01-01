# Table Total

Live totals for duration columns in Obsidian markdown tables — "like Excel, but in your notes".

| Task | Hours |
| --- | --- |
| Site database and file dumps | 3h40m |
| Weekly updates | 30m |
| **Total** | **=sum** |

The source holds `=sum` in the cell; the rendered table shows the sum of the column above. Type `2h` into another cell and the total updates on the fly.

- Understands `3h40m`, `2h`, `45m`, `1h05m`, `-5h`, `~170h`, `2d 8h 38m 9s`, `42m 43s`; everything else (`60+`, `69-95`, typos like `45ь`) is left alone and listed in the hover tooltip.
- Results follow the ledger style: `61h50m`, `62h` (no `00m`), `45m`; if any input has days or seconds — `5d 3h 35m 33s`.
- Bold and italic are preserved: `**=sum**` → **61h50m**, `*=sum*` → *61h50m*.
- When a note has to leave Obsidian with ready-made numbers, a single command replaces the words with values.

## Installation

Tested on Obsidian 1.12.7. The plugin is not in the community store yet; install it manually:

1. Create the folder `.obsidian/plugins/table-total/` in your vault.
2. Copy the three plugin files into it: `main.js`, `manifest.json`, `styles.css` (from a release or from the author — to build from source see [DEVELOPMENT.md](DEVELOPMENT.md)).
3. **Settings → Community plugins** → enable **Table Total**. If the plugin is not in the list, reload the app (`Ctrl+P` → "Reload app without saving").

Updating to a new version: replace the files and toggle the plugin off and on in the settings — no need to restart Obsidian.

## Usage

### Quick start

Put `=sum` into a cell below a column of values — in the total row or anywhere else:

```markdown
| Task           | Hours    |
| -------------- | -------- |
| Site DB dumps  | 3h40m    |
| Weekly updates | 30m      |
| **Total**      | **=sum** |
```

The rendered table shows `**4h10m**` instead of `**=sum**`. The value is live: as long as the word stays in the source, the total keeps recomputing itself.

### How the sum works

- `=sum` adds up everything **above in the same column**, up to the table header. Empty cells are skipped; values in other columns are ignored.
- A total row above stops the sum — just like SUBTOTAL in Excel. A total row is one with another `=sum` in that column, or a row with a label (`Total`, `Subtotal`, `Итого`, `Всего` — the list is configurable) and a value in the same column. This lets you keep sections in one table:

```markdown
| *April*   |              |
| Setup     | 3h40m        |
| **Total** | **=sum**     |
| *May*     |              |
| Fixes     | 1h           |
| **Total** | **=sum**     |
| **Grand** | **=sum all** |
```

The first `=sum` gives `3h40m` (April only), the second `1h` (May only), `=sum all` gives `4h40m` (April + May, total rows skipped).

- `=sum all` — grand total: total rows are skipped, every data row above is added.
- Negative values count: `**-5h**` ("Paid") is subtracted.

### Which values count

| Example | Understood as |
| --- | --- |
| `3h40m`, `1h05m`, `2h`, `45m` | hours and minutes |
| `90min`, `1.5h`, `1,5h` | minutes, fractional hours |
| `2d 8h 38m 9s`, `3h 29m 29s`, `42m 43s`, `5h 31s` | days/hours/minutes/seconds (time-tracker format) |
| `-5h`, `+1h` | sign is honored |
| `~170h`, `**170h**`, `*170h*`, `10h<br>` | wrappers and "approximately" are stripped |
| `60+`, `69-95`, `52790`, `3-4h`, `45ь`, `TBD` | **not** values — skipped |

Skipped non-empty cells are shown in the tooltip when you hover the total (`=sum: 23 values · skipped: 45ь`) and in the message of the replace command — a typo never eats the hours silently.

### Result format

- Hours/minutes: `61h50m`; whole hours `62h`; under an hour `45m`; `1h05m` with a leading zero; `0h` for an empty sum.
- If at least one value contains days or seconds — the long format with zero parts omitted: `5d 3h 35m 33s`, `42m 43s`, `5h 31s`.

### Reading view and Live Preview

In Reading view the values are always shown. In Live Preview (Obsidian 1.12+) the table is edited right in the rendered view: `=sum` turns into a value as soon as its cell is rendered, and editing any other cell recomputes the total immediately. While the cursor is inside the `=sum` cell itself, the cell shows the word — that is the cell's source text, visible only while editing.

### Replace words with values

When a note or table goes to a client (copying from Obsidian copies the source with `=sum`), use the commands from the palette (`Ctrl+P`):

- **Table Total: Replace =sum cells with values (table under cursor)** — the table the cursor is in.
- **Table Total: Replace =sum cells with values (whole note)** — all tables of the note.

The words are replaced with values, bold and italic are preserved, columns are aligned the way Advanced Tables does it. Each table is a single `Ctrl+Z` step. Hotkeys can be assigned in Settings → Hotkeys.

### Settings

Settings → Table Total:

| Setting | Default | What it does |
| --- | --- | --- |
| Magic word | `=sum` | the word in a total cell |
| Grand total suffix | `all` | `=sum all` — grand total across sections |
| Total row labels | `Total, Subtotal, Итого, Всего` | labels of rows that stop the sum |

Computed cells get the class `table-total-value` — they can be styled with a CSS snippet (by default the look is unchanged).

## Limitations

- Summing is strictly per column: hours sitting in a "Date" or "Period" column are not counted.
- In `d h m s` tables the plugin adds up the rounded rows, so the total may differ from a tracker's total by a few seconds (the tracker computes from unrounded data).
- Advanced Tables formulas (`<!-- TBLFM: ... -->`) are not connected to `=sum`: the plugin knows nothing about them.

## Troubleshooting

- **The plugin is not in the list** — reload the app: `Ctrl+P` → "Reload app without saving".
- **`=sum` does not turn into a value** — make sure the cell contains exactly the word from the settings and nothing else; in Live Preview move the cursor out of that cell.
- **The total is not what you expected** — hover the cell: the tooltip lists skipped values (typos). Check that the hours are in the same column.
- **A total cell looks stuck** — toggle the plugin off and on: the table is rendered anew.
- **Ctrl+R does nothing** — the reload command has no default hotkey in Obsidian 1.12; run it from the palette or assign a hotkey in Settings → Hotkeys.

## License

MIT.
