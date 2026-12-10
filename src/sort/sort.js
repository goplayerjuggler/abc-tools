const { compare, canBeCompared } = require("./contour-sort.js");
const { getContour } = require("./get-contour.js");
const { getIncipitForContourGeneration } = require("../incipit.js");
const { getMeter, getUnitLength } = require("../parse/parser.js");
const { sortConstants } = require("./sort-constants.js");

/// Reads a tune's own `meter` field: an [n, d] array or an "n/d" string. Else null.
function parseMeterField(meter) {
	if (Array.isArray(meter)) return meter.length ? meter : null;
	const m = typeof meter === "string" && meter.match(/^\s*(\d+)\/(\d+)\s*$/);
	return m ? [Number(m[1]), Number(m[2])] : null;
}

/// Returns the tune's meter as [n, d], or null: from its `meter` field if usable,
/// otherwise from the cached _sortAbc.
function resolveMeter(tune) {
	if (tune._sortMeter === undefined)
		tune._sortMeter =
			parseMeterField(tune.meter) ??
			(tune._sortAbc ? getMeter(tune._sortAbc) : null) ??
			null;
	return tune._sortMeter;
}

/// Returns the tune's unit length as a Fraction, or null. Uses cached _sortAbc.
function resolveUnitLength(tune) {
	if (tune.unitLength !== undefined) return tune.unitLength;
	try {
		return tune._sortAbc ? getUnitLength(tune._sortAbc) : null;
	} catch {
		return null;
	}
}
///Returns true if the given meter (and optionally unit length) satisfies one MeterSortSpec entry.
function meterMatchesSpec(meter, unitLength, spec) {
	if (!meter) return false;
	const [n, d] = meter;
	const meterMatches = spec.meters.some(
		([sn, sd]) => sn === n && (sd === undefined || sd === d)
	);
	if (!meterMatches) return false;
	if (!spec.unitLengths) return true;
	if (!unitLength) return false;
	return spec.unitLengths.some(
		([un, ud]) => unitLength.num === un && unitLength.den === ud
	);
}

///Returns the 0-based index of the first matching group, or meterSortSpecs.length for the fallback group.
function getMeterGroup(meter, unitLength, meterSortSpecs) {
	for (let i = 0; i < meterSortSpecs.length; i++) {
		if (
			meterSortSpecs[i].some((spec) =>
				meterMatchesSpec(meter, unitLength, spec)
			)
		)
			return i;
	}
	return meterSortSpecs.length;
}

/// Returns the ABC fragment used for contour / meter resolution.
function getAbc_default(tune) {
	const abc = tune.incipit
		? tune.incipit
		: Array.isArray(tune.abc)
			? tune.abc[0]
			: tune.abc;
	if (!abc) return null;
	return getIncipitForContourGeneration(abc);
}

function ensureContour(tune, contourOptions) {
	if (tune.contour) return;
	const {
		swingTransformRhythms = sortConstants.DEFAULT_CONTOUR_OPTIONS
			.swingTransformRhythms,
		swingTransform3_4_rhythms = sortConstants.DEFAULT_CONTOUR_OPTIONS
			.swingTransform3_4_rhythms,
		incipitPart = "A",
		...getContourOpts
	} = contourOptions;

	if (incipitPart !== "A")
		throw new Error(`incipitPart "${incipitPart}" is not yet implemented`);

	try {
		const shortAbc = tune._sortAbc;
		if (!shortAbc) return;
		getContourOpts.withSwingTransform =
			swingTransformRhythms.includes(tune.rhythm) ||
			(tune.meter === "3/4" && swingTransform3_4_rhythms.includes(tune.rhythm));
		if (Object.hasOwn(tune, "contourShift"))
			getContourOpts.contourShift = tune.contourShift;
		tune.contour = getContour(shortAbc, getContourOpts);
	} catch (err) {
		console.error(err);
	}
}
function compareContour(a, b, distinguishPlayedNotes) {
	if (a.contour && b.contour && canBeCompared(a, b))
		return compare(a.contour, b.contour, distinguishPlayedNotes);
	if (a.contour) return -1;
	if (b.contour) return 1;
	return 0;
}

/**
 * Returns name with any matching prefix stripped, for comparison purposes only.
 * @param {string} name
 * @param {(string|RegExp)[]} prefixes
 */
function stripPrefix(name, prefixes) {
	if (!name) return "";
	for (const p of prefixes) {
		if (p instanceof RegExp) {
			const m = name.match(p);
			if (m && m.index === 0) {
				return name.slice(m[0].length);
			}
		} else {
			if (name.toLowerCase().startsWith(p.toLowerCase()))
				return name.slice(p.length);
		}
	}
	return name;
}

function annotateTunes(tunes, levels) {
	for (const level of levels) {
		switch (level.type) {
			case "rhythm": {
				const groups =
					level.rhythmGroups ?? sortConstants.DEFAULT_RHYTHM_GROUPS;
				// Zero-padded so that group 10 doesn't sort before group 2. Rhythms
				// outside the groups follow them, alphabetically. A tune with no
				// rhythm gets null, which the comparator puts last.
				const pad = (n) => String(n).padStart(2, "0");
				const map = {};
				groups.forEach((g, i) =>
					g.forEach((r) => (map[r] = `${pad(i)}_${g[0]}`))
				);
				tunes.forEach(
					(t) =>
						(t._sortRhythm = t.rhythm
							? (map[t.rhythm] ?? `${pad(groups.length)}_${t.rhythm}`)
							: null)
				);
				break;
			}

			case "meter": {
				const specs =
					level.meterSortSpecs ?? sortConstants.DEFAULT_METER_SORT_SPECS;
				const needsUnitLength = specs.some((g) => g.some((s) => s.unitLengths));
				tunes.forEach((t) => {
					const meter = resolveMeter(t);
					const ul = needsUnitLength ? resolveUnitLength(t) : null;
					t._sortMeterGroup = getMeterGroup(meter, ul, specs);
				});
				break;
			}

			case "origin":
				tunes.forEach((t) => {
					const raw = t.origin ?? null;
					t._sortOrigin = raw ? raw.split(";")[0].trim() : null;
				});
				break;

			case "name": {
				const prefixes =
					level.ignoreNamePrefixes ?? sortConstants.DEFAULT_NAME_PREFIXES;
				tunes.forEach((t) => {
					t._sortName = stripPrefix(t.name ?? "", prefixes);
				});
				break;
			}

			case "contour": {
				const opts =
					level.contourOptions ?? sortConstants.DEFAULT_CONTOUR_OPTIONS;
				tunes.forEach((t) => ensureContour(t, opts));
				break;
			}

			case "property": // read straight from the tune; nothing to prepare
				break;

			default:
				throw new Error(`Unknown sort level type: "${level.type}"`);
		}
	}
}

function makeLevelComparator(level, options) {
	const dir = level.order === "desc" ? -1 : 1;
	const collator =
		level.type === "name"
			? new Intl.Collator("en", { sensitivity: "base" })
			: null;
	switch (level.type) {
		case "rhythm":
			return (a, b) => {
				const [ra, rb] = [a._sortRhythm, b._sortRhythm];
				if (ra === rb) return 0;
				// tunes with no rhythm come last, whichever the direction
				if (ra === null) return 1;
				if (rb === null) return -1;
				return dir * (ra < rb ? -1 : 1);
			};
		case "meter":
			return (a, b) =>
				a._sortMeterGroup === b._sortMeterGroup
					? 0
					: dir * (a._sortMeterGroup < b._sortMeterGroup ? -1 : 1);
		case "origin":
			return (a, b) => {
				const [oa, ob] = [a._sortOrigin, b._sortOrigin];
				if (oa === ob) return 0;
				if (!oa) return 1;
				if (!ob) return -1;
				return dir * (oa < ob ? -1 : 1);
			};
		case "name":
			return (a, b) => {
				const [na, nb] = [a._sortName ?? "", b._sortName ?? ""];
				return dir * collator.compare(na, nb);
			};
		case "property": {
			const { property } = level;
			if (!property)
				throw new Error(
					'Sort level of type "property" needs a `property` name'
				);
			const isMissing = (v) => v === undefined || v === null || v === "";
			return (a, b) => {
				const [va, vb] = [a[property], b[property]];
				// missing values go last, whichever the direction
				if (isMissing(va) || isMissing(vb))
					return isMissing(va) === isMissing(vb) ? 0 : isMissing(va) ? 1 : -1;
				return va === vb ? 0 : dir * (va < vb ? -1 : 1);
			};
		}
		case "contour":
			return (a, b) =>
				dir *
				compareContour(
					a,
					b,
					options?.contourOptions?.distinguishPlayedNotes ?? false
				);
		default:
			throw new Error(`Unknown sort level type: "${level.type}"`);
	}
}

function resolveLevels(options) {
	const {
		predefinedSort,
		sortLevels,
		contourOptions = sortConstants.DEFAULT_CONTOUR_OPTIONS
	} = options;
	if (predefinedSort && sortLevels)
		throw new Error("Cannot specify both predefinedSort and sortLevels");
	if (sortLevels) return sortLevels;

	const contourLevel = { type: "contour", contourOptions };
	const contourDescLevel = { ...contourLevel, order: "desc" };
	const nameLevel = { type: "name" };
	const nameDescLevel = { type: "name", order: "desc" };

	switch (predefinedSort ?? "rhythmContourName") {
		case "rhythmContourName":
			return [{ type: "rhythm" }, contourLevel, nameLevel];
		case "rhythmContourDescName":
			return [{ type: "rhythm" }, contourDescLevel, nameLevel];
		case "meterContourName":
			return [{ type: "meter" }, contourLevel, nameLevel];
		case "meterContourDescName":
			return [{ type: "meter" }, contourDescLevel, nameLevel];
		case "nameContour":
			return [nameLevel, contourLevel];
		case "nameDescContour":
			return [nameDescLevel, contourLevel];
		default:
			throw new Error(`Unknown predefinedSort: "${predefinedSort}"`);
	}
}

/**
 * @param {Object[]} tunes - Array of tune objects to sort in-place.
 * @param {Object}   [options]
 * @param {function(Object): string} [options.getAbc]
 *   Returns an ABC fragment for a tune, used for contour generation and for
 *   resolving meter / unit length when those fields are absent from the tune
 *   object. Called at most once per tune; result is cached during the sort.
 *   Defaults to incipit-based extraction.
 * @param {string}   [options.predefinedSort="rhythmContourName"]
 *   Name of a predefined sort. Mutually exclusive with `sortLevels`. Each is a
 *   list of levels, most significant first; "Desc" reverses the level just
 *   before it:
 *   - "rhythmContourName": rhythm group, contour, name
 *   - "rhythmContourDescName": rhythm group, contour (descending), name
 *   - "meterContourName": meter group, contour, name
 *   - "meterContourDescName": meter group, contour (descending), name
 *   - "nameContour": name, contour
 *   - "nameDescContour": name (descending), contour
 *   Name levels ignore leading articles etc. (see DEFAULT_NAME_PREFIXES).
 * @param {Object[]} [options.sortLevels]
 *   Explicit sort-level descriptors. Mutually exclusive with `predefinedSort`.
 *   Each entry has the shape { type, order?, ...levelOptions } where type is
 *   one of "rhythm" | "meter" | "origin" | "name" | "contour" | "property".
 *   A "property" level sorts on the tune's own field named by `property`, e.g.
 *   { type: "property", property: "fileDate", order: "desc" }; values are
 *   compared with < and >, and tunes without a value come last in either
 *   direction.
 * @param {Object}   [options.contourOptions]
 *   Options forwarded to getContour(). Applied to all contour levels in
 *   predefined sorts; for custom sortLevels, set contourOptions per level.
 *   Shape: { withSvg?, distinguishPlayedNotes?, swingTransformRhythms?, incipitPart?, ...getContourPassthrough }
 */
function sort(tunes, options = {}) {
	const { getAbc = getAbc_default } = options;
	const levels = resolveLevels(options);
	const comparators = levels.map((level) =>
		makeLevelComparator(level, options)
	);

	// Only contour and meter levels need ABC; skip parsing every tune otherwise.
	if (levels.some(({ type }) => type === "contour" || type === "meter"))
		tunes.forEach((t) => (t._sortAbc = getAbc(t)));
	annotateTunes(tunes, levels);

	tunes.sort((a, b) => {
		for (const cmp of comparators) {
			const r = cmp(a, b);
			if (r !== 0) return r;
		}
		return 0;
	});

	const annotationKeys = [
		"_sortAbc",
		"_sortRhythm",
		"_sortMeterGroup",
		"_sortOrigin",
		"_sortName",
		"_sortMeter"
	];
	tunes.forEach((t) => annotationKeys.forEach((k) => delete t[k]));
}

module.exports = { sort };
