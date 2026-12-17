
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');

const attendanceSchema = new mongoose.Schema(
  {
    attendanceId: {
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

    sessionId: {
      type: String,
      required: true,
      immutable: true
    },

    attendanceDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      immutable: true
    },

    markedAt: {
      type: Date,
      default: Date.now,
      immutable: true
    },

    status: {
      type: String,
      enum: ['present', 'late', 'absent', 'excused'],
      default: 'present'
    },

    method: {
      type: String,
      enum: ['qr', 'manual'],
      required: true
    },

    markedBy: {
      type: String,
      required: true,
      immutable: true
    },

    notes: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ''
    },

    smsStatus: {
      type: String,
      enum: [
        'not_requested',
        'pending',
        'sent',
        'failed'
      ],
      default: 'not_requested'
    }
  },
  {
    timestamps: true,
    collection: 'attendance'
  }
);

attendanceSchema.index(
  {
    instituteId: 1,
    classId: 1,
    sessionId: 1,
    studentId: 1
  },
  {
    unique: true
  }
);

attendanceSchema.index({
  instituteId: 1,
  attendanceDate: 1,
  classId: 1
});

attendanceSchema.index({
  instituteId: 1,
  studentId: 1,
  attendanceDate: -1
});

module.exports = function getAttendanceModel(connection) {
  return connection.models.Attendance ||
    connection.model('Attendance', attendanceSchema);
};
