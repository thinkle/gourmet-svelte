import { randomBytes } from 'crypto';
import { loadDB } from './mongoConnect.js';
import {
    getSharedRecipeRequest, setRecipeSharingRequest,
    getRecipeShareGrantRequest, setRecipeShareGrantRequest,
} from '../requests/index.js';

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

const shareGrants = 'recipe_share_grants';
const tokenPattern = /^[a-f0-9]{64}$/;

export async function getSharedRecipe(_user, { _id, token }) {
    checkId(_id);
    if (token !== undefined && (typeof token !== 'string' || !tokenPattern.test(token))) {
        throw new Error('Recipe not found.');
    }
    const { db } = await loadDB();
    let access;
    if (token === undefined) {
        access = { share: { $in: [true, 1], $not: { $type: 'array' } } };
    } else {
        const grant = await db.collection(shareGrants).findOne({ _id, token });
        if (!grant) throw new Error('Recipe not found.');
        access = { 'owner.email': grant.owner };
    }
    const recipe = await db.collection('recipes').findOne(
        { ...recipeFilter, _id, ...access },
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


// Grants for newly generated URLs live apart from recipe rows, so a save
// from the current or legacy app cannot grant access or undo a revocation.
async function ownerGrants(user, _id) {
    if (typeof user?.email !== 'string' || !user.email) throw new Error('Sign in to manage share links.');
    checkId(_id);
    const { db } = await loadDB();
    const recipe = await db.collection('recipes').findOne(
        { ...recipeFilter, _id, 'owner.email': user.email },
        { projection: { _id: 1 } }
    );
    if (!recipe) throw new Error('Recipe not found.');
    return db.collection(shareGrants);
}

getRecipeShareGrantRequest.setRequestHandler(async (user, { _id }) => {
    const grants = await ownerGrants(user, _id);
    const grant = await grants.findOne({ _id, owner: user.email });
    return { token: grant?.token ?? null };
});

setRecipeShareGrantRequest.setRequestHandler(async (user, { _id, share }) => {
    if (typeof share !== 'boolean') throw new Error('Choose whether to share the recipe.');
    const grants = await ownerGrants(user, _id);
    const key = { _id, owner: user.email };
    if (!share) {
        await grants.deleteOne(key);
        return { token: null };
    }
    const { value: grant } = await grants.findOneAndUpdate(
        key,
        { $setOnInsert: { token: randomBytes(32).toString('hex') } },
        { upsert: true, returnOriginal: false }
    );
    return { token: grant.token };
});
