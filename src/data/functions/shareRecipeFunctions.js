import { loadDB } from './mongoConnect.js';
import { getSharedRecipeRequest, setRecipeSharingRequest } from '../requests/index.js';

const recipeFilter = {
    deleted: { $in: [null, 0, false], $not: { $type: 'array' } },
    isShoppingList: { $in: [null, 0, false], $not: { $type: 'array' } },
};

// Public responses carry recipe content without account and sync metadata.
const publicFields = {
    _id: 1,
    title: 1,
    ingredients: 1,
    images: 1,
    categories: 1,
    yields: 1,
    sources: 1,
    times: 1,
    text: 1,
    rating: 1,
    palette: 1,
};

function checkId(id) {
    if (typeof id !== 'string' || !id.trim()) throw new Error('Recipe not found.');
}

export async function getSharedRecipe(_user, { _id }) {
    checkId(_id);
    const { db } = await loadDB();
    const recipe = await db.collection('recipes').findOne(
        { ...recipeFilter, _id, share: { $in: [true, 1], $not: { $type: 'array' } } },
        { projection: publicFields }
    );
    if (!recipe) throw new Error('Recipe not found.');
    return recipe;
}
getSharedRecipeRequest.setRequestHandler(getSharedRecipe);

setRecipeSharingRequest.setRequestHandler(async (user, { _id, share }) => {
    if (typeof user?.email !== 'string' || !user.email) throw new Error('Sign in to change recipe sharing.');
    checkId(_id);
    if (typeof share !== 'boolean') throw new Error('Choose whether to share the recipe.');
    const { db } = await loadDB();
    const { value: recipe } = await db.collection('recipes').findOneAndUpdate(
        { ...recipeFilter, _id, 'owner.email': user.email },
        { $set: { share: share ? 1 : 0 } },
        { upsert: false, returnOriginal: false }
    );
    if (!recipe) throw new Error('Recipe not found.');
    return recipe;
});
