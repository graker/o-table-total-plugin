import test from "node:test";
import assert from "node:assert/strict";
import { formatDuration, normalizeCell, parseCell, parseDuration, unwrapEmphasis } from "../src/duration";

test("normalizeCell strips html, emphasis and approximation tilde", () => {
	assert.equal(normalizeCell("  3h40m  "), "3h40m");
	assert.equal(normalizeCell("**-5h**"), "-5h");
	assert.equal(normalizeCell("*2h*"), "2h");
	assert.equal(normalizeCell("**=sum**"), "=sum");
	assert.equal(normalizeCell("10h<br>"), "10h");
	assert.equal(normalizeCell("~170h"), "170h");
	assert.equal(normalizeCell("**~170h**"), "170h");
	assert.equal(normalizeCell("`45m`"), "45m");
	assert.equal(normalizeCell(""), "");
	assert.equal(normalizeCell("   "), "");
});

test("parseDuration understands the ledger formats", () => {
	const cases: [string, number][] = [
		["3h40m", 220],
		["2h", 120],
		["50m", 50],
		["1h05m", 65],
		["-5h", -300],
		["+1h", 60],
		["−30m", -30], // unicode minus
		["1,5h", 90],
		["2d 8h 38m 9s", 2 * 1440 + 8 * 60 + 38 + 9 / 60],
		["3h 29m 29s", 209 + 29 / 60],
		["42m 43s", 42 + 43 / 60],
		["5h 31s", 5 * 60 + 31 / 60],
		["90min", 90],
		["1H 30M", 90],
		["2 d", 2880],
	];
	for (const [input, minutes] of cases) {
		const p = parseDuration(input);
		assert.ok(p, `should parse ${input}`);
		assert.ok(Math.abs(p.minutes - minutes) < 1e-9, `${input} → ${p.minutes} (expected ${minutes})`);
	}
	assert.equal(parseDuration("2d 8h 38m 9s")?.hasDays, true);
	assert.equal(parseDuration("5h 31s")?.hasSeconds, true);
	assert.equal(parseDuration("3h40m")?.hasDays, false);
	assert.equal(parseDuration("3h40m")?.hasSeconds, false);
});

test("parseDuration rejects non-durations", () => {
	for (const input of ["", "60+", "69-95", "52790", "3-4h", "1h30h", "45ь", "пока", "2 h 30", "=sum", "19:30"]) {
		assert.equal(parseDuration(input), null, `should reject ${JSON.stringify(input)}`);
	}
});

test("parseCell normalizes first", () => {
	assert.equal(parseCell("**3h40m**")?.minutes, 220);
	assert.equal(parseCell(" ~170h ")?.minutes, 170 * 60);
	assert.equal(parseCell("**Total**"), null);
});

test("formatDuration in hm style follows the hand-written conventions", () => {
	const cases: [number, string][] = [
		[61 * 60 + 50, "61h50m"],
		[62 * 60, "62h"],
		[45, "45m"],
		[0, "0h"],
		[-(2 * 60 + 30), "-2h30m"],
		[-5 * 60, "-5h"],
		[65, "1h05m"],
	];
	// rounding never produces "26h00m"
	assert.equal(formatDuration(25 * 60 + 59.6, "hm"), "26h");
	for (const [minutes, text] of cases) {
		assert.equal(formatDuration(minutes, "hm"), text, `${minutes} min`);
	}
});

test("formatDuration in dhms style omits zero parts", () => {
	const cases: [number, string][] = [
		[(5 * 1440 + 3 * 60 + 35) + 33 / 60, "5d 3h 35m 33s"],
		[3 * 60 + 29 + 29 / 60, "3h 29m 29s"],
		[42 + 43 / 60, "42m 43s"],
		[5 * 60 + 31 / 60, "5h 31s"],
		[1440, "1d"],
		[3 * 60, "3h"],
	];
	for (const [minutes, text] of cases) {
		assert.equal(formatDuration(minutes, "dhms"), text, `${minutes} min`);
	}
});

test("unwrapEmphasis keeps the markdown wrappers", () => {
	assert.deepEqual(unwrapEmphasis("**=sum**"), { prefix: "**", core: "=sum", suffix: "**" });
	assert.deepEqual(unwrapEmphasis("*=sum all*"), { prefix: "*", core: "=sum all", suffix: "*" });
	assert.deepEqual(unwrapEmphasis("=sum"), { prefix: "", core: "=sum", suffix: "" });
	assert.deepEqual(unwrapEmphasis("**=sum"), { prefix: "", core: "**=sum", suffix: "" });
});
