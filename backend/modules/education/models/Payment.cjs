
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');

const idField = () => ({
  type: String,
  required: true,
  immutable: true,
  trim: true
});

const moneyField = (min = 0) => ({
  type: Number,
  required: true,
  immutable: true,
  min,
  validate: {
    validator: Number.isSafeInteger,
    message: 'Invalid money amount'
  }
});

const paymentSchema = new mongoose.Schema(
  {
    paymentId: {
      type: String,
      default: () => randomUUID(),
      unique: true,
      immutable: true
    },

    instituteId: idField(),

    studentId: idField(),

    classId: idField(),

    feeId: idField(),

    enrollmentId: idField(),

    idempotencyKey: idField(),

    receiptNumber: {
      type: String,
      default: () => 'SSR-RCP-' + randomUUID(),
      immutable: true
    },

    billingMonth: {
      type: String,
      required: true,
      immutable: true,
      match: /^\d{4}-(0[1-9]|1[0-2])$/
    },

    amountCents: moneyField(1),

    balanceBeforeCents: moneyField(),

    balanceAfterCents: moneyField(),

    currency: {
      type: String,
      enum: ['LKR'],
      default: 'LKR',
      immutable: true
    },

    paymentMethod: {
      type: String,
      enum: ['cash', 'bank_transfer', 'card'],
      required: true,
      immutable: true
    },

    referenceNumber: {
      type: String,
      trim: true,
      maxlength: 150,
      default: '',
      immutable: true
    },

    receivedBy: idField(),

    paidAt: {
      type: Date,
      default: Date.now,
      immutable: true
    },

    notes: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
      immutable: true
    }
  },
  {
    timestamps: true,
    collection: 'payments'
  }
);

paymentSchema.pre('validate', function () {
  if (
    this.amountCents > this.balanceBeforeCents ||
    this.balanceAfterCents !==
      this.balanceBeforeCents - this.amountCents
  ) {
    this.invalidate(
      'balanceAfterCents',
      'Invalid payment balance'
    );
  }
});

paymentSchema.index(
  { instituteId: 1, receiptNumber: 1 },
  { unique: true }
);

paymentSchema.index(
  { instituteId: 1, idempotencyKey: 1 },
  { unique: true }
);

paymentSchema.index({
  instituteId: 1,
  studentId: 1,
  paidAt: -1
});

paymentSchema.index({
  instituteId: 1,
  billingMonth: 1,
  classId: 1
});

paymentSchema.index({
  instituteId: 1,
  paidAt: -1
});

module.exports = function getPaymentModel(connection) {
  return connection.models.Payment ||
    connection.model('Payment', paymentSchema);
};
