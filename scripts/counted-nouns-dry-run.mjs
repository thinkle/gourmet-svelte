// DRY RUN ONLY. Reads a dump and reports which nouns the recipes count:
// ingredient lines whose number counts the item itself ("2 large eggs",
// "1 loaf crusty bread", "3 shallots, sliced"), ranked by how often each head
// noun appears, split into nouns src/app/itemNumber.js already inflects when a
// recipe is scaled and nouns it leaves alone. Opens no database connection and
// writes nothing.
//
//   node scripts/counted-nouns-dry-run.mjs ~/gourmet-dumps/<run>/Gourmet [--top 60]
//
// The output is single words and counts, no recipe text. An unknown noun is
// worth adding to itemNumber.js only if it is counted whole ("2 limes"), not
// measured ("1 parsley"): read the list with that in mind.
import fs from 'node:fs';
import path from 'node:path';
import { countedNoun } from '../src/app/itemNumber.js';

const args = process.argv.slice(2);
const top = args.includes('--top') ? Number(args[args.indexOf('--top') + 1]) : 60;
const input = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--top');
if (!input) {
    console.error('Usage: counted-nouns-dry-run.mjs <dump dir | recipes.jsonl> [--top N]');
    process.exit(2);
}
const file = fs.statSync(input).isDirectory() ? path.join(input, 'recipes.jsonl') : input;
const recipes = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
    .filter((r) => !r.deleted && !r.isShoppingList);

const ings = [];
const walk = (list) => {
    if (!Array.isArray(list)) { return; }
    for (const i of list) {
        if (i && Array.isArray(i.ingredients)) { walk(i.ingredients); } else if (i && typeof i === 'object') { ings.push(i); }
    }
};
recipes.forEach((r) => walk(r.ingredients));

const known = new Map();
const unknown = new Map();
let counted = 0;
for (const ing of ings) {
    const n = countedNoun(ing.text, ing.amount);
    if (!n) { continue; }
    counted += 1;
    const into = n.known ? known : unknown;
    into.set(n.word, (into.get(n.word) ?? 0) + 1);
}
const rank = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, top);
const show = (rows) => rows.map(([w, c]) => `  ${String(c).padStart(5)}  ${w}`).join('\n');
const sum = (m) => [...m.values()].reduce((a, b) => a + b, 0);

console.log(`${recipes.length} recipes, ${ings.length} ingredient lines, ${counted} counted (no unit or a size word).`);
console.log(`\nInflected when scaled: ${sum(known)} lines, ${known.size} nouns. Top ${top}:`);
console.log(show(rank(known)));
console.log(`\nLeft as written: ${sum(unknown)} lines, ${unknown.size} nouns. Top ${top}:`);
console.log(show(rank(unknown)));
