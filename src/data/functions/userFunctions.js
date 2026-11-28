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

const cache =  (f) => async (user,params)=>{
    let result = await f(user, params);
    userCache[user.email] = result;
    return {
        ...userCache[user.email],
        ...result
    };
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

markUserNotNewRequest.setRequestHandler(
    cache(async function (user, params) {
        console.log('markUserNotNew Upated!')
        //let result = await updateOne('users',{_id:user.dbUser._id},{$set:{newUser:false}});
        user.dbUser.newUser = false;
        let result = await replaceOne('users',{_id:user.dbUser._id},user.dbUser);
        console.log('markUserNotNew Upated!',result)
        return user
    })
);
                                
setNameRequest.setRequestHandler(
    cache(async function (user, params) {
        //let result = await updateOne('users',{_id:user.dbUser._id},{$set:{name:params.name}});
        user.dbUser.name = params.name;
        user.name = params.name
        let result = await replaceOne('users',{_id:user.dbUser._id},user.dbUser);
        return user;
    })
);

