import { App, PluginSettingTab, Setting } from "obsidian";
import TableTotalPlugin from "./main";
import { DEFAULT_OPTIONS } from "./total";

export interface TableTotalSettings {
	magicWord: string;
	allSuffix: string;
	/** Comma-separated labels of total rows. */
	labels: string;
}

export const DEFAULT_SETTINGS: TableTotalSettings = {
	magicWord: DEFAULT_OPTIONS.magic,
	allSuffix: DEFAULT_OPTIONS.allSuffix,
	labels: DEFAULT_OPTIONS.labels.join(", "),
};

export function parseLabels(labels: string): string[] {
	return labels
		.split(/[,\n;]+/)
		.map((l) => l.trim().toLowerCase())
		.filter(Boolean);
}

export class TableTotalSettingTab extends PluginSettingTab {
	plugin: TableTotalPlugin;

	constructor(app: App, plugin: TableTotalPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		containerEl.createEl("p", {
			text: "Put the magic word into a table cell below a duration column (3h40m, 45m, -5h, 2d 1h 10m). "
				+ "The rendered table shows the column total while the source keeps the word, like any other markdown. "
				+ "Use the commands to replace the words with values when a note has to leave Obsidian.",
		});
		containerEl.createEl("p", {
			text: "A total row above (a magic cell, or a row labelled Total / Subtotal / Итого) stops the sum, like SUBTOTAL in Excel. "
				+ "Word + suffix sums across all sections instead.",
		});

		new Setting(containerEl)
			.setName("Magic word")
			.addText((text) =>
				text.setValue(this.plugin.settings.magicWord).onChange(async (value) => {
					this.plugin.settings.magicWord = value.trim() || DEFAULT_SETTINGS.magicWord;
					await this.plugin.saveSettings();
					this.plugin.refreshViews();
				})
			);

		new Setting(containerEl)
			.setName("Grand total suffix")
			.setDesc(`“=sum all” skips previous total rows and sums every data row above.`)
			.addText((text) =>
				text.setValue(this.plugin.settings.allSuffix).onChange(async (value) => {
					this.plugin.settings.allSuffix = value.trim() || DEFAULT_SETTINGS.allSuffix;
					await this.plugin.saveSettings();
					this.plugin.refreshViews();
				})
			);

		new Setting(containerEl)
			.setName("Total row labels")
			.setDesc("Comma-separated. A row with such a label and a duration in the summed column bounds the section sum.")
			.addText((text) =>
				text.setValue(this.plugin.settings.labels).onChange(async (value) => {
					this.plugin.settings.labels = value;
					await this.plugin.saveSettings();
					this.plugin.refreshViews();
				})
			);
	}
}
