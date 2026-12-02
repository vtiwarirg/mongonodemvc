const crypto = require('crypto');
const userModel = require('../models/users');
const RefreshSession = require('../models/refresh-sessions');
const passport = require('passport');

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function hashRefreshToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

async function createRefreshSession(userId) {
    const refreshToken = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);
    await new RefreshSession({
        userId,
        tokenHash: hashRefreshToken(refreshToken),
        expiresAt
    }).save();

    return refreshToken;
}

function sendTokens(res, user, refreshToken) {
    return res.status(200).json({
        token: user.generateJwt(),
        refreshToken,
        tokenType: 'Bearer',
        expiresIn: ACCESS_TOKEN_TTL_SECONDS
    });
}

module.exports = {
    async register(req, res, next) {
        const newUser = new userModel();

        try {
            newUser.name = req.body && req.body.name;
            newUser.email = req.body && req.body.email;
            await newUser.setPassword(req.body && req.body.password);
            await newUser.save();
            const refreshToken = await createRefreshSession(newUser._id);
            return sendTokens(res, newUser, refreshToken);
        } catch (err) {
            if (err.name === 'ValidationError' || err instanceof TypeError || err.code === 11000) {
                return res.status(400).json({
                    message: err.message || 'Registration failed'
                });
            }
            return next(err);
        }
    },

    login(req, res, next) {
        return passport.authenticate('local', async function (err, authenticatedUser, info) {
            if (err) {
                return next(err);
            }
            if (!authenticatedUser) {
                return res.status(401).json(info);
            }

            try {
                const refreshToken = await createRefreshSession(authenticatedUser._id);
                return sendTokens(res, authenticatedUser, refreshToken);
            } catch (sessionError) {
                return next(sessionError);
            }
        })(req, res, next);
    },

    async refresh(req, res, next) {
        const refreshToken = req.body && req.body.refreshToken;
        if (typeof refreshToken !== 'string' || refreshToken.length > 256) {
            return res.status(400).json({ message: 'A valid refreshToken is required' });
        }

        const tokenHash = hashRefreshToken(refreshToken);
        const now = new Date();

        try {
            const session = await RefreshSession.findOne({ tokenHash });
            if (!session) {
                const replayedSession = await RefreshSession.findOne({
                    previousTokenHashes: tokenHash,
                    revokedAt: null
                });
                if (replayedSession) {
                    await RefreshSession.updateOne(
                        { _id: replayedSession._id, revokedAt: null },
                        { $set: { revokedAt: now } }
                    );
                }
                return res.status(401).json({ message: 'Invalid or expired refresh token' });
            }

            if (session.revokedAt || session.expiresAt <= now) {
                return res.status(401).json({ message: 'Invalid or expired refresh token' });
            }

            const user = await userModel.findById(session.userId);
            if (!user) {
                await RefreshSession.updateOne(
                    { _id: session._id, revokedAt: null },
                    { $set: { revokedAt: now } }
                );
                return res.status(401).json({ message: 'Invalid or expired refresh token' });
            }

            const nextRefreshToken = crypto.randomBytes(32).toString('base64url');
            const rotatedSession = await RefreshSession.findOneAndUpdate(
                {
                    _id: session._id,
                    tokenHash,
                    revokedAt: null,
                    expiresAt: { $gt: now }
                },
                {
                    $set: { tokenHash: hashRefreshToken(nextRefreshToken) },
                    $push: { previousTokenHashes: tokenHash }
                },
                { new: true }
            );

            if (!rotatedSession) {
                const replayedSession = await RefreshSession.findOne({
                    _id: session._id,
                    previousTokenHashes: tokenHash,
                    revokedAt: null
                });
                if (replayedSession) {
                    await RefreshSession.updateOne(
                        { _id: replayedSession._id, revokedAt: null },
                        { $set: { revokedAt: now } }
                    );
                }
                return res.status(401).json({ message: 'Invalid or expired refresh token' });
            }

            return sendTokens(res, user, nextRefreshToken);
        } catch (err) {
            return next(err);
        }
    },

    async logout(req, res, next) {
        const refreshToken = req.body && req.body.refreshToken;
        if (typeof refreshToken !== 'string' || refreshToken.length > 256) {
            return res.status(400).json({ message: 'A valid refreshToken is required' });
        }

        const tokenHash = hashRefreshToken(refreshToken);
        try {
            await RefreshSession.updateOne(
                {
                    $or: [
                        { tokenHash },
                        { previousTokenHashes: tokenHash }
                    ],
                    revokedAt: null
                },
                { $set: { revokedAt: new Date() } }
            );
            return res.status(204).end();
        } catch (err) {
            return next(err);
        }
    },

    async profile(req, res, next) {
        if (!req.payload || !req.payload._id) {
            return res.status(401).json({
                message: 'UnauthorizedError: private profile'
            });
        }

        try {
            const profile = await userModel.findById(req.payload._id);
            if (!profile) {
                return res.status(404).json({ message: 'User not found' });
            }
            return res.status(200).json({
                _id: profile._id,
                name: profile.name,
                email: profile.email
            });
        } catch (err) {
            return next(err);
        }
    }
};
