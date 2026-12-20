import { unitName, agreeUnit, pluralCategory } from './unitNames.js';
import { measureParts } from './formatMeasure.js';

test('a count up to one is singular, fractions included', () => {
    expect(pluralCategory(1)).toBe('one');
    expect(pluralCategory(0.5)).toBe('one');
    expect(pluralCategory(1.5)).toBe('other');
    expect(pluralCategory(2)).toBe('other');
    expect(pluralCategory(undefined)).toBe('one');
});

test('units are named for their count, with a short form', () => {
    expect(unitName('Tbs', 2.5)).toEqual({ long: 'tablespoons', short: 'tbsp' });
    expect(unitName('tablespoons', 1)).toEqual({ long: 'tablespoon', short: 'tbsp' });
    expect(unitName('stick', 2)).toEqual({ long: 'sticks', short: 'sticks' });
    expect(unitName('g', 236)).toEqual({ long: 'grams', short: 'g' });
    expect(unitName('cups', 0.75)).toEqual({ long: 'cup', short: 'cup' });
    expect(unitName('t', 1).long).toBe('teaspoon');
    expect(unitName('T', 1).long).toBe('tablespoon');
});

test('an unknown unit is kept; a known first word is named', () => {
    expect(unitName('handful', 3)).toEqual({ long: 'handful', short: 'handful' });
    expect(unitName('cup packed', 2)).toEqual({ long: 'cups packed', short: 'cups packed' });
    expect(unitName('', 2)).toEqual({ long: '', short: '' });
});

test('agreeUnit fixes full words and leaves abbreviations alone', () => {
    expect(agreeUnit('cup', 2)).toBe('cups');
    expect(agreeUnit('Tablespoons', 1)).toBe('Tablespoon');
    expect(agreeUnit('tbsp', 3)).toBe('tbsp');
    expect(agreeUnit('banana', 3)).toBe('banana');
});

test('measureParts scales and names every measure', () => {
    const parts = measureParts({ amount: 8, unit: 'tablespoons' }, [{ amount: 1, unit: 'stick' }], 2);
    expect(parts).toEqual([
        { long: '16 tablespoons', short: '16 tbsp' },
        { long: '2 sticks', short: '2 sticks' },
    ]);
    expect(measureParts({ amount: 1 }, [], 1)).toEqual([{ long: '1', short: '1' }]);
    expect(measureParts(null, [], 1)).toEqual([]);
});
