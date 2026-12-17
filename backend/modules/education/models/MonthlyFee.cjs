
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');

const moneyField = (defaultValue) => ({
  type: Number,
  required: true,
  min: 0,
  default: defaultValue,
  validate: {
    validator: Number.isSafeInteger,
    message: 'Invalid money amount'
  }
});

const monthlyFeeSchema = new mongoose.Schema(
  {
    feeId: {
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

    classId: {
      type: String,
      required: true,
      immutable: true
    },

    enrollmentId: {
      type: String,
      required: true,
      immutable: true
    },

    billingMonth: {
      type: String,
      required: true,
      match: /^\d{4}-(0[1-9]|1[0-2])$/,
      immutable: true
    },

    baseFeeCents: moneyField(undefined),

    discountCents: moneyField(0),

    paidCents: moneyField(0),

    currency: {
      type: String,
      enum: ['LKR'],
      default: 'LKR',
      immutable: true
    },

    discountReason: {
      type: String,
      trim: true,
      maxlength: 250,
      default: ''
    },

    dueDate: {
      type: Date,
      default: null
    },

    createdBy: {
      type: String,
      required: true,
      immutable: true
    }
  },
  {
    timestamps: true,
    collection: 'monthly_fees',
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

monthlyFeeSchema.pre('validate', function () {
  if (this.discountCents > this.baseFeeCents) {
    this.invalidate(
      'discountCents',
      'Discount cannot exceed base fee'
    );
  }

  if (
    this.paidCents >
    this.baseFeeCents - this.discountCents
  ) {
    this.invalidate(
      'paidCents',
      'Payment cannot exceed payable fee'
    );
  }
});

monthlyFeeSchema.virtual('payableCents').get(function () {
  return this.baseFeeCents - this.discountCents;
});

monthlyFeeSchema.virtual('balanceCents').get(function () {
  return this.payableCents - this.paidCents;
});

monthlyFeeSchema.virtual('status').get(function () {
  if (this.payableCents === 0) return 'waived';
  if (this.balanceCents === 0) return 'paid';
  if (this.paidCents > 0) return 'partial';
  return 'unpaid';
});

monthlyFeeSchema.index(
  {
    instituteId: 1,
    studentId: 1,
    classId: 1,
    billingMonth: 1
  },
  {
    unique: true
  }
);

monthlyFeeSchema.index({
  instituteId: 1,
  billingMonth: 1,
  classId: 1
});

module.exports = function getMonthlyFeeModel(connection) {
  return connection.models.MonthlyFee ||
    connection.model('MonthlyFee', monthlyFeeSchema);
};
