/**
 * Source path: plan the replacement of `=sum` cells with their computed values
 * (used by the "Replace … with values" commands). Lines are not modified here.
 */
import { unwrapEmphasis } from "./duration";
import { TableRange, findAllTables, findTableAt, marginOf, renderTable, splitRow } from "./table";
import { TotalOptions, computeAll } from "./total";

export interface Replacement {
	range: TableRange;
	/** New lines for the range, one per line of the range. */
	lines: string[];
	/** Number of `=sum` cells replaced in this table. */
	cells: number;
	/** Grid position (relative to the table) of the first replaced cell, to put the cursor there. */
	first: { row: number; col: number };
	skipped: string[];
}

export interface ReplaceReport {
	tables: number;
	cells: number;
	skipped: string[];
}

/** Plan replacements for the table under `onlyLine`, or for every table of the note. */
export function planReplacements(lines: string[], opts: TotalOptions, onlyLine?: number): Replacement[] {
	let ranges: TableRange[];
	if (onlyLine === undefined) {
		ranges = findAllTables(lines);
	} else {
		const t = findTableAt(lines, onlyLine);
		ranges = t ? [t] : [];
	}
	const out: Replacement[] = [];
	for (const range of ranges) {
		const rows = lines.slice(range.start, range.end + 1).map(splitRow);
		const results = computeAll(rows, 2, opts);
		if (!results.length) continue;
		// All totals are computed from the original rows before anything is written,
		// so that replacing an upper `=sum` does not change the lower ones.
		for (const res of results) {
			const { prefix, suffix } = unwrapEmphasis(rows[res.row][res.col]);
			rows[res.row][res.col] = `${prefix}${res.text}${suffix}`;
		}
		out.push({
			range,
			lines: renderTable(rows, rows[1], marginOf(lines[range.start])),
			cells: results.length,
			first: { row: results[0].row, col: results[0].col },
			skipped: results.flatMap((r) => r.skipped),
		});
	}
	return out;
}

export function summarize(replacements: Replacement[]): ReplaceReport {
	return {
		tables: replacements.length,
		cells: replacements.reduce((n, r) => n + r.cells, 0),
		skipped: replacements.flatMap((r) => r.skipped),
	};
}
