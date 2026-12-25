const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');

const studentAccountSchema = new mongoose.Schema(
  {
    accountId: {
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

    studentId: {
      type: String,
      required: true,
      immutable: true
    },

    passwordHash: {
      type: String,
      select: false,
      required: function () {
        return this.status === 'active';
      },
      match: /^\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}$/
    },

    status: {
      type: String,
      enum: ['pending', 'active', 'suspended'],
      default: 'pending'
    },

    activationTokenHash: {
      type: String,
      select: false
    },

    activationExpiresAt: {
      type: Date,
      default: null
    },

    activatedAt: {
      type: Date,
      default: null
    },

    lastLoginAt: {
      type: Date,
      default: null
    },

    passwordChangedAt: {
      type: Date,
      default: null
    },

    tokenVersion: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  {
    timestamps: true,
    collection: 'student_accounts',

    toJSON: {
      transform: function (doc, ret) {
        delete ret.passwordHash;
        delete ret.activationTokenHash;
        delete ret.__v;
        return ret;
      }
    }
  }
);

studentAccountSchema.index(
  { instituteId: 1, studentId: 1 },
  { unique: true }
);

module.exports = function getStudentAccountModel(connection) {
  return connection.models.StudentAccount ||
    connection.model(
      'StudentAccount',
      studentAccountSchema
    );
};