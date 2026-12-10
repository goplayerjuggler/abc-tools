const { sort, sortConstants } = require("../../src/index.js");

const tune = (name, rhythm) => ({ name, rhythm });
const names = (tunes) => tunes.map((t) => t.name);
const rhythmThenName = [{ type: "rhythm" }, { type: "name" }];

describe("rhythm sort level", () => {
	test("polka piquée is in the same group as polka", () => {
		const tunes = [
			tune("d", "polka piquée"),
			tune("a", "polka"),
			tune("c", "polka piquée"),
			tune("b", "polka")
		];
		sort(tunes, { sortLevels: rhythmThenName });
		expect(names(tunes)).toEqual(["a", "b", "c", "d"]);
	});

	test("tunes with a missing or empty rhythm come last", () => {
		const tunes = [
			tune("none1", undefined),
			tune("empty", ""),
			tune("waltz", "waltz"),
			tune("polka", "polka"),
			tune("reel", "reel"),
			tune("jig", "jig")
		];
		sort(tunes, { sortLevels: rhythmThenName });
		expect(names(tunes)).toEqual([
			"jig",
			"reel",
			"polka",
			"waltz",
			"empty",
			"none1"
		]);
	});

	test("tunes with no rhythm stay last in descending order", () => {
		const tunes = [
			tune("empty", ""),
			tune("reel", "reel"),
			tune("jig", "jig")
		];
		sort(tunes, { sortLevels: [{ type: "rhythm", order: "desc" }] });
		expect(names(tunes)).toEqual(["reel", "jig", "empty"]);
	});

	test("more than ten groups keep their order", () => {
		const rhythmGroups = Array.from({ length: 12 }, (_, i) => [`r${i}`]);
		const tunes = [tune("x", "r10"), tune("y", "r2"), tune("z", "r11")];
		sort(tunes, { sortLevels: [{ type: "rhythm", rhythmGroups }] });
		expect(names(tunes)).toEqual(["y", "x", "z"]);
	});

	test("default groups include polka and polka piquée together", () => {
		const group = sortConstants.DEFAULT_RHYTHM_GROUPS.find((g) =>
			g.includes("polka")
		);
		expect(group).toContain("polka piquée");
	});
});
