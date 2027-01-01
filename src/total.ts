/**
 * The core: detect `=sum` cells in a table grid and sum the duration column above them.
 * A grid is a plain array of rows (arrays of trimmed cell strings); `bodyStart` is the index
 * of the first data row (2 for source lines: header + separator, 1 for a rendered table).
 * Pure functions, no Obsidian dependency.
 */
import { DurationStyle, ParsedDuration, formatDuration, normalizeCell, parseDuration, styleFor } from "./duration";

export interface TotalOptions {
	/** Magic word that marks a total cell, e.g. `=sum`. */
	magic: string;
	/** Suffix turning the word into a grand total: `=sum all`. */
	allSuffix: string;
	/** Lowercased labels of total rows (Total, Subtotal, Итого…). Such rows bound a section sum. */
	labels: string[];
}

export const DEFAULT_OPTIONS: TotalOptions = {
	magic: "=sum",
	allSuffix: "all",
	labels: ["total", "subtotal", "итого", "всего"],
};

export type MagicKind = "section" | "all";

export interface SumResult {
	row: number;
	col: number;
	kind: MagicKind;
	minutes: number;
	/** Number of summed values. */
	count: number;
	/** Non-empty cells in the range that were not recognized as durations (typos like `45ь`). */
	skipped: string[];
	style: DurationStyle;
	/** Formatted total, e.g. `61h50m`. */
	text: string;
}

/** Does this normalized cell hold the magic word? `=sum` → section, `=sum all` → all. */
export function detectMagic(normalized: string, opts: TotalOptions): MagicKind | null {
	const s = normalizeCell(normalized).toLowerCase();
	const magic = normalizeCell(opts.magic).toLowerCase();
	const all = `${magic} ${normalizeCell(opts.allSuffix).toLowerCase()}`;
	if (!magic) return null;
	if (s === all) return "all";
	if (s === magic) return "section";
	return null;
}

function isLabelCell(normalized: string, opts: TotalOptions): boolean {
	const s = normalized.toLowerCase().replace(/[.!:\s]+$/, "");
	return opts.labels.some((l) => l.trim().toLowerCase() === s);
}

/**
 * Sum durations in column `col` from the row above `row` up to the first data row.
 *  - kind "section": stops at the previous total row (a `=sum` cell or a labelled row like `**Total** | 61h50m`).
 *  - kind "all":     skips total rows and sums every data row above (grand total over sections).
 */
export function sumColumnAbove(
	rows: string[][],
	row: number,
	col: number,
	kind: MagicKind,
	bodyStart: number,
	opts: TotalOptions
): SumResult {
	const values: ParsedDuration[] = [];
	const skipped: string[] = [];
	for (let r = row - 1; r >= bodyStart; r--) {
		const cell = normalizeCell(rows[r]?.[col] ?? "");
		if (!cell) continue;
		if (detectMagic(cell, opts)) {
			if (kind === "section") break;
			continue;
		}
		const labelled = (rows[r] ?? []).some((c, i) => i !== col && isLabelCell(normalizeCell(c), opts));
		if (labelled && parseDuration(cell)) {
			if (kind === "section") break;
			continue;
		}
		const parsed = parseDuration(cell);
		if (!parsed) {
			skipped.push(cell);
			continue;
		}
		values.push(parsed);
	}
	const minutes = values.reduce((acc, v) => acc + v.minutes, 0);
	const style = styleFor(values);
	return { row, col, kind, minutes, count: values.length, skipped, style, text: formatDuration(minutes, style) };
}

/** Every magic cell of the grid with its computed total. */
export function computeAll(rows: string[][], bodyStart: number, opts: TotalOptions): SumResult[] {
	const out: SumResult[] = [];
	const cols = Math.max(0, ...rows.map((r) => r.length));
	for (let r = bodyStart; r < rows.length; r++) {
		for (let c = 0; c < cols; c++) {
			const kind = detectMagic(rows[r]?.[c] ?? "", opts);
			if (kind) out.push(sumColumnAbove(rows, r, c, kind, bodyStart, opts));
		}
	}
	return out;
}
