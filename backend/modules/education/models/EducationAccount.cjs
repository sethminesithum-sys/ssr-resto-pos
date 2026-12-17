const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');

const educationAccountSchema = new mongoose.Schema(
  {
    accountId: {
      type: String,
      default: () => randomUUID(),
      unique: true,
      immutable: true
    },

    accountType: {
      type: String,
      enum: ['individual_teacher', 'institute'],
      required: true,
      immutable: true
    },

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    },

    phone: {
      type: String,
      required: true,
      trim: true,
      match: /^\+?[0-9]{9,15}$/
    },

    passwordHash: {
      type: String,
      required: true,
      select: false,
      match: /^\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}$/
    },

    instituteName: {
      type: String,
      trim: true,
      maxlength: 150,
      required: function () {
        return this.accountType === 'institute';
      }
    },

    instituteIds: {
      type: [String],
      default: []
    },

    role: {
      type: String,
      enum: [
        'owner',
        'teacher',
        'cashier',
        'staff'
      ],
      default: 'owner'
    },

    status: {
      type: String,
      enum: [
        'pending',
        'active',
        'suspended',
        'disabled'
      ],
      default: 'pending'
    },

    emailVerified: {
      type: Boolean,
      default: false
    },

    approvedAt: {
      type: Date,
      default: null
    },

    approvedBy: {
      type: String,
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
    collection: 'education_accounts',
    toJSON: {
      transform: function (doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      }
    }
  }
);

educationAccountSchema.index({
  accountType: 1,
  status: 1
});

educationAccountSchema.index({
  instituteIds: 1,
  status: 1
});

module.exports = function getEducationAccountModel(connection) {
  return connection.models.EducationAccount ||
    connection.model(
      'EducationAccount',
      educationAccountSchema
    );
};