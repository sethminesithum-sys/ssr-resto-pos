
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');

const studentSchema = new mongoose.Schema(
  {
    instituteId: {
      type: String,
      required: true,
      immutable: true,
      index: true
    },

    studentId: {
      type: String,
      default: () => 'SSR-' + randomUUID(),
      immutable: true
    },

    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },

    grade: {
      type: Number,
      required: true,
      enum: [6, 7, 8, 9, 10, 11, 12, 13]
    },

    guardianName: {
      type: String,
      trim: true,
      maxlength: 150
    },

    guardianPhone: {
      type: String,
      trim: true,
      match: /^(?:0|\+94)[0-9]{9}$/
    },
        studentWhatsApp: {
      type: String,
      trim: true,
      maxlength: 20,
      match: /^(?:0|\+94)[0-9]{9}$/
    },

    examType: {
      type: String,
      enum: ['OL', 'AL']
    },

    examYear: {
      type: Number,
      min: 2000,
      max: 2100,
      validate: Number.isInteger
    },

    motherPhone: { type: String, trim: true, match: /^(?:0|\+94)[0-9]{9}$/ },
    fatherPhone: { type: String, trim: true, match: /^(?:0|\+94)[0-9]{9}$/ },
    motherName: { type: String, trim: true, maxlength: 150 },
    fatherName: { type: String, trim: true, maxlength: 150 },
    academicYear: { type: Number, min: 2000, max: 2100, validate: Number.isInteger },
    olYear: { type: Number, min: 2000, max: 2100, validate: Number.isInteger },
    alYear: { type: Number, min: 2000, max: 2100, validate: Number.isInteger },
    qrToken: {
      type: String,
      default: () => randomUUID(),
      unique: true,
      immutable: true
    },

    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active'
    }
  },
  {
    timestamps: true,
    collection: 'students'
  }
);

studentSchema.index(
  { instituteId: 1, studentId: 1 },
  { unique: true }
);

studentSchema.index({
  instituteId: 1,
  grade: 1,
  status: 1
});

module.exports = function getStudentModel(connection) {
  return connection.models.Student ||
    connection.model('Student', studentSchema);
};
