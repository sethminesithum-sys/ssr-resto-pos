
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');

const classSessionSchema = new mongoose.Schema(
    {
        sessionId: {
            type: String,
            default: () => randomUUID(),
            unique: true,
            immutable: true
        },

        instituteId: {
            type: String,
            required: true,
            immutable: true
        },

        classId: {
            type: String,
            required: true,
            immutable: true
        },

        sessionDate: {
            type: String,
            required: true,
            match: /^\d{4}-\d{2}-\d{2}$/,
            immutable: true
        },

        startedAt: {
            type: Date,
            default: Date.now,
            immutable: true
        },

        endedAt: {
            type: Date,
            default: null
        },

        startedBy: {
            type: String,
            required: true,
            immutable: true
        },

        endedBy: {
            type: String,
            default: null
        },

        status: {
            type: String,
            enum: ['active', 'closed'],
            default: 'active'
        }
    },
    {
        timestamps: true,
        collection: 'class_sessions'
    }
);

classSessionSchema.index(
    {
        instituteId: 1,
        classId: 1
    },
    {
        unique: true,
        partialFilterExpression: {
            status: 'active'
        }
    }
);

classSessionSchema.index({
    instituteId: 1,
    sessionDate: -1,
    classId: 1
});

module.exports = function getClassSessionModel(connection) {
    return connection.models.ClassSession ||
        connection.model('ClassSession', classSessionSchema);
};
