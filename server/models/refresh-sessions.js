const mongoose = require('mongoose');

const RefreshSessionSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    tokenHash: {
        type: String,
        required: true,
        unique: true
    },
    previousTokenHashes: {
        type: [String],
        default: []
    },
    expiresAt: {
        type: Date,
        required: true,
        index: { expires: 0 }
    },
    revokedAt: {
        type: Date,
        default: null
    }
}, { timestamps: true });

RefreshSessionSchema.index({ previousTokenHashes: 1 });

module.exports = mongoose.model('RefreshSession', RefreshSessionSchema);
