/**
   A one-off maintenance pass for recipes written before the API parsed
   ingredients. Those recipes stored whole lines in the name field
   ({text: '250g all-purpose flour'}) with no amount at all, so nothing that
   reads amounts -- scaling, shopping lists -- works on them.

   Repairing a recipe does not change its last_modified, so a maintenance
   pass does not reshuffle sort-by-recently-modified -- except for a recipe
   that has no last_modified at all, which is given one so that the local
   caches can see the repair (they compare timestamps to decide what to
   re-fetch).

   Runs in batches so a single invocation stays well inside the function
   timeout: the caller pages with `offset` until `done`. Sorting is by _id
   rather than last_modified so that rewriting recipes mid-scan can't shuffle
   the pages underneath us.
**/
import { queryCollection } from './mongoConnect.js';
import { updateRecipe } from './updateRecipe.js';
import { reparseIngredients } from '../../utils/ingredientParsing.js';

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

// Leaf ingredients we still couldn't give an amount to, so a caller can see
// what the pass is leaving behind rather than assuming it got everything.
function collectUnparsed(list, into) {
    if (!Array.isArray(list)) { return into; }
    list.forEach((ingredient) => {
        if (!ingredient || typeof ingredient !== 'object') { return; }
        if (Array.isArray(ingredient.ingredients)) {
            collectUnparsed(ingredient.ingredients, into);
            return;
        }
        const amount = ingredient.amount;
        const hasAmount = amount && typeof amount === 'object'
            && (typeof amount.amount === 'number'
                || typeof amount.rangeAmount === 'number'
                || Boolean(amount.unit));
        if (!hasAmount && ingredient.text) {
            into.push(ingredient.text);
        }
    });
    return into;
}

export async function reparseRecipeIngredients(user, params = {}) {
    const dryRun = params.dryRun !== false; // opt in to writing, never default to it
    const limit = Math.min(Number(params.limit) || DEFAULT_LIMIT, MAX_LIMIT);
    const offset = Number(params.offset) || 0;

    const { count, result } = await queryCollection(
        'recipes',
        { 'owner.email': user.account, deleted: { $ne: 1 } },
        { limit, page: offset, sort: { _id: 1 } }
    );

    const changedRecipes = [];
    const stillUnparsed = [];
    let stamped = 0;
    for (const recipe of result) {
        const { ingredients, changes } = reparseIngredients(recipe.ingredients);
        if (changes.length) {
            changedRecipes.push({ _id: recipe._id, title: recipe.title, changes });
            if (!dryRun) {
                // Dating a repair we would otherwise hide. The local caches
                // decide what to re-fetch by comparing last_modified, so a
                // repair that leaves it alone never reaches the app: the
                // ingredients stay unparsed on every device however often it
                // syncs. A recipe that HAS a date keeps it, which is the
                // point of keepLastModified -- its place in
                // sort-by-recently-modified is worth more than the repair
                // showing up today. A recipe with no date has no place to
                // protect, and these are exactly the recipes this pass is
                // for (written through the API before it parsed, and before
                // it stamped them), so give it one.
                const repaired = { ...recipe, ingredients };
                if (typeof repaired.last_modified !== 'number') {
                    repaired.last_modified = Date.now();
                    stamped += 1;
                }
                await updateRecipe(user, {
                    recipe: repaired,
                    replace: true,
                    keepLastModified: true,
                });
            }
        }
        collectUnparsed(changes.length ? ingredients : recipe.ingredients, stillUnparsed);
    }

    const nextOffset = offset + result.length;
    return {
        dryRun,
        total: count,
        offset,
        nextOffset,
        scanned: result.length,
        done: result.length === 0 || nextOffset >= count,
        recipesChanged: changedRecipes.length,
        // Of those written, how many had no last_modified and were given one.
        recipesDated: stamped,
        ingredientsChanged: changedRecipes.reduce((n, r) => n + r.changes.length, 0),
        stillUnparsedCount: stillUnparsed.length,
        stillUnparsedSample: stillUnparsed.slice(0, 5),
        recipes: changedRecipes,
    };
}
