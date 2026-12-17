const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');

const auditLogSchema = new mongoose.Schema({
    auditId: {
        type: String,
        default: () => randomUUID(),
        unique: true,
        immutable: true
    },

    instituteId: {
        type: String,
        required: true,
        trim: true,
        immutable: true
    },

    actorId: {
        type: String,
        required: true,
        trim: true,
        immutable: true
    },

    action: {
        type: String,
        required: true,
        immutable: true,
        enum: [
            'STUDENT_REGISTERED',
            'STUDENT_UPDATED',
            'STUDENT_DEACTIVATED',
            'CLASS_CREATED',
            'CLASS_UPDATED',
            'ENROLLMENT_CREATED',
            'ATTENDANCE_MARKED',
            'ATTENDANCE_CORRECTED',
            'PAYMENT_RECEIVED',
            'PAYMENT_CANCELLED',
            'PAYMENT_REFUNDED',
            'RECEIPT_REPRINTED',
            'QR_GENERATED',
            'QR_REGENERATED',
            'REPORT_EXPORTED'
        ]
    },

    targetId: {
        type: String,
        required: true,
        trim: true,
        immutable: true
    },

    targetType: {
        type: String,
        required: true,
        immutable: true,
        enum: [
            'STUDENT',
            'CLASS',
            'ENROLLMENT',
            'ATTENDANCE',
            'PAYMENT',
            'RECEIPT',
            'REPORT'
        ]
    },

    description: {
        type: String,
        trim: true,
        maxlength: 300,
        immutable: true
    },

    createdAt: {
        type: Date,
        default: Date.now,
        immutable: true
    }

}, {
    strict: 'throw',
    versionKey: false
});

auditLogSchema.index({
    instituteId: 1,
    createdAt: -1
});

auditLogSchema.index({
    instituteId: 1,
    targetId: 1,
    createdAt: -1
});

auditLogSchema.index({
    instituteId: 1,
    actorId: 1,
    createdAt: -1
});

module.exports = function getAuditLogModel(connection) {
    return connection.models.EducationAuditLog ||
        connection.model('EducationAuditLog', auditLogSchema);
};