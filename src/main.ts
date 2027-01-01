import { Editor, MarkdownView, Notice, Plugin } from "obsidian";
import { cellRanges, findTableAt } from "./table";
import { TotalOptions } from "./total";
import { planReplacements, summarize } from "./replace";
import { ElementLike, collectTables, renderCellWrapper, renderContainer, renderTableEl } from "./render";
import { tableTotalExtension } from "./lp";
import { DEFAULT_SETTINGS, TableTotalSettingTab, TableTotalSettings, parseLabels } from "./settings";

export default class TableTotalPlugin extends Plugin {
	settings!: TableTotalSettings;

	async onload() {
		await this.loadSettings();

		// Called with whole rendered tables (Reading view, embeds) and with every cell of a
		// Live Preview table (Obsidian renders those one cell at a time).
		this.registerMarkdownPostProcessor((el) => {
			try {
				const node = el as unknown as ElementLike;
				const opts = this.opts();
				const tables = collectTables(node);
				if (tables.length) {
					for (const t of tables) renderTableEl(t, opts);
				} else {
					renderCellWrapper(node, opts);
				}
			} catch (e) {
				console.debug("Table Total: render failed", e);
			}
		});

		// Live Preview: recompute the editor's tables after changes.
		this.registerEditorExtension(tableTotalExtension(() => this.opts()));

		this.addCommand({
			id: "replace-in-table",
			name: "Replace =sum cells with values (table under cursor)",
			editorCallback: (editor) => this.replace(editor, true),
		});

		this.addCommand({
			id: "replace-in-note",
			name: "Replace =sum cells with values (whole note)",
			editorCallback: (editor) => this.replace(editor, false),
		});

		this.addSettingTab(new TableTotalSettingTab(this.app, this));
	}

	opts(): TotalOptions {
		return {
			magic: this.settings.magicWord,
			allSuffix: this.settings.allSuffix,
			labels: parseLabels(this.settings.labels),
		};
	}

	private replace(editor: Editor, onlyTable: boolean) {
		const magic = this.settings.magicWord;
		const lines = editor.getValue().split("\n");
		const cursor = editor.getCursor();
		const plan = planReplacements(lines, this.opts(), onlyTable ? cursor.line : undefined);

		if (!plan.length) {
			if (onlyTable && !findTableAt(lines, cursor.line)) {
				new Notice(`Table Total: the cursor is not in a table`);
			} else {
				new Notice(`Table Total: no ${magic} cells ${onlyTable ? "in this table" : "in this note"}`);
			}
			return;
		}

		// Bottom-up, so that ranges above stay valid even if line counts ever change.
		for (const rep of [...plan].reverse()) {
			editor.replaceRange(
				rep.lines.join("\n"),
				{ line: rep.range.start, ch: 0 },
				{ line: rep.range.end, ch: editor.getLine(rep.range.end).length }
			);
		}

		// Put the cursor back into the first replaced cell.
		const first = plan[0];
		const line = first.range.start + first.first.row;
		const ranges = cellRanges(editor.getLine(line));
		const ch = ranges[first.first.col] ? Math.max(0, ranges[first.first.col].end - 1) : 0;
		editor.setCursor({ line, ch });
		editor.scrollIntoView({ from: { line, ch }, to: { line, ch } }, true);

		const report = summarize(plan);
		let msg = `Table Total: ${report.cells} cell${report.cells === 1 ? "" : "s"} replaced in ${report.tables} table${report.tables === 1 ? "" : "s"}`;
		if (report.skipped.length) msg += ` · skipped: ${report.skipped.join(", ")}`;
		new Notice(msg, report.skipped.length ? 10000 : 4000);
	}

	/** Recompute the tables of open notes after a settings change. */
	refreshViews() {
		const opts = this.opts();
		this.app.workspace.iterateAllLeaves((leaf) => {
			const view = leaf.view;
			if (view instanceof MarkdownView) {
				// Live Preview tables are re-processed right away (rendering is repeatable),
				// the reading view re-renders and goes through the post-processor.
				try {
					renderContainer(view.containerEl as unknown as ElementLike, opts);
				} catch (e) {
					console.debug("Table Total: refresh failed", e);
				}
				view.previewMode.rerender(true);
			}
		});
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}
