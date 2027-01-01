/**
 * Live Preview support. Obsidian renders tables there with its own table editor and calls the
 * markdown post-processors per cell (see render.ts), which covers normal rendering. This extension
 * adds the live pass: after every document or selection change it recomputes the tables of the
 * editor, so a total follows along while another cell is being typed in, and picks up new
 * settings for already rendered cells. While a cell is open in the cell editor it is left alone.
 */
import { Extension } from "@codemirror/state";
import { EditorView, PluginValue, ViewPlugin, ViewUpdate } from "@codemirror/view";
import { ElementLike, renderContainer } from "./render";
import { TotalOptions } from "./total";

export function tableTotalExtension(getOpts: () => TotalOptions): Extension {
	return ViewPlugin.fromClass(
		class implements PluginValue {
			private frame = 0;

			constructor(private view: EditorView) {
				this.schedule();
			}

			update(update: ViewUpdate) {
				if (update.docChanged || update.selectionSet || update.viewportChanged) this.schedule();
			}

			/** Run once at most per animation frame; Obsidian's own rendering is done by then. */
			schedule() {
				if (this.frame) return;
				this.frame = requestAnimationFrame(() => {
					this.frame = 0;
					this.process();
				});
			}

			process() {
				try {
					renderContainer(this.view.dom as unknown as ElementLike, getOpts());
				} catch (e) {
					console.debug("Table Total: live preview render failed", e);
				}
			}

			destroy() {
				if (this.frame) cancelAnimationFrame(this.frame);
			}
		}
	);
}
