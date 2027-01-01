import test from "node:test";
import assert from "node:assert/strict";
import { cellRanges, columnAt, findAllTables, findTableAt, isSeparatorRow, isTableLine, renderTable, splitRow } from "../src/table";

const NOTE = [
	"Intro text",
	"",
	"| Задача | **Дата** | Время |",
	"| ------ | -------- | ----- |",
	"| Один   | 01.01    | 3h40m |",
	"| Два    | 02.01    | 45m   |",
	"",
	"Middle text",
	"",
	"| a | b |",
	"| --- | --- |",
	"| 1 | 2 |",
	"| escaped \\| pipe | **=sum** |",
	"",
];

test("isTableLine / isSeparatorRow", () => {
	assert.equal(isTableLine("| a | b |"), true);
	assert.equal(isTableLine("  | a |"), true);
	assert.equal(isTableLine("> | a |"), true);
	assert.equal(isTableLine("plain text | with pipe"), false);
	assert.equal(isTableLine(""), false);
	assert.equal(isSeparatorRow("| --- | :---: |"), true);
	assert.equal(isSeparatorRow("| --- | abc |"), false);
	assert.equal(isSeparatorRow("plain"), false);
});

test("splitRow trims, drops outer pipes, unescapes pipes", () => {
	assert.deepEqual(splitRow("| a | b  |"), ["a", "b"]);
	assert.deepEqual(splitRow("|   |"), [""]);
	assert.deepEqual(splitRow("| a | b"), ["a", "b"]);
	assert.deepEqual(splitRow("| escaped \\| pipe | x |"), ["escaped | pipe", "x"]);
	assert.deepEqual(splitRow("| Задача | **Дата** | Время |"), ["Задача", "**Дата**", "Время"]);
});

test("cellRanges / columnAt: a pipe position belongs to the cell on its right", () => {
	const line = "| a | bbb |";
	assert.deepEqual(cellRanges(line), [
		{ start: 1, end: 4 },
		{ start: 5, end: 10 },
	]);
	assert.deepEqual(cellRanges("| a | bbb"), [
		{ start: 1, end: 4 },
		{ start: 5, end: 9 },
	]);
	assert.equal(columnAt(line, 0), 0);
	assert.equal(columnAt(line, 2), 0);
	assert.equal(columnAt(line, 4), 1);
	assert.equal(columnAt(line, 7), 1);
	assert.equal(columnAt(line, 999), 1);
});

test("findTableAt / findAllTables", () => {
	assert.deepEqual(findTableAt(NOTE, 4), { start: 2, end: 5 });
	assert.deepEqual(findTableAt(NOTE, 2), { start: 2, end: 5 });
	assert.deepEqual(findTableAt(NOTE, 5), { start: 2, end: 5 });
	assert.equal(findTableAt(NOTE, 1), null);
	assert.equal(findTableAt(NOTE, 7), null);
	assert.deepEqual(findTableAt(NOTE, 12), { start: 9, end: 12 });
	assert.deepEqual(findAllTables(NOTE), [
		{ start: 2, end: 5 },
		{ start: 9, end: 12 },
	]);
	// a block of pipe lines without a separator is not a table
	const notTable = ["| a | b |", "| c | d |"];
	assert.equal(findTableAt(notTable, 0), null);
	assert.deepEqual(findAllTables(notTable), []);
});

test("renderTable aligns like Advanced Tables and keeps alignment markers", () => {
	const rows = [
		["Задача", "**Дата**", "Время"],
		["---", ":---:", "---"],
		["Один", "01.01", "3h40m"],
		["Два", "02.01", "45m"],
	];
	const out = renderTable(rows, rows[1], "");
	assert.deepEqual(out, [
		"| Задача | **Дата** | Время |",
		"| ------ | :------: | ----- |",
		"| Один   | 01.01    | 3h40m |",
		"| Два    | 02.01    | 45m   |",
	]);
	// empty columns get at least three dashes; margins are preserved; escaped pipes survive
	const out2 = renderTable([["a", "b \\| c"], ["---", "---"], ["", ""]], ["---", "---"], "> ");
	assert.deepEqual(out2, [
		"> | a   | b \\| c |",
		"> | --- | ------ |",
		"> |     |        |",
	]);
	// rows with fewer cells than the header are padded
	const out3 = renderTable([["h1", "h2", "h3"], ["---", "---", "---"], ["x"]], ["---", "---", "---"], "");
	assert.equal(out3[2], "| x   |     |     |");
});
