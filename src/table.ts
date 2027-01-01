/**
 * Source-level markdown table helpers: detect tables, split rows into cells,
 * map cursor positions to cells, and re-render a table with aligned columns
 * (same style as the Advanced Tables plugin writes).
 * Pure functions, no Obsidian dependency.
 */

export interface TableRange {
	/** Index of the header line. */
	start: number;
	/** Index of the last row line. */
	end: number;
}

export interface CellRange {
	/** Char offset right after the opening pipe. */
	start: number;
	/** Char offset of the closing pipe. */
	end: number;
}

export type Align = "none" | "left" | "right" | "center";

/** Optional blockquote / list margin before the leading pipe, e.g. `> ` or `- `. */
const MARGIN_RE = /^(\s*(?:>\s*)*(?:[-*+]\s+|\d+\.\s+)?)(?=\|)/;

export function marginOf(line: string): string {
	const m = MARGIN_RE.exec(line);
	return m ? m[1] : "";
}

/** A table line is any line that starts (after an optional margin) with a pipe. */
export function isTableLine(line: string): boolean {
	return MARGIN_RE.test(line ?? "");
}

/** Split a row into trimmed, unescaped cell contents. The leading/trailing pipes are dropped. */
export function splitRow(line: string): string[] {
	let s = line.slice(marginOf(line).length).trim();
	if (s.startsWith("|")) s = s.slice(1);
	if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
	return splitUnescaped(s).map((c) => c.trim().replace(/\\\|/g, "|"));
}

function splitUnescaped(s: string): string[] {
	const out: string[] = [];
	let cur = "";
	for (let i = 0; i < s.length; i++) {
		const ch = s[i];
		if (ch === "\\" && i + 1 < s.length) {
			cur += ch + s[i + 1];
			i++;
			continue;
		}
		if (ch === "|") {
			out.push(cur);
			cur = "";
			continue;
		}
		cur += ch;
	}
	out.push(cur);
	return out;
}

/** Char ranges of every cell in a line (content between pipes, untrimmed). */
export function cellRanges(line: string): CellRange[] {
	const margin = marginOf(line);
	const s = line.slice(margin.length);
	const base = s.startsWith("|") ? margin.length + 1 : margin.length;
	const body = s.startsWith("|") ? s.slice(1) : s;
	const ranges: CellRange[] = [];
	let start = base;
	for (let i = 0; i < body.length; i++) {
		const ch = body[i];
		if (ch === "\\" && i + 1 < body.length) {
			i++;
			continue;
		}
		if (ch === "|") {
			ranges.push({ start, end: base + i });
			start = base + i + 1;
		}
	}
	const trimmed = body.trimEnd();
	if (trimmed.endsWith("|") && !trimmed.endsWith("\\|")) {
		// trailing pipe: the piece after it is not a cell
	} else {
		ranges.push({ start, end: base + body.length });
	}
	return ranges;
}

/** Column index of the cell at character `ch` of `line`. A pipe position belongs to the cell on its right. */
export function columnAt(line: string, ch: number): number {
	const ranges = cellRanges(line);
	if (!ranges.length) return 0;
	const idx = ranges.findIndex((r) => ch < r.end);
	return idx === -1 ? ranges.length - 1 : idx;
}

export function isSeparatorRow(line: string): boolean {
	if (!isTableLine(line)) return false;
	const cells = splitRow(line);
	return cells.length > 0 && cells.every((c) => /^:?-{1,}:?$/.test(c));
}

/** Alignment markers of a separator row. */
export function separatorAlign(separator: string[]): Align[] {
	return separator.map((c) => {
		const l = c.startsWith(":");
		const r = c.endsWith(":");
		return l && r ? "center" : l ? "left" : r ? "right" : "none";
	});
}

/** Find the table containing `line`, or null when the line is not inside a table. */
export function findTableAt(lines: string[], line: number): TableRange | null {
	if (line < 0 || line >= lines.length || !isTableLine(lines[line])) return null;
	let start = line;
	let end = line;
	while (start > 0 && isTableLine(lines[start - 1])) start--;
	while (end + 1 < lines.length && isTableLine(lines[end + 1])) end++;
	if (start + 1 <= end && isSeparatorRow(lines[start + 1])) return { start, end };
	return null;
}

/** All tables in a document. */
export function findAllTables(lines: string[]): TableRange[] {
	const out: TableRange[] = [];
	let i = 0;
	while (i < lines.length) {
		if (!isTableLine(lines[i])) {
			i++;
			continue;
		}
		let end = i;
		while (end + 1 < lines.length && isTableLine(lines[end + 1])) end++;
		if (i + 1 <= end && isSeparatorRow(lines[i + 1])) out.push({ start: i, end });
		i = end + 1;
	}
	return out;
}

function escapeCell(c: string): string {
	return c.replace(/(?<!\\)\|/g, "\\|");
}

/**
 * Re-render a table with aligned columns: `| cell | cell |`, every column padded to its
 * widest content (min 3, like Advanced Tables does). `rows` includes the header at index 0;
 * the separator is regenerated from `separator` (keeping `:---` / `---:` alignment).
 * Returns exactly `rows.length` lines.
 */
export function renderTable(rows: string[][], separator: string[], margin: string): string[] {
	const cols = Math.max(1, separator.length, ...rows.map((r) => r.length));
	const widths: number[] = new Array(cols).fill(3);
	for (const r of rows) {
		for (let i = 0; i < r.length; i++) widths[i] = Math.max(widths[i], escapeCell(r[i] ?? "").length);
	}
	const align = separatorAlign(separator);
	const pad = (cells: string[]) =>
		margin + "| " + Array.from({ length: cols }, (_, i) => escapeCell(cells[i] ?? "").padEnd(widths[i])).join(" | ") + " |";
	const sep = Array.from({ length: cols }, (_, i) => {
		let s = "-".repeat(widths[i]);
		if (align[i] === "left" || align[i] === "center") s = ":" + s.slice(1);
		if (align[i] === "right" || align[i] === "center") s = s.slice(0, -1) + ":";
		return s;
	});
	return rows.map((r, i) => (i === 1 ? margin + "| " + sep.join(" | ") + " |" : pad(r)));
}
