const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret-that-is-only-used-by-the-test-suite';

const User = require('../server/models/users');
const RefreshSession = require('../server/models/refresh-sessions');
const usersController = require('../server/controllers/users');

test('Argon2id verifies passwords and upgrades legacy PBKDF2 hashes', async () => {
    const user = new User({
        email: 'test@example.com',
        name: 'Test User'
    });

    const salt = crypto.randomBytes(16).toString('hex');
    user.salt = salt;
    user.hash = crypto.pbkdf2Sync('correct-password', salt, 1000, 64, 'sha512').toString('hex');

    assert.equal(await user.validPassword('correct-password'), true);
    assert.equal(await user.validPassword('incorrect-password'), false);
    assert.equal(user.needsPasswordRehash(), true);

    await user.setPassword('correct-password');
    assert.equal(await user.validPassword('correct-password'), true);
    assert.equal(await user.validPassword('incorrect-password'), false);
    assert.match(user.passwordHash, /^\$argon2id\$/);
    assert.equal(user.hash, undefined);
    assert.equal(user.salt, undefined);
    assert.equal(user.needsPasswordRehash(), false);
});

test('Argon2id upgrades users with the previous PBKDF2 work factor', async () => {
    const user = new User({
        email: 'legacy@example.com',
        name: 'Legacy User'
    });

    user.salt = crypto.randomBytes(16).toString('hex');
    user.hashIterations = 220000;
    user.hash = crypto.pbkdf2Sync(
        'correct-password',
        user.salt,
        user.hashIterations,
        64,
        'sha512'
    ).toString('hex');

    assert.equal(await user.validPassword('correct-password'), true);
    assert.equal(user.needsPasswordRehash(), true);

    await user.setPassword('correct-password');
    assert.equal(await user.validPassword('correct-password'), true);
    assert.equal(user.needsPasswordRehash(), false);
});

test('generated access JWT contains the user identity and expires in 15 minutes', () => {
    const user = new User({
        _id: '507f1f77bcf86cd799439011',
        email: 'test@example.com',
        name: 'Test User'
    });

    const token = user.generateJwt();
    assert.equal(typeof token, 'string');
    const payload = jwt.decode(token);
    assert.equal(payload._id, user._id.toString());
    assert.equal(payload.exp - payload.iat, 15 * 60);
});

test('refresh rotates the token and returns a new access token', async () => {
    const oldFindOne = RefreshSession.findOne;
    const oldFindOneAndUpdate = RefreshSession.findOneAndUpdate;
    const oldFindById = User.findById;
    const oldTokenHash = crypto.createHash('sha256').update('old-refresh-token').digest('hex');
    let update;
    const session = {
        _id: 'session-id',
        userId: '507f1f77bcf86cd799439011',
        expiresAt: new Date(Date.now() + 60_000),
        revokedAt: null
    };
    const user = { generateJwt: () => 'new-access-token' };
    const response = {
        statusCode: null,
        body: null,
        status(statusCode) {
            this.statusCode = statusCode;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };

    RefreshSession.findOne = async () => session;
    RefreshSession.findOneAndUpdate = async (query, changes) => {
        update = { query, changes };
        return session;
    };
    User.findById = async () => user;

    try {
        await usersController.refresh({ body: { refreshToken: 'old-refresh-token' } }, response, (err) => {
            throw err;
        });
    } finally {
        RefreshSession.findOne = oldFindOne;
        RefreshSession.findOneAndUpdate = oldFindOneAndUpdate;
        User.findById = oldFindById;
    }

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.token, 'new-access-token');
    assert.notEqual(response.body.refreshToken, 'old-refresh-token');
    assert.equal(
        update.changes.$set.tokenHash,
        crypto.createHash('sha256').update(response.body.refreshToken).digest('hex')
    );
    assert.equal(update.changes.$push.previousTokenHashes, oldTokenHash);
});

test('reusing a rotated refresh token revokes its session', async () => {
    const oldFindOne = RefreshSession.findOne;
    const oldUpdateOne = RefreshSession.updateOne;
    let revoked = false;
    const response = {
        statusCode: null,
        status(statusCode) {
            this.statusCode = statusCode;
            return this;
        },
        json() {
            return this;
        }
    };

    RefreshSession.findOne = async (query) => query.tokenHash
        ? null
        : { _id: 'session-id' };
    RefreshSession.updateOne = async () => {
        revoked = true;
    };

    try {
        await usersController.refresh({ body: { refreshToken: 'replayed-refresh-token' } }, response, (err) => {
            throw err;
        });
    } finally {
        RefreshSession.findOne = oldFindOne;
        RefreshSession.updateOne = oldUpdateOne;
    }

    assert.equal(response.statusCode, 401);
    assert.equal(revoked, true);
});
