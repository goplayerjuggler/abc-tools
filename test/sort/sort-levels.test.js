const { sort } = require("../../src/sort/sort.js");

const names = (tunes) => tunes.map((t) => t.name);

describe("sort: name level", () => {
	test("ignores leading articles, case-insensitively", () => {
		const tunes = [
			{ name: "The Kesh" },
			{ name: "Atholl Highlanders" },
			{ name: "a Fiddler's Joy" },
			{ name: "Drowsy Maggie" }
		];
		sort(tunes, { sortLevels: [{ type: "name" }] });
		expect(names(tunes)).toEqual([
			"Atholl Highlanders",
			"Drowsy Maggie",
			"a Fiddler's Joy",
			"The Kesh"
		]);
	});
});

describe("sort: property level", () => {
	const make = () => [
		{ name: "B", fileDate: "2024-03-01" },
		{ name: "A", fileDate: "2024-03-01" },
		{ name: "C", fileDate: "2025-01-15" },
		{ name: "D" },
		{ name: "E", fileDate: "2023-12-31" }
	];

	test("descending, ties broken by the next level, missing values last", () => {
		const tunes = make();
		sort(tunes, {
			sortLevels: [
				{ type: "property", property: "fileDate", order: "desc" },
				{ type: "name" }
			]
		});
		expect(names(tunes)).toEqual(["C", "A", "B", "E", "D"]);
	});

	test("ascending keeps missing values last", () => {
		const tunes = make();
		sort(tunes, {
			sortLevels: [{ type: "property", property: "fileDate" }, { type: "name" }]
		});
		expect(names(tunes)).toEqual(["E", "A", "B", "C", "D"]);
	});

	test("numbers compare numerically", () => {
		const tunes = [{ n: 10 }, { n: 9 }, { n: 100 }];
		sort(tunes, { sortLevels: [{ type: "property", property: "n" }] });
		expect(tunes.map((t) => t.n)).toEqual([9, 10, 100]);
	});

	test("requires a property name", () => {
		expect(() => sort([{}], { sortLevels: [{ type: "property" }] })).toThrow(
			/needs a `property` name/
		);
	});

	test("does not parse ABC when no level needs it", () => {
		const getAbc = jest.fn();
		sort(make(), {
			getAbc,
			sortLevels: [{ type: "property", property: "fileDate" }]
		});
		expect(getAbc).not.toHaveBeenCalled();
	});
});

describe("sort: meter level", () => {
	const abc = (m) => `X:1\nM:${m}\nK:G\nabc|`;
	const make = () => [
		{ name: "E" },
		{ name: "D", abc: abc("9/8") },
		{ name: "F", meter: "garbage", abc: abc("12/8") },
		{ name: "C", meter: "6/8" },
		{ name: "B", meter: [3, 4] },
		{ name: "A", meter: "4/4" }
	];
	const sortByMeter = (tunes) =>
		sort(tunes, {
			getAbc: (t) => t.abc,
			sortLevels: [{ type: "meter" }, { type: "name" }]
		});

	test("uses the meter field (array or string), then the ABC, then goes last", () => {
		const tunes = make();
		sortByMeter(tunes);
		expect(names(tunes)).toEqual(["A", "B", "C", "F", "D", "E"]);
	});

	test("copes with tunes that have neither meter nor ABC, and does not log", () => {
		const log = jest.spyOn(console, "log").mockImplementation(() => {});
		expect(() => sortByMeter([{ name: "x" }, { name: "y" }])).not.toThrow();
		expect(log).not.toHaveBeenCalled();
		log.mockRestore();
	});
});

