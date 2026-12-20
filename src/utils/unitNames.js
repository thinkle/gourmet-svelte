/**
   unitNames.js

   How a unit reads next to its number: "1 cup", "2 cups", "½ teaspoon",
   "2 ½ tablespoons", and, where room is short, "2 ½ tbsp".

   Desktop Gourmet ran every unit through ngettext. The web's equivalent is
   Intl.PluralRules, which picks the plural category for a count in a locale.
   One English cooking habit it does not know: a fraction below one reads
   singular ("½ cup", "¾ teaspoon"), so any count up to 1 is "one" here.

   A unit Gourmet does not know is shown as it was written. A unit that only
   starts with a known one ("cup packed") has that first word named and the
   rest kept: "2 cups packed".
**/
import { getStandardUnit } from './unitAmounts.js';

// standard unit -> [singular, plural, short]. A short form that is an array
// is [singular, plural]; one that is missing is the same as the long form.
const NAMES = {
    tsp: ['teaspoon', 'teaspoons', 'tsp'],
    Tbs: ['tablespoon', 'tablespoons', 'tbsp'],
    'fl oz': ['fluid ounce', 'fluid ounces', 'fl oz'],
    c: ['cup', 'cups'],
    pt: ['pint', 'pints', 'pt'],
    qt: ['quart', 'quarts', 'qt'],
    gallon: ['gallon', 'gallons', 'gal'],
    lb: ['pound', 'pounds', 'lb'],
    oz: ['ounce', 'ounces', 'oz'],
    mg: ['milligram', 'milligrams', 'mg'],
    g: ['gram', 'grams', 'g'],
    kg: ['kilogram', 'kilograms', 'kg'],
    ml: ['milliliter', 'milliliters', 'ml'],
    cl: ['centiliter', 'centiliters', 'cl'],
    dl: ['deciliter', 'deciliters', 'dl'],
    l: ['liter', 'liters', 'L'],
    package: ['package', 'packages', ['pkg', 'pkgs']],
    dozen: ['dozen', 'dozen', 'doz'],
    each: ['each', 'each'],
    small: ['small', 'small'],
    medium: ['medium', 'medium', 'med'],
    large: ['large', 'large', 'lg'],
    whole: ['whole', 'whole'],
    box: ['box', 'boxes'],
    clove: ['clove', 'cloves'],
    can: ['can', 'cans'],
    head: ['head', 'heads'],
    slice: ['slice', 'slices'],
    bunch: ['bunch', 'bunches'],
    stick: ['stick', 'sticks'],
    square: ['square', 'squares'],
    sprig: ['sprig', 'sprigs'],
    stalk: ['stalk', 'stalks'],
    pinch: ['pinch', 'pinches'],
    dash: ['dash', 'dashes'],
};

const rules = new Intl.PluralRules('en-US');

/** "one" or "other": the plural category for `count` (null reads "one"). */
export function pluralCategory(count) {
    const n = Number(count);
    if (!Number.isFinite(n) || Math.abs(n) <= 1) { return 'one'; }
    return rules.select(n) === 'one' ? 'one' : 'other';
}

function known(word) {
    const std = getStandardUnit(word) ?? getStandardUnit(String(word).toLowerCase());
    return std && NAMES[std] ? NAMES[std] : null;
}

function pick(forms, many) {
    return Array.isArray(forms) ? forms[many ? 1 : 0] : forms;
}

/**
   The unit `unit` as it reads after `count`: { long, short }. Both are ''
   when there is no unit. An unknown unit is returned as written, in both.
**/
export function unitName(unit, count) {
    const written = String(unit ?? '').trim();
    if (!written) { return { long: '', short: '' }; }
    const many = pluralCategory(count) !== 'one';
    let names = known(written);
    let rest = '';
    if (!names) {
        const m = written.match(/^(\S+)(\s.*)$/);
        names = m && known(m[1]);
        if (!names) { return { long: written, short: written }; }
        rest = m[2];
    }
    const long = names[many ? 1 : 0];
    const short = names[2] === undefined ? long : pick(names[2], many);
    return { long: long + rest, short: short + rest };
}

/**
   A full unit word put in agreement with `count`, keeping how it was
   written otherwise: ("cup", 2) -> "cups", ("Tablespoons", 1) ->
   "Tablespoon". Abbreviations and unknown words come back unchanged.
**/
export function agreeUnit(word, count) {
    const w = String(word ?? '');
    const names = known(w);
    if (!names) { return w; }
    const lower = w.toLowerCase();
    if (lower !== names[0] && lower !== names[1]) { return w; }
    const right = names[pluralCategory(count) === 'one' ? 0 : 1];
    return w[0] === w[0].toUpperCase() ? right[0].toUpperCase() + right.slice(1) : right;
}
