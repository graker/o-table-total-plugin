import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_OPTIONS, computeAll, detectMagic, sumColumnAbove } from "../src/total";
import { planReplacements, summarize } from "../src/replace";
import { describeResult } from "../src/render";

test("detectMagic", () => {
	assert.equal(detectMagic("=sum", DEFAULT_OPTIONS), "section");
	assert.equal(detectMagic("**=sum**", DEFAULT_OPTIONS), "section");
	assert.equal(detectMagic("=SUM ALL", DEFAULT_OPTIONS), "all");
	assert.equal(detectMagic("=sum all", DEFAULT_OPTIONS), "all");
	assert.equal(detectMagic("=sumx", DEFAULT_OPTIONS), null);
	assert.equal(detectMagic("61h50m", DEFAULT_OPTIONS), null);
});

const LEDGER = [
	["Задача", "", "Часы", "", ""],
	["---", "---", "---", "---", "---"],
	["Дампы БД", "", "3h40m", "", ""],
	["Weekly updates", "", "30m", "", ""],
	["", "", "", "", ""],
	["", "**Total**", "**=sum**", "", ""],
	["", "**Goal**", "**60h**", "", ""],
];

test("computeAll sums the column above up to the header", () => {
	const results = computeAll(LEDGER, 2, DEFAULT_OPTIONS);
	assert.equal(results.length, 1);
	assert.deepEqual(
		{ row: results[0].row, col: results[0].col, text: results[0].text, count: results[0].count, skipped: results[0].skipped },
		{ row: 5, col: 2, text: "4h10m", count: 2, skipped: [] }
	);
});

test("section vs grand total over sections", () => {
	const grid = [
		["Задача", "", "Время", ""],
		["---", "---", "---", "---"],
		["*Апрель*", "", "", ""],
		["Оплачено", "", "**-5h**", ""],
		["Установка", "пока", "3h40m", ""],
		["Замена", "", "1h10m", ""],
		["", "**Итого**", "**=sum**", ""],
		["*Май*", "", "-5h", ""],
		["Изучение", "", "1h", ""],
		["", "**Итого**", "**=sum**", ""],
		["", "**Grand**", "**=sum all**", ""],
	];
	const results = computeAll(grid, 2, DEFAULT_OPTIONS);
	assert.deepEqual(
		results.map((r) => [r.row, r.text, r.count]),
		[
			[6, "-10m", 3],
			[9, "-4h", 2],
			[10, "-4h10m", 5],
		]
	);
});

test("a static labelled total row bounds a section sum; unknown cells are reported", () => {
	const grid = [
		["Задача", "Часы"],
		["---", "---"],
		["a", "1h"],
		["**Итого**", "**1h**"],
		["b", "2h"],
		["c", "45ь"],
		["d", "60+"],
		["", "=sum"],
	];
	const res = sumColumnAbove(grid, 7, 1, "section", 2, DEFAULT_OPTIONS);
	assert.equal(res.text, "2h");
	assert.equal(res.count, 1);
	assert.deepEqual(res.skipped, ["60+", "45ь"]);
	assert.match(describeResult(res, DEFAULT_OPTIONS), /skipped: 60\+, 45ь/);
});

test("dhms style is chosen when any value has days or seconds", () => {
	const grid = [
		["Segment", "Duration"],
		["---", "---"],
		["Контент", "2h 52m 44s"],
		["DevOps", "2h 44m 25s"],
		["**Total**", "**=sum**"],
	];
	const [res] = computeAll(grid, 2, DEFAULT_OPTIONS);
	assert.equal(res.text, "5h 37m 9s");
	assert.equal(res.style, "dhms");
});

test("planReplacements writes values, keeps bold and realigns the table without changing line count", () => {
	const lines = [
		"Text",
		"| Задача | | Часы |",
		"| --- | --- | --- |",
		"| Дампы | | 3h40m |",
		"| Weekly | | 30m |",
		"| | **Total** | **=sum** |",
		"| | **Goal** | **60h** |",
	];
	const plan = planReplacements(lines, DEFAULT_OPTIONS);
	assert.equal(plan.length, 1);
	const rep = plan[0];
	assert.equal(rep.lines.length, rep.range.end - rep.range.start + 1);
	assert.equal(rep.cells, 1);
	assert.deepEqual(rep.first, { row: 4, col: 2 });
	assert.deepEqual(rep.lines, [
		"| Задача |           | Часы      |",
		"| ------ | --------- | --------- |",
		"| Дампы  |           | 3h40m     |",
		"| Weekly |           | 30m       |",
		"|        | **Total** | **4h10m** |",
		"|        | **Goal**  | **60h**   |",
	]);
	assert.deepEqual(summarize(plan), { tables: 1, cells: 1, skipped: [] });
	// only the table under the cursor
	assert.equal(planReplacements(lines, DEFAULT_OPTIONS, 0).length, 0);
	assert.equal(planReplacements(lines, DEFAULT_OPTIONS, 2).length, 1);
});

function split(line: string): string[] {
	return line
		.trim()
		.replace(/^\|/, "")
		.replace(/\|$/, "")
		.split("|")
		.map((c) => c.trim());
}

test("planReplacements computes every total from the original rows (upper replacement does not leak into lower)", () => {
	const lines = [
		"| Задача | Время |",
		"| --- | --- |",
		"| a | 1h |",
		"| **Итого 1** | **=sum** |",
		"| b | 2h |",
		"| **Итого 2** | **=sum** |",
	];
	const plan = planReplacements(lines, DEFAULT_OPTIONS);
	const texts = plan[0].lines.map(split).filter((cells) => cells[0].includes("Итого")).map((c) => c[1]);
	assert.deepEqual(texts, ["**1h**", "**2h**"]);
});
