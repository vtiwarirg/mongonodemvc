const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { promisify } = require('util');
const pbkdf2 = promisify(crypto.pbkdf2);
const SECRET_KEY = process.env.JWT_SECRET;
const PASSWORD_HASH_ITERATIONS = 220000;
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
    hash: String,
    salt: String,
    hashIterations: Number
});

UserSchema.methods.setPassword = async function (password) {
    if (typeof password !== 'string' || password.length === 0) {
        throw new TypeError('Password must be a non-empty string');
    }

    this.salt = crypto.randomBytes(16).toString('hex');
    this.hashIterations = PASSWORD_HASH_ITERATIONS;
    this.hash = (await pbkdf2(password, this.salt, this.hashIterations, 64, 'sha512')).toString('hex');
};

UserSchema.methods.validPassword = async function (password) {
    if (typeof password !== 'string' || !this.salt || !this.hash) {
        return false;
    }

    const iterations = this.hashIterations || LEGACY_PASSWORD_HASH_ITERATIONS;
    const hash = (await pbkdf2(password, this.salt, iterations, 64, 'sha512')).toString('hex');
    const actual = Buffer.from(this.hash, 'hex');
    const expected = Buffer.from(hash, 'hex');
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
};

UserSchema.methods.needsPasswordRehash = function () {
    return (this.hashIterations || LEGACY_PASSWORD_HASH_ITERATIONS) < PASSWORD_HASH_ITERATIONS;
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