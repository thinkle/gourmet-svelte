import { loadDB } from '../../src/data/functions/mongoConnect.js';

const summary = {
    _id: 1, title: 1, rating: 1, last_modified: 1, categories: 1, yields: 1, times: 1, owner: 1,
};
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function searchMcpRecipes(user, { search, category, limit, page }) {
    if (!user?.account || !user.scopes?.includes('recipes:read')) throw new Error('Recipe read access is required.');

    const match = {
        'owner.email': user.account,
        deleted: { $nin: [true, 1] },
        isShoppingList: { $nin: [true, 1] },
    };
    if (category) match['categories.name'] = category;

    const pipeline = [{ $match: match }];
    if (search) {
        const terms = [...new Set(search.split(/\s+/).map(literal))];
        const title = { $convert: { input: '$title', to: 'string', onError: '', onNull: '' } };
        const titleMatches = (regex) => ({ $regexMatch: { input: title, regex, options: 'i' } });

        pipeline.push(
            { $match: { $and: terms.map((term) => ({
                $or: [{ title: new RegExp(term, 'i') }, { fullText: new RegExp(term, 'i') }],
            })) } },
            { $addFields: { searchRank: { $switch: {
                branches: [
                    { case: titleMatches(`^\\s*${literal(search)}\\s*$`), then: 3 },
                    { case: titleMatches(literal(search)), then: 2 },
                    { case: { $and: terms.map(titleMatches) }, then: 1 },
                ],
                default: 0,
            } } } },
        );
    }
    pipeline.push({ $facet: {
        total: [{ $count: 'count' }],
        result: [{ $sort: { searchRank: -1, last_modified: -1, _id: 1 } },
            { $skip: page }, { $limit: limit }, { $project: summary }],
    } });

    const { db } = await loadDB();
    const [results] = await db.collection('recipes').aggregate(pipeline).toArray();
    return { result: results.result, count: results.total[0]?.count ?? 0, page: page + results.result.length };
}
