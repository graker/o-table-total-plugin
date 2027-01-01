/**
 * Parsing and formatting of duration values like `3h40m`, `2h`, `45m`, `-5h`, `2d 8h 38m 9s`.
 * Pure functions, no Obsidian dependency.
 */

export type DurationStyle = "hm" | "dhms";

export interface ParsedDuration {
	/** Total length in minutes (fractional when seconds are present). Negative for `-5h`. */
	minutes: number;
	hasDays: boolean;
	hasSeconds: boolean;
}

const num = "(\\d+(?:[.,]\\d+)?)";

/**
 * A whole cell must match this to count as a duration. At least one unit is required,
 * so bare numbers (`60+`, `52790`) and ranges (`69-95`) are ignored.
 * Units: d, h, m/min, s/sec. Case-insensitive.
 */
const DURATION_RE = new RegExp(
	`^\\s*(?<sign>[-+\u2212])?\\s*` +
		`(?:(?<d>${num})\\s*d)?\\s*` +
		`(?:(?<h>${num})\\s*h)?\\s*` +
		`(?:(?<m>${num})\\s*(?:min|m))?\\s*` +
		`(?:(?<s>${num})\\s*(?:sec|s))?\\s*$`,
	"i"
);

/** Markdown / HTML wrappers that may surround a value in a source cell. Longest first. */
const WRAPPERS = ["**", "__", "~~", "==", "*", "_", "`"];

/**
 * Bring a raw cell down to the bare value: trim, drop html tags (`10h<br>` → `10h`),
 * unwrap markdown emphasis (`**-5h**` → `-5h`), drop the "approximate" tilde (`~170h` → `170h`).
 */
export function normalizeCell(raw: string): string {
	let s = (raw ?? "").trim();
	s = s.replace(/<[^>]*>/g, " ");
	let changed = true;
	while (changed && s.length > 0) {
		changed = false;
		for (const w of WRAPPERS) {
			if (s.length >= w.length * 2 && s.startsWith(w) && s.endsWith(w)) {
				s = s.slice(w.length, s.length - w.length).trim();
				changed = true;
			}
		}
	}
	s = s.replace(/^~+\s*/, "").trim();
	return s;
}

/** Split a raw cell into markdown wrappers and the bare value: `**=sum**` → `{ "**", "=sum", "**" }`. */
export function unwrapEmphasis(raw: string): { prefix: string; core: string; suffix: string } {
	let s = (raw ?? "").trim();
	let prefix = "";
	let suffix = "";
	let changed = true;
	while (changed && s.length > 0) {
		changed = false;
		for (const w of WRAPPERS) {
			if (s.length >= w.length * 2 && s.startsWith(w) && s.endsWith(w)) {
				prefix += w;
				suffix = w + suffix;
				s = s.slice(w.length, s.length - w.length).trim();
				changed = true;
			}
		}
	}
	return { prefix, core: s, suffix };
}

/** Parse a normalized value. Returns null when it is not a duration. */
export function parseDuration(normalized: string): ParsedDuration | null {
	const m = DURATION_RE.exec(normalized);
	if (!m || !m.groups) return null;
	const g = m.groups;
	if (g.d === undefined && g.h === undefined && g.m === undefined && g.s === undefined) return null;

	const n = (v: string | undefined) => (v === undefined ? 0 : parseFloat(v.replace(",", ".")));
	const negative = g.sign === "-" || g.sign === "\u2212";
	const days = n(g.d);
	const hours = n(g.h);
	const mins = n(g.m);
	const secs = n(g.s);
	const minutes = days * 1440 + hours * 60 + mins + secs / 60;
	return { minutes: negative ? -minutes : minutes, hasDays: g.d !== undefined, hasSeconds: g.s !== undefined };
}

/** Convenience: normalize + parse a raw cell. */
export function parseCell(raw: string): ParsedDuration | null {
	return parseDuration(normalizeCell(raw));
}

/** Pick the output style: if any summed value carries days or seconds, use the long `d h m s` form. */
export function styleFor(values: ParsedDuration[]): DurationStyle {
	return values.some((v) => v.hasDays || v.hasSeconds) ? "dhms" : "hm";
}

/**
 * Format minutes the way the ledgers are written by hand.
 *  - `hm`:    `61h50m`, `62h` (no `00m`), `45m` (no `0h`), `-2h30m`, `0h`
 *  - `dhms`:  `5d 3h 35m 33s`, `3h 29m 29s`, `42m 43s`, `5h 31s` (zero parts omitted)
 */
export function formatDuration(totalMinutes: number, style: DurationStyle): string {
	if (!Number.isFinite(totalMinutes)) return "?";
	const sign = totalMinutes < 0 ? "-" : "";
	let totalSeconds = Math.round(Math.abs(totalMinutes) * 60);
	if (totalSeconds === 0) return "0h";

	if (style === "dhms") {
		const d = Math.floor(totalSeconds / 86400);
		totalSeconds -= d * 86400;
		const h = Math.floor(totalSeconds / 3600);
		totalSeconds -= h * 3600;
		const m = Math.floor(totalSeconds / 60);
		const s = totalSeconds - m * 60;
		const parts: string[] = [];
		if (d) parts.push(`${d}d`);
		if (h) parts.push(`${h}h`);
		if (m) parts.push(`${m}m`);
		if (s) parts.push(`${s}s`);
		return sign + parts.join(" ");
	}

	const totalM = Math.round(Math.abs(totalMinutes));
	const hh = Math.floor(totalM / 60);
	const mm = totalM % 60;
	if (hh === 0) return `${sign}${mm}m`;
	if (mm === 0) return `${sign}${hh}h`;
	return `${sign}${hh}h${String(mm).padStart(2, "0")}m`;
}
