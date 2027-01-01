/**
 * Rendered path: replace `=sum` cells with their computed values in an already rendered table.
 *
 * Two ways a table reaches us:
 *  - as a whole table — Reading view, embeds, and the Live Preview pass of the editor extension;
 *  - one cell at a time — Obsidian's Live Preview table editor renders every cell into
 *    `td > div.table-cell-wrapper` and calls markdown post-processors with that wrapper.
 *
 * Obsidian keeps those wrappers alive across its updates, so only the wrapper is ever written to
 * (never the `td` itself, which would destroy the wrapper) and nothing is stored in the DOM:
 * the source text of a written cell lives in WeakMaps, valid as long as the DOM still shows what
 * we wrote. Structural types keep this testable without Obsidian.
 */
import { normalizeCell } from "./duration";
import { SumResult, TotalOptions, computeAll, detectMagic, sumColumnAbove } from "./total";

export interface ElementLike {
	readonly tagName: string;
	textContent: string | null;
	readonly children: ArrayLike<ElementLike>;
	readonly classList: { add(className: string): void; contains(className: string): boolean };
	querySelector(selector: string): ElementLike | null;
	querySelectorAll(selector: string): ArrayLike<ElementLike>;
	closest(selector: string): ElementLike | null;
	setAttribute(name: string, value: string): void;
}

export interface TableLike extends ElementLike {
	readonly rows: ArrayLike<{ readonly children: ArrayLike<ElementLike> }>;
}

const WRAPPER_CLASS = "table-cell-wrapper";
const EMPHASIS = "strong, em, b, i, del";

/** Value we wrote into a target, and the raw cell text it replaced (`=sum`). */
const written = new WeakMap<ElementLike, string>();
const raw = new WeakMap<ElementLike, string>();

function isTag(el: ElementLike | null, tag: string): el is ElementLike {
	return !!el && el.tagName.toLowerCase() === tag;
}

/** The wrapper Obsidian's Live Preview table editor puts inside every cell; the cell itself otherwise. */
export function cellTarget(td: ElementLike): ElementLike {
	for (const child of Array.from(td.children)) {
		if (child.classList.contains(WRAPPER_CLASS)) return child;
	}
	return td;
}

/** A cell currently open in the Live Preview cell editor (it holds a nested CodeMirror). */
function isEditing(td: ElementLike): boolean {
	return td.querySelector(".cm-editor") !== null;
}

/** Current text of a cell: the live editor text while it is edited, the source `=sum` for cells we rendered. */
export function cellText(td: ElementLike): string {
	const live = td.querySelector(".cm-content");
	if (live) return live.textContent ?? "";
	const target = cellTarget(td);
	const value = written.get(target);
	if (value !== undefined && value === (target.textContent ?? "")) return raw.get(target) ?? "";
	return target.textContent ?? "";
}

/** Drop the stored source when the target no longer shows what we wrote (Obsidian re-rendered it). */
function forget(target: ElementLike): void {
	if (written.get(target) !== (target.textContent ?? "")) {
		written.delete(target);
		raw.delete(target);
	}
}

/** The innermost emphasis element wrapping the whole cell content (handles `***=sum***` nesting). */
function wholeEmphasis(target: ElementLike, current: string): ElementLike | null {
	let el = target.querySelector(EMPHASIS);
	if (!el) return null;
	while (Array.from(el.children).length === 1 && isEmphasis(el.children[0])) el = el.children[0];
	return normalizeCell(el.textContent ?? "") === normalizeCell(current) ? el : null;
}

function isEmphasis(el: ElementLike): boolean {
	return ["strong", "em", "b", "i", "del"].includes(el.tagName.toLowerCase());
}

function writeCell(td: ElementLike, res: SumResult, opts: TotalOptions): boolean {
	if (isEditing(td)) return false;
	const target = cellTarget(td);
	// when the cell already shows our previous output, keep its source text rather than the output
	const current = target.textContent ?? "";
	const source = written.get(target) === current ? (raw.get(target) ?? "") : current;
	if (current === res.text) return true;
	// keep the emphasis of the magic word: `**=sum**` → `<strong>61h50m</strong>`; compare with what the
	// DOM shows now — on a repeated pass the wrapper already holds our value, not the source word
	const whole = wholeEmphasis(target, current);
	(whole ?? target).textContent = res.text;
	written.set(target, target.textContent ?? "");
	raw.set(target, source);
	target.classList.add("table-total-value");
	target.setAttribute("title", describeResult(res, opts));
	return true;
}

function rowsOf(table: TableLike): ElementLike[][] {
	return Array.from(table.rows).map((r) => Array.from(r.children));
}

function positionOf(table: TableLike, cell: ElementLike): { row: number; col: number } | null {
	const rows = rowsOf(table);
	for (let r = 0; r < rows.length; r++) {
		const c = rows[r].indexOf(cell);
		if (c !== -1) return { row: r, col: c };
	}
	return null;
}

/** Human-readable hint for the hover tooltip of a computed cell. */
export function describeResult(res: SumResult, opts: TotalOptions): string {
	const word = res.kind === "all" ? `${opts.magic} ${opts.allSuffix}` : opts.magic;
	let s = `${word}: ${res.count} value${res.count === 1 ? "" : "s"}`;
	if (res.skipped.length) s += ` · skipped: ${res.skipped.join(", ")}`;
	return s;
}

/**
 * Live Preview table editor: `el` is the wrapper of one freshly rendered cell. Only that cell is
 * written; the cells above (the only ones a sum depends on) are already rendered at this point.
 */
export function renderCellWrapper(el: ElementLike, opts: TotalOptions): number {
	const td = el.closest("td, th");
	if (!td) return 0;
	const table = td.closest("table") as TableLike | null;
	if (!table || cellTarget(td) !== el) return 0;
	forget(el);
	const pos = positionOf(table, td);
	if (!pos) return 0;
	const kind = detectMagic(el.textContent ?? "", opts);
	if (!kind) return 0;
	const grid = rowsOf(table)
		.slice(0, pos.row + 1)
		.map((row) => row.map(cellText));
	const res = sumColumnAbove(grid, pos.row, pos.col, kind, 1, opts);
	return writeCell(td, res, opts) ? 1 : 0;
}

/** A whole rendered table: every `=sum` cell is computed and written. Cells being edited are left alone. */
export function renderTableEl(table: TableLike, opts: TotalOptions): number {
	const cells = rowsOf(table);
	if (cells.length < 2) return 0;
	const grid = cells.map((row) => row.map(cellText));
	const results = computeAll(grid, 1, opts);
	let n = 0;
	for (const res of results) {
		const td = cells[res.row][res.col];
		if (td && writeCell(td, res, opts)) n++;
	}
	return n;
}

export function collectTables(el: ElementLike): TableLike[] {
	const tables: TableLike[] = [];
	if (isTag(el, "table")) tables.push(el as TableLike);
	for (const t of Array.from(el.querySelectorAll("table"))) {
		if (isTag(t, "table")) tables.push(t as TableLike);
	}
	return tables;
}

export function renderContainer(el: ElementLike, opts: TotalOptions): number {
	let n = 0;
	for (const t of collectTables(el)) n += renderTableEl(t, opts);
	return n;
}
