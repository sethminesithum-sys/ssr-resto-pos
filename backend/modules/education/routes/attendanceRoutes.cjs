const express = require('express');

const getInstituteModel = require('../models/Institute.cjs');
const getStudentModel = require('../models/Student.cjs');
const getClassModel = require('../models/Class.cjs');
const getEnrollmentModel = require('../models/Enrollment.cjs');
const getClassSessionModel = require('../models/ClassSession.cjs');
const getAttendanceModel = require('../models/Attendance.cjs');

const createEducationAuth = require('../middleware/educationAuth.cjs');

module.exports = function createAttendanceRoutes(connection) {

    const router = express.Router();

    const Institute = getInstituteModel(connection);
    const Student = getStudentModel(connection);
    const Class = getClassModel(connection);
    const Enrollment = getEnrollmentModel(connection);
    const ClassSession = getClassSessionModel(connection);
    const Attendance = getAttendanceModel(connection);

    const {
        requireEducationAuth,
        requireEducationRole
    } = createEducationAuth(connection);

    router.use(requireEducationAuth);
    router.use(requireEducationRole('owner'));

    router.use((req, res, next) => {
        if (req.educationAccount.status !== 'active') {
            return res.status(403).json({
                success: false,
                error: 'Account is not active.'
            });
        }

        res.set('Cache-Control', 'no-store');
        next();
    });

    const validId = value =>
        typeof value === 'string' &&
        value.trim().length > 0 &&
        value.length <= 150;

    // QR Attendance
    router.post('/scan', async (req, res) => {

        try {

            const {
                instituteId,
                sessionId,
                qrToken
            } = req.body || {};

            if (
                !validId(instituteId) ||
                !validId(sessionId) ||
                !validId(qrToken)
            ) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid QR attendance details.'
                });
            }

            const institute = await Institute.findOne({
                instituteId: instituteId.trim(),
                teacherId: req.educationAccount.accountId,
                status: 'active'
            });

            if (!institute) {
                return res.status(404).json({
                    success: false,
                    error: 'Institute not found.'
                });
            }

            const session = await ClassSession.findOne({
                instituteId: institute.instituteId,
                sessionId: sessionId.trim(),
                status: 'active'
            });

            if (!session) {
                return res.status(400).json({
                    success: false,
                    error: 'No active class session.'
                });
            }

            const selectedClass = await Class.findOne({
                instituteId: institute.instituteId,
                classId: session.classId,
                status: 'active'
            });

            if (!selectedClass) {
                return res.status(404).json({
                    success: false,
                    error: 'Class not found.'
                });
            }

            const student = await Student.findOne({
                instituteId: institute.instituteId,
                qrToken: qrToken.trim(),
                status: 'active'
            });

            if (!student) {
                return res.status(404).json({
                    success: false,
                    error: 'Invalid student QR code.'
                });
            }

            const enrollment = await Enrollment.findOne({
                instituteId: institute.instituteId,
                classId: session.classId,
                studentId: student.studentId,
                status: 'active'
            });

            if (!enrollment) {
                return res.status(403).json({
                    success: false,
                    error: 'Student is not enrolled in this class.'
                });
            }

            const attendanceFilter = {
                instituteId: institute.instituteId,
                classId: session.classId,
                sessionId: session.sessionId,
                studentId: student.studentId
            };

            const existing = await Attendance.findOne(
                attendanceFilter
            );

            const studentDetails = {
                studentId: student.studentId,
                fullName: student.fullName,
                grade: student.grade
            };

            if (existing) {
                return res.status(409).json({
                    success: false,
                    alreadyMarked: true,
                    message: 'Attendance already recorded.',
                    student: studentDetails,
                    markedAt: existing.markedAt
                });
            }

            let attendance;

            try {

                attendance = await Attendance.create({
                    ...attendanceFilter,
                    attendanceDate: session.sessionDate,
                    status: 'present',
                    method: 'qr',
                    markedBy: req.educationAccount.accountId,
                    smsStatus: 'not_requested'
                });

            } catch (error) {

                if (error.code === 11000) {
                    return res.status(409).json({
                        success: false,
                        alreadyMarked: true,
                        message: 'Attendance already recorded.',
                        student: studentDetails
                    });
                }

                throw error;
            }

            return res.status(201).json({
                success: true,
                message: 'Attendance marked successfully.',
                student: studentDetails,
                className: selectedClass.name,
                attendance: {
                    sessionId: attendance.sessionId,
                    attendanceDate: attendance.attendanceDate,
                    markedAt: attendance.markedAt,
                    status: attendance.status,
                    method: attendance.method,
                    smsStatus: attendance.smsStatus
                }
            });

        } catch (error) {

            console.error(
                'QR attendance failed:',
                error.name
            );

            return res.status(500).json({
                success: false,
                error: 'Unable to mark attendance.'
            });
        }
    });

    return router;
};