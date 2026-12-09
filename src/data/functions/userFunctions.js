import {insertOne,queryCollection,getOne,loadDB,replaceOne} from './mongoConnect.js';
import {
    getUserRequest,
    acceptLinkedAccountRequest,
    setLinkedAccountsRequest,
    addLinkedAccountsRequest,
    setNameRequest,
    markUserNotNewRequest,
    removeLinkedAccountRequest,
} from '../requests/index.js';
export const userCache = {
    
}

export async function add (user) {
    return insertOne('users',user)
}

export async function getUser (user) {
    //console.log('getUser!',user);
    if (!user || !user.email) {
        //console.log('No email, return empty user');
        return {}
    } else {
        const query = {
            email : user.email
        }
        let result = await getOne('users',query)
        let invites = await checkForLinkInvites(user.email);
        if (invites && invites.count) {
            invites = invites.result
        } else {
            invites = undefined;
        }
        if (result) {
            //console.log('Got result, use as dbUser',result)
            if (invites) result.invites = invites;
            else delete result.invites;
            userCache[user.email] = result;
            user.dbUser = result;
            //console.log('Found user: ',user);
            return user;
        }
        else {
            console.log('No user exists, adding one...')
            query.newUser = true;
            result = await add(query);
            if (invites) {result.invites = invites;}
            userCache[user.email] = result;
            user.dbUser = result;
            return user;
        }
    }
}

async function getAccountProfile(user) {
    const profile = await getUser(user);
    if (profile.dbUser) profile.account = profile.dbUser.linked || profile.email;
    return profile;
}

getUserRequest.setRequestHandler(getAccountProfile);

async function checkForLinkInvites (email) {
    return queryCollection('users',{linkedAccounts:email})
}


async function writeLinkedAccount(user, update) {
    if (!user?.email) throw new Error('Not signed in');

    const { db } = await loadDB();
    const { value } = await db.collection('users').findOneAndUpdate(
        { email: user.email },
        update,
        { returnOriginal: false }
    );
    if (!value) throw new Error('Account not found');

    return getAccountProfile(user);
}

function inviteAddresses(accounts) {
    if (!Array.isArray(accounts) || accounts.some((email) => typeof email !== 'string')) {
        throw new Error('Expected a list of email addresses');
    }
    return accounts;
}

removeLinkedAccountRequest.setRequestHandler((user) => (
    writeLinkedAccount(user, { $unset: { linked: '' } })
));

acceptLinkedAccountRequest.setRequestHandler(async (user, { account }) => {
    if (!user?.email) throw new Error('Not signed in');
    if (typeof account !== 'string' || !account) throw new Error('Expected an account email');

    const otherAccount = await getOne('users', { email: account });
    if (!Array.isArray(otherAccount?.linkedAccounts) || !otherAccount.linkedAccounts.includes(user.email)) {
        throw new Error('No invitation from this account');
    }
    return writeLinkedAccount(user, { $set: { linked: account } });
});

addLinkedAccountsRequest.setRequestHandler((user, { accounts }) => (
    writeLinkedAccount(user, [{
        $set: {
            linkedAccounts: {
                $reduce: {
                    input: { $concatArrays: [
                        { $cond: [{ $isArray: '$linkedAccounts' }, '$linkedAccounts', []] },
                        { $literal: inviteAddresses(accounts) },
                    ] },
                    initialValue: [],
                    in: {
                        $cond: [
                            { $in: ['$$this', '$$value'] },
                            '$$value',
                            { $concatArrays: ['$$value', ['$$this']] },
                        ],
                    },
                },
            },
        },
    }])
));

setLinkedAccountsRequest.setRequestHandler((user, { accounts }) => (
    writeLinkedAccount(user, { $set: { linkedAccounts: inviteAddresses(accounts) } })
));

markUserNotNewRequest.setRequestHandler(async function (user) {
    const dbUser = { ...user.dbUser, newUser: false };
    await replaceOne('users', { _id: dbUser._id }, dbUser);
    userCache[user.email] = dbUser;
    return { ...user, dbUser };
});
                                
setNameRequest.setRequestHandler(async function (user, { name }) {
    if (!user?.email) throw new Error('Not signed in');
    if (typeof name !== 'string') throw new Error('Display name must be a string');
    const { db } = await loadDB();
    const { value: dbUser } = await db.collection('users').findOneAndUpdate(
        { email: user.email },
        { $set: { name } },
        { returnDocument: 'after' }
    );
    if (!dbUser) throw new Error('Account not found');
    userCache[user.email] = dbUser;
    return { ...user, dbUser, name, account: dbUser.linked || user.email };
});

