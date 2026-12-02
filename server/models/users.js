const crypto = require('crypto');
const argon2 = require('argon2');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { promisify } = require('util');
const pbkdf2 = promisify(crypto.pbkdf2);
const SECRET_KEY = process.env.JWT_SECRET;
const ARGON2_OPTIONS = {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1
};
const ARGON2_REHASH_OPTIONS = {
    memoryCost: ARGON2_OPTIONS.memoryCost,
    timeCost: ARGON2_OPTIONS.timeCost,
    parallelism: ARGON2_OPTIONS.parallelism
};
const LEGACY_PASSWORD_HASH_ITERATIONS = 1000;

if (!SECRET_KEY) {
    throw new Error('JWT_SECRET must be set before the application starts');
}
const UserSchema = mongoose.Schema({
    email: {
        type: String,
        unique: true,
        required: true
    },
    name: {
        type: String,
        required: true
    },
    passwordHash: String,
    hash: String,
    salt: String,
    hashIterations: Number
});

UserSchema.methods.setPassword = async function (password) {
    if (typeof password !== 'string' || password.length === 0) {
        throw new TypeError('Password must be a non-empty string');
    }

    this.passwordHash = await argon2.hash(password, ARGON2_OPTIONS);
    this.hash = undefined;
    this.salt = undefined;
    this.hashIterations = undefined;
};

UserSchema.methods.validPassword = async function (password) {
    if (typeof password !== 'string') {
        return false;
    }

    if (this.passwordHash) {
        return argon2.verify(this.passwordHash, password);
    }
    if (!this.salt || !this.hash) {
        return false;
    }

    const iterations = this.hashIterations || LEGACY_PASSWORD_HASH_ITERATIONS;
    const hash = (await pbkdf2(password, this.salt, iterations, 64, 'sha512')).toString('hex');
    const actual = Buffer.from(this.hash, 'hex');
    const expected = Buffer.from(hash, 'hex');
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
};

UserSchema.methods.needsPasswordRehash = function () {
    return !this.passwordHash
        || !this.passwordHash.startsWith('$argon2id$')
        || argon2.needsRehash(this.passwordHash, ARGON2_REHASH_OPTIONS);
};

UserSchema.methods.generateJwt = function () {
    return jwt.sign({
        _id: this._id,
        email: this.email,
        name: this.name,
    }, SECRET_KEY, {
        algorithm: 'HS256',
        expiresIn: '15m'
    });
};

const User = module.exports = mongoose.model('User', UserSchema);