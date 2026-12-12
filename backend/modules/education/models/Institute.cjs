
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');

const instituteSchema = new mongoose.Schema(
  {
    instituteId: {
      type: String,
      default: () => randomUUID(),
      unique: true,
      immutable: true
    },

    teacherId: {
      type: String,
      required: true,
      immutable: true,
      index: true
    },

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },

    location: {
      type: String,
      trim: true,
      maxlength: 250
    },

    type: {
      type: String,
      enum: ['physical', 'online', 'hybrid'],
      default: 'physical'
    },

    grades: {
      type: [{
        type: Number,
        enum: [6, 7, 8, 9, 10, 11, 12, 13]
      }],
      default: [6, 7, 8, 9, 10, 11, 12, 13]
    },

    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active'
    }
  },
  {
    timestamps: true,
    collection: 'institutes'
  }
);

instituteSchema.index({
  teacherId: 1,
  status: 1
});

module.exports = function getInstituteModel(connection) {
  return connection.models.Institute ||
    connection.model('Institute', instituteSchema);
};
