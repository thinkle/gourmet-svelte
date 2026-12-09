import { Request } from './remoteRequest.js';

export const getRecipeShareGrantRequest = Request({
    name: 'getRecipeShareGrant',
    requestDef: { _id: '' },
    responseDef: {}, // { token: string | null }
});

export const setRecipeShareGrantRequest = Request({
    name: 'setRecipeShareGrant',
    requestDef: { _id: '', share: true },
    responseDef: {}, // { token: string | null }
});
