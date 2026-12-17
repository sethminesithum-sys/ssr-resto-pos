
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');

const enrollmentSchema = new mongoose.Schema(
  {
    enrollmentId: {
      type: String,
      default: () => randomUUID(),
      immutable: true,
      unique: true
    },

    instituteId: {
      type: String,
      required: true,
      immutable: true,
      index: true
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

    enrolledAt: {
      type: Date,
      default: Date.now,
      immutable: true
    },

    feeOverrideCents: {
      type: Number,
      default: null,
      min: 0,
      validate: {
        validator: value =>
          value === null || Number.isSafeInteger(value),
        message: 'Invalid fee override'
      }
    },

    status: {
      type: String,
      enum: ['active', 'inactive', 'completed'],
      default: 'active'
    }
  },
  {
    timestamps: true,
    collection: 'enrollments'
  }
);

enrollmentSchema.index(
  {
    instituteId: 1,
    studentId: 1,
    classId: 1
  },
  {
    unique: true
  }
);

enrollmentSchema.index({
  instituteId: 1,
  classId: 1,
  status: 1
});

module.exports = function getEnrollmentModel(connection) {
  return connection.models.Enrollment ||
    connection.model('Enrollment', enrollmentSchema);
};
