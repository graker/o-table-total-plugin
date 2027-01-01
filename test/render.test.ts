// Rendered path on a real DOM (happy-dom), mirroring how Obsidian 1.12 renders Live Preview tables:
// a <table class="table-editor"> whose cells each hold a div.table-cell-wrapper, rendered one cell
// at a time with a post-processor call, plus an in-cell editor (div.table-cell-wrapper > .cm-editor)
// appended to the td while the cell is being edited. Regression test for the "cut =sum" scenario.
import test from "node:test";
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { DEFAULT_OPTIONS } from "../src/total";
import { cellTarget, cellText, collectTables, renderCellWrapper, renderContainer } from "../src/render";

const window = new Window();
const document = window.document;

type Cell = { td: HTMLElement; wrapper: HTMLElement };

/** Build a Live Preview table the way Obsidian does: header in <thead>, every cell wrapped. */
function lpTable(grid: string[][]): { table: HTMLTableElement; cells: Cell[][] } {
	const table = document.createElement("table");
	table.className = "table-editor";
	const cells: Cell[][] = [];
	grid.forEach((row, r) => {
		const tr = document.createElement("tr");
		(r === 0 ? table.createTHead() : table.createTBody()).appendChild(tr);
		cells.push(
			row.map((text) => {
				const td = document.createElement(r === 0 ? "th" : "td");
				const wrapper = document.createElement("div");
				wrapper.className = "table-cell-wrapper";
				wrapper.innerHTML = renderCellHtml(text);
				td.appendChild(wrapper);
				tr.appendChild(td);
				return { td, wrapper };
			})
		);
	});
	return { table, cells };
}

function renderCellHtml(text: string): string {
	if (text === "") return "<br>";
	// the way Obsidian's markdown renderer emits emphasis in a cell
	let m: RegExpExecArray | null;
	if ((m = /^\*\*\*(.+)\*\*\*$/.exec(text))) return `<strong><em>${m[1]}</em></strong>`;
	if ((m = /^\*\*(.+)\*\*$/.exec(text))) return `<strong>${m[1]}</strong>`;
	if ((m = /^\*(.+)\*$/.exec(text))) return `<em>${m[1]}</em>`;
	return text;
}

/** Obsidian's render(): post-processors run cell by cell, in document order. */
function lpRender(table: HTMLTableElement): void {
	for (const row of Array.from(table.rows)) {
		for (const td of Array.from(row.children)) {
			renderCellWrapper(cellTarget(td as unknown as HTMLElement) as unknown as HTMLElement, DEFAULT_OPTIONS);
		}
	}
}

/** Obsidian's editTableCell(): a second wrapper with a nested editor is appended, the rendered one hidden. */
function openEditor(cell: Cell, text: string): HTMLElement {
	const editor = document.createElement("div");
	editor.className = "table-cell-wrapper";
	editor.innerHTML = `<div class="cm-editor"><div class="cm-content">${text}</div></div>`;
	cell.wrapper.style.display = "none";
	cell.td.appendChild(editor);
	return editor;
}

/** Obsidian's destroyTableCell(): the editor goes away, the cell is rendered again from its text. */
function closeEditor(cell: Cell, editor: HTMLElement, text: string, opts = DEFAULT_OPTIONS): void {
	editor.remove();
	cell.wrapper.style.display = "";
	cell.wrapper.innerHTML = renderCellHtml(text);
	if (text) renderCellWrapper(cell.wrapper, opts);
}

function type(editor: HTMLElement, text: string): void {
	(editor.querySelector(".cm-content") as HTMLElement).textContent = text;
}

function wrappers(table: HTMLTableElement): number[] {
	return Array.from(table.rows).flatMap((row) =>
		Array.from(row.children).map((td) => td.querySelectorAll(":scope > .table-cell-wrapper").length)
	);
}

test("Live Preview: a cell post-processor writes the total into the cell wrapper, structure intact", () => {
	const { table, cells } = lpTable([
		["Задача", "Часы"],
		["Дампы", "3h40m"],
		["Weekly", "30m"],
		["**Total**", "**=sum**"],
	]);
	lpRender(table);
	const total = cells[3][1];
	assert.equal(total.wrapper.textContent, "4h10m");
	assert.equal(total.wrapper.innerHTML, "<strong>4h10m</strong>");
	assert.equal(total.wrapper.parentElement, total.td);
	assert.equal(total.td.children.length, 1);
	assert.ok(total.wrapper.classList.contains("table-total-value"));
	assert.equal(cellText(total.td), "=sum");
});

test("Live Preview: cut =sum out of a cell, paste it into another — the old cell is empty and intact", () => {
	const { table, cells } = lpTable([
		["Задача", "Часы"],
		["Дампы", "3h40m"],
		["Weekly", "30m"],
		["", "**=sum**"],
		["", ""],
	]);
	lpRender(table);
	const a = cells[3][1];
	const b = cells[4][1];
	assert.equal(a.wrapper.textContent, "4h10m");

	// click into the total cell: the raw word shows in the cell editor
	let editor = openEditor(a, "=sum");
	// Ctrl+X: the cell text becomes empty, the live pass must not resurrect anything
	type(editor, "");
	renderContainer(table, DEFAULT_OPTIONS);
	closeEditor(a, editor, "");
	assert.equal(a.wrapper.textContent, "");
	assert.equal(cellText(a.td), "");
	assert.equal(a.td.children.length, 1);
	assert.equal(a.wrapper.parentElement, a.td);

	// paste into the cell below
	editor = openEditor(b, "=sum");
	type(editor, "=sum");
	renderContainer(table, DEFAULT_OPTIONS);
	assert.equal(b.wrapper.textContent, "", "a cell open in the editor is not written to");
	closeEditor(b, editor, "=sum");
	assert.equal(b.wrapper.textContent, "4h10m");
	assert.equal(a.wrapper.textContent, "");
	assert.deepEqual(wrappers(table), [1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
});

test("Live Preview: typing in another cell updates the total live, the edited cell is left alone", () => {
	const { table, cells } = lpTable([
		["Задача", "Часы"],
		["Дампы", "3h40m"],
		["Weekly", "30m"],
		["**Total**", "**=sum**"],
	]);
	lpRender(table);
	const weekly = cells[2][1];
	const total = cells[3][1];
	const editor = openEditor(weekly, "30m");
	type(editor, "1h");
	renderContainer(table, DEFAULT_OPTIONS);
	assert.equal(total.wrapper.textContent, "4h40m");
	assert.equal(editor.querySelectorAll(".cm-content")[0].textContent, "1h");
	assert.equal(cellText(weekly.td), "1h", "the live editor text is what the column sees");
	closeEditor(weekly, editor, "1h");
	assert.equal(total.wrapper.textContent, "4h40m");
});

test("Live Preview: stacked =sum cells without labels bound each other", () => {
	const { table, cells } = lpTable([
		["Задача", "Часы"],
		["a", "1h"],
		["", "**=sum**"],
		["b", "2h"],
		["", "**=sum**"],
	]);
	lpRender(table);
	assert.equal(cells[2][1].wrapper.textContent, "1h");
	assert.equal(cells[4][1].wrapper.textContent, "2h");
	// whole-table passes (live update, settings change) keep treating the upper total as a boundary
	renderContainer(table, DEFAULT_OPTIONS);
	assert.equal(cells[4][1].wrapper.textContent, "2h");
	renderContainer(table, DEFAULT_OPTIONS);
	assert.equal(cells[4][1].wrapper.textContent, "2h", "the source text survives repeated passes");
	assert.equal(cellText(cells[2][1].td), "=sum");
	const withGoal: string[][] = [
		["Задача", "Часы"],
		["a", "1h"],
		["", "**=sum**"],
		["b", "2h"],
		["", "**=sum all**"],
	];
	const second = lpTable(withGoal);
	lpRender(second.table);
	assert.equal(second.cells[4][1].wrapper.textContent, "3h");
});

test("Live Preview: changed settings recompute already rendered cells without any DOM state", () => {
	const { table, cells } = lpTable([
		["Задача", "Часы"],
		["a", "1h"],
		["**Итого**", "**1h**"],
		["b", "2h"],
		["", "**=sum**"],
	]);
	lpRender(table);
	const total = cells[4][1];
	assert.equal(total.wrapper.textContent, "2h");
	assert.equal(total.td.attributes.length, 0, "nothing is stored on the td");
	assert.equal(total.wrapper.getAttribute("data-table-total-src"), null);
	renderContainer(table, { ...DEFAULT_OPTIONS, labels: [] });
	assert.equal(total.wrapper.textContent, "4h");
	renderContainer(table, DEFAULT_OPTIONS);
	assert.equal(total.wrapper.textContent, "2h");
});

test("Live Preview: bold, italic and bold-italic =sum keep their emphasis through repeated passes", () => {
	const { table, cells } = lpTable([
		["Задача", "Жирный", "Курсив", "Оба", "Простой"],
		["Дампы", "3h40m", "3h40m", "3h40m", "3h40m"],
		["Weekly", "30m", "30m", "30m", "30m"],
		["", "**=sum**", "*=sum*", "***=sum***", "=sum"],
	]);
	lpRender(table);
	assert.equal(cells[3][1].wrapper.innerHTML, "<strong>4h10m</strong>");
	assert.equal(cells[3][2].wrapper.innerHTML, "<em>4h10m</em>");
	assert.equal(cells[3][3].wrapper.innerHTML, "<strong><em>4h10m</em></strong>");
	assert.equal(cells[3][4].wrapper.innerHTML, "4h10m");
	// the live pass of the editor extension runs after every change and must not strip the wrappers
	renderContainer(table, DEFAULT_OPTIONS);
	renderContainer(table, DEFAULT_OPTIONS);
	assert.equal(cells[3][1].wrapper.innerHTML, "<strong>4h10m</strong>");
	assert.equal(cells[3][2].wrapper.innerHTML, "<em>4h10m</em>");
	assert.equal(cells[3][3].wrapper.innerHTML, "<strong><em>4h10m</em></strong>");
	assert.equal(cells[3][4].wrapper.innerHTML, "4h10m");
	assert.equal(cellText(cells[3][1].td), "=sum");
	// a changed value is written into the existing emphasis element
	cells[1][1].wrapper.textContent = "1h";
	renderContainer(table, DEFAULT_OPTIONS);
	assert.equal(cells[3][1].wrapper.innerHTML, "<strong>1h30m</strong>");
});

test("Reading view: plain tables are processed whole", () => {
	const section = document.createElement("div");
	section.innerHTML = `<table><thead><tr><th>Задача</th><th>Часы</th></tr></thead><tbody>
		<tr><td>Дампы</td><td><strong>3h40m</strong></td></tr>
		<tr><td>Weekly</td><td>30m</td></tr>
		<tr><td><strong>Total</strong></td><td><strong>=sum</strong></td></tr>
		<tr><td>Plain</td><td>=sum</td></tr>
	</tbody></table>`;
	const tables = collectTables(section as unknown as HTMLElement);
	assert.equal(tables.length, 1);
	assert.equal(renderContainer(section as unknown as HTMLElement, DEFAULT_OPTIONS), 2);
	const rows = Array.from(tables[0].rows);
	assert.equal((rows[3].children[1] as HTMLElement).innerHTML, "<strong>4h10m</strong>");
	assert.equal((rows[4].children[1] as HTMLElement).textContent, "0h", "the static total above is a boundary");
});
