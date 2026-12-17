
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');

const subscriptionSchema = new mongoose.Schema(
  {
    subscriptionId: {
      type: String,
      default: () => randomUUID(),
      unique: true,
      immutable: true
    },

    accountId: {
      type: String,
      required: true,
      unique: true,
      immutable: true
    },

    plan: {
      type: String,
      enum: ['trial', 'starter', 'professional', 'enterprise'],
      default: 'trial'
    },

    status: {
      type: String,
      enum: [
        'pending',
        'trial',
        'active',
        'expired',
        'suspended',
        'cancelled'
      ],
      default: 'pending'
    },

    monthlyPriceCents: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: Number.isSafeInteger
    },

    currency: {
      type: String,
      enum: ['LKR'],
      default: 'LKR'
    },

    billingCycle: {
      type: String,
      enum: ['monthly', 'yearly'],
      default: 'monthly'
    },

    trialStartedAt: {
      type: Date,
      default: null
    },

    trialExpiresAt: {
      type: Date,
      default: null
    },

    currentPeriodStart: {
      type: Date,
      default: null
    },

    currentPeriodEnd: {
      type: Date,
      default: null
    },

    lastPaymentAt: {
      type: Date,
      default: null
    },

    suspendedAt: {
      type: Date,
      default: null
    },

    suspensionReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ''
    },

    cancelledAt: {
      type: Date,
      default: null
    },

    autoRenew: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true,
    collection: 'education_subscriptions'
  }
);

subscriptionSchema.pre('validate', function () {
  if (this.status === 'trial') {
    if (!this.trialStartedAt || !this.trialExpiresAt) {
      this.invalidate(
        'trialExpiresAt',
        'Trial start and expiry dates are required'
      );
    } else if (this.trialExpiresAt <= this.trialStartedAt) {
      this.invalidate(
        'trialExpiresAt',
        'Invalid trial expiry date'
      );
    }
  }

  if (this.status === 'active') {
    if (!this.currentPeriodStart || !this.currentPeriodEnd) {
      this.invalidate(
        'currentPeriodEnd',
        'Active subscription requires billing dates'
      );
    } else if (this.currentPeriodEnd <= this.currentPeriodStart) {
      this.invalidate(
        'currentPeriodEnd',
        'Invalid billing period'
      );
    }
  }
});

subscriptionSchema.methods.hasAccess = function () {
  const now = new Date();

  if (this.status === 'trial') {
    return Boolean(
      this.trialStartedAt &&
      this.trialStartedAt <= now &&
      this.trialExpiresAt &&
      this.trialExpiresAt > now
    );
  }

  if (this.status === 'active') {
    return Boolean(
      this.currentPeriodStart &&
      this.currentPeriodStart <= now &&
      this.currentPeriodEnd &&
      this.currentPeriodEnd > now
    );
  }

  return false;
};

subscriptionSchema.index({
  status: 1,
  currentPeriodEnd: 1
});

subscriptionSchema.index({
  status: 1,
  trialExpiresAt: 1
});

module.exports = function getSubscriptionModel(connection) {
  return connection.models.EducationSubscription ||
    connection.model(
      'EducationSubscription',
      subscriptionSchema
    );
};
