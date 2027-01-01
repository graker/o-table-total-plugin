// Runs the real ledger notes from the vault (read-only, in memory) through the
// source path and compares with the totals written by hand.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { planReplacements, summarize } from "../src/replace";
import { normalizeCell, parseDuration, unwrapEmphasis } from "../src/duration";
import { findAllTables, splitRow } from "../src/table";
import { DEFAULT_OPTIONS, detectMagic } from "../src/total";

const VAULT = process.env.TABLE_TOTAL_VAULT ?? "/home/graker/Documents/Obsidian/Notes";

function load(rel: string): string[] | null {
	const p = path.join(VAULT, rel);
	return fs.existsSync(p) ? fs.readFileSync(p, "utf8").split("\n") : null;
}

/** First row of the note with a total label and a non-empty value to the right of it (a duration unless `lenient`). */
function findTotalCell(lines: string[], lenient = false): { line: number; col: number; raw: string } | null {
	for (const t of findAllTables(lines)) {
		for (let i = t.start + 2; i <= t.end; i++) {
			const cells = splitRow(lines[i]);
			const labelIdx = cells.findIndex((c) => DEFAULT_OPTIONS.labels.includes(normalizeCell(c).toLowerCase()));
			if (labelIdx === -1) continue;
			for (let c = labelIdx + 1; c < cells.length; c++) {
				if (lenient ? cells[c] !== "" : parseDuration(normalizeCell(cells[c]))) return { line: i, col: c, raw: cells[c] };
			}
		}
	}
	return null;
}

/**
 * Find the row with a hand-written total label and replace its value with `=sum` (in memory),
 * then compute it back. A cell the author already turned into `=sum` is used as is.
 */
function recompute(lines: string[], lenient = false): { expected: string; got: string; skipped: string[] } | null {
	for (const t of findAllTables(lines)) {
		for (let i = t.start + 2; i <= t.end; i++) {
			const cells = splitRow(lines[i]);
			const labelIdx = cells.findIndex((c) => DEFAULT_OPTIONS.labels.includes(normalizeCell(c).toLowerCase()));
			if (labelIdx === -1) continue;
			let col = -1;
			for (let c = labelIdx + 1; c < cells.length; c++) {
				if (detectMagic(cells[c], DEFAULT_OPTIONS) || (lenient ? cells[c] !== "" : parseDuration(normalizeCell(cells[c])))) {
					col = c;
					break;
				}
			}
			if (col === -1) continue;
			const raw = cells[col];
			if (!detectMagic(raw, DEFAULT_OPTIONS)) {
				const { prefix, suffix } = unwrapEmphasis(raw);
				lines[i] = lines[i].replace(raw, `${prefix}=sum${suffix}`);
			}
			const plan = planReplacements(lines, DEFAULT_OPTIONS, i);
			assert.equal(plan.length, 1, "the total cell should be planned");
			const rep = plan[0];
			return { expected: raw, got: splitRow(rep.lines[i - rep.range.start])[col], skipped: summarize(plan).skipped };
		}
	}
	return null;
}

const FIXTURES: { file: string; expect: string; note?: string }[] = [
	{ file: "Netspark/Рабочие заметки/Atomic News.md", expect: "**61h50m**" },
	{ file: "Netspark/Клипзавод/Ledger.md", expect: "**55h45m**" },
	// the note says 47h15m, the column adds up to 39h45m
	{ file: "Netspark/ИТМО/Ledgers/ИТМО Ledger 03-04.2025.md", expect: "**39h45m**", note: "note says 47h15m" },
	// the note says 5d 3h 35m 33s; rows are rounded, so the column gives 28s
	{ file: "Органайзер/Time tracking/2026-05.md", expect: "**5d 3h 35m 28s**", note: "note says 5d 3h 35m 33s" },
	{ file: "Netspark/Рабочие заметки/Schmidt export.md", expect: "**36h30m**" },
];

for (const fixture of FIXTURES) {
	const lines = load(fixture.file);
	test(`fixture: ${fixture.file}${fixture.note ? ` (${fixture.note})` : ""}`, { skip: !lines }, () => {
		const r = recompute(lines!);
		assert.ok(r, "no total row found");
		assert.equal(r.got, fixture.expect);
		assert.deepEqual(r.skipped, []);
	});
}

// Messy tables: just report what the plugin computes, nothing to assert against.
for (const file of ["Netspark/ИТМО/ИТМО Ledger Active.md", "Netspark/Тракплатформа/Трак-платформа.md"]) {
	const lines = load(file);
	test(`report: ${file}`, { skip: !lines }, () => {
		const r = recompute(lines!, true);
		assert.ok(r);
		console.log(`    hand-written: ${r.expected}   computed: ${r.got}   skipped: ${JSON.stringify(r.skipped)}`);
	});
}
