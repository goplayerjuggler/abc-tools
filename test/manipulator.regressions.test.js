const { getFirstBars } = require("../src/index.js");
const {
	convertStandardTune,
	convertToStandardTune,
	doubleBarLength,
	toggleMeterDoubling
} = require("../src/manipulator.js");
const { parseAbc } = require("../src/parse/parser.js");

const head = `X:1
T:Bracket chords
M:2/4
L:1/4
K:D
`;

// Even number of bars, and no space between bar lines and chords
const simpleTuneWithBracketChordsNoAnachrusis =
	head + `[DA][DA] |[DA][DA] |\n[EB][EB] |[DA]2 |]`;

describe("bar lines next to bracket chords", () => {
	test("a chord directly after a bar line is not swallowed by the bar line", () => {
		const { barLines, bars } = parseAbc(head + `[DA][DA]|[EB][EB]|[DA]2|]`);
		expect(barLines.map((b) => b.text)).toEqual(["|", "|", "|]"]);
		expect(bars.map((bar) => bar.map((t) => t.token))).toEqual([
			["[DA]", "[DA]"],
			["[EB]", "[EB]"],
			["[DA]2"]
		]);
	});

	test("a chord directly after a repeat bar line", () => {
		const { barLines } = parseAbc(head + `|:[DA][DA]|[EB][EB]:|[DA]2|]`);
		expect(barLines.map((b) => b.text)).toEqual(["|:", "|", ":|", "|]"]);
	});

	test("thick-thin bar lines still work", () => {
		const { barLines } = parseAbc(head + `[DA][DA] [|[EB][EB] |]`);
		expect(barLines.map((b) => b.text)).toEqual(["[|", "|]"]);
	});
});

describe("meter toggles (2/4 ↔ 4/4) with bracket chords", () => {
	test("converts to 4/4 and back", () => {
		const result = doubleBarLength(simpleTuneWithBracketChordsNoAnachrusis);

		expect(result).toContain("M:4/4");
		expect(result).not.toContain("M:2/4");

		// Pairs of bars are merged, so there are fewer bar lines
		const countBarLines = (abc) => (abc.match(/\|/g) || []).length;
		expect(countBarLines(result)).toBeLessThan(
			countBarLines(simpleTuneWithBracketChordsNoAnachrusis)
		);
		expect(result).toContain("\n[EB][EB] [DA]2 |]");

		const result2 = toggleMeterDoubling(result, [2, 4], [4, 4], [4, 4]);
		expect(result2).toContain("M:2/4");
		expect(result2).toContain("\n[EB][EB] | [DA]2 |]");
	});

	test("a final bar that is half a doubled bar does not get an extra bar line", () => {
		const fiveBars =
			head + `[DA][DA] | [EB][EB] |\n[DA][DA] | [EB][EB] | [DA]2 |]`;
		const doubled = doubleBarLength(fiveBars);
		expect(doubled).toContain("\n[DA][DA] [EB][EB] | [DA]2 |]");

		const restored = toggleMeterDoubling(doubled, [2, 4], [4, 4], [4, 4]);
		expect(restored).not.toContain("| |]");
		expect(restored).toBe(fiveBars);
	});
});

describe("getFirstBars - bars spanning several lines", () => {
	const longerTune = `X:1
T:Longer Tune
M:4/4
L:1/8
K:D
D2 FA dA FD | G2 Bc d2 cB |
A2 AB c2 BA | G2 FE D4 |
d2 fd e2 ce | B2 GB A4 |]`;

	test("extracts the first three bars when they span two lines", () => {
		const result = getFirstBars(longerTune, 3);

		expect(result).toContain("D2 FA dA FD");
		expect(result).toContain("G2 Bc d2 cB");
		expect(result).toContain("A2 AB c2 BA");
		expect(result).not.toContain("G2 FE D4");
		expect(result).not.toContain("d2 fd e2 ce");
	});

	test("extracts a fractional number of bars across a line break", () => {
		const result = getFirstBars(longerTune, 2.5);

		expect(result).toContain("A2 AB");
		expect(result).not.toContain("c2 BA");
	});

	test("returns the whole tune when fewer bars exist than requested", () => {
		const result = getFirstBars(longerTune, 10);

		expect(result).toContain("B2 GB A4 |]");
	});
});

describe("dummy notes and chords with inner content", () => {
	const barTokens = (music) =>
		parseAbc(`X:1\nM:4/4\nL:1/8\nK:D\n${music}`).bars[0];

	test("a dummy note with a spacing width has zero duration", () => {
		const [, dummy, note] = barTokens(`"^lento"y/2 e3 |]`);
		expect(dummy.isDummy).toBe(true);
		expect(dummy.duration.toNumber()).toBe(0);
		expect(note.duration.toString()).toBe("3/8");
	});

	test.each([
		["[c3E]", "3/8"],
		["[^c'e]2", "1/4"],
		["[C,E]", "1/8"],
		["[C2E2]", "1/4"],
		["[C2E]3", "3/4"],
		["[c/E]", "1/16"],
		["[BE]2", "1/4"]
	])("chord %s is a single token lasting %s", (chord, duration) => {
		const bar = barTokens(`A2 ${chord} d2 |]`);
		expect(bar.map((t) => t.token)).toEqual(["A2", chord, "d2"]);
		expect(bar[1].duration.toString()).toBe(duration);
	});

	test("converting a tune with `y/2` and `[c3E]` to standard and back", () => {
		const doubled = `X:1
R:reel
M:4/4
L:1/16
K:Eb
y/2 e3d || cBGF ECB,C E2GE B,EGB|cGBG F2EF GccB [c3E]e|]`;
		const standard = convertToStandardTune(doubled);
		expect(standard).toContain("M:4/4\nL:1/8");
		expect(standard).toContain(`GccB [c3E]e|]`);
		const music = (abc) => abc.split(/^K:.*\n/m)[1].replace(/\s/g, "");
		expect(music(convertStandardTune(standard))).toBe(music(doubled));
	});
});

