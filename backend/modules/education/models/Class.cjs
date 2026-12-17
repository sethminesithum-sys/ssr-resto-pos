
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');

const classSchema = new mongoose.Schema(
  {
    instituteId: {
      type: String,
      required: true,
      immutable: true,
      index: true
    },

    classId: {
      type: String,
      default: () => randomUUID(),
      immutable: true,
      unique: true
    },

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },

    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },

    grade: {
      type: Number,
      required: true,
      enum: [6, 7, 8, 9, 10, 11, 12, 13]
    },

    batch: {
      type: String,
      trim: true,
      maxlength: 100,
      default: 'Main'
    },

    monthlyFeeCents: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: 'Invalid monthly fee'
      }
    },

    currency: {
      type: String,
      enum: ['LKR'],
      default: 'LKR',
      immutable: true
    },

    type: {
      type: String,
      enum: ['physical', 'online', 'hybrid'],
      default: 'physical'
    },

    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active'
    }
  },
  {
    timestamps: true,
    collection: 'classes'
  }
);

classSchema.index({
  instituteId: 1,
  grade: 1,
  status: 1
});

module.exports = function getClassModel(connection) {
  return connection.models.Class ||
    connection.model('Class', classSchema);
};
