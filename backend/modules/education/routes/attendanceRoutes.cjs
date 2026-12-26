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

    async function attendanceContext(req, res, instituteId, sessionId) {
        const institute = await Institute.findOne({
            instituteId: instituteId.trim(),
            teacherId: req.educationAccount.accountId,
            status: 'active'
        });

        if (!institute) {
            res.status(404).json({
                success: false,
                error: 'Institute not found.'
            });
            return null;
        }

        const session = await ClassSession.findOne({
            instituteId: institute.instituteId,
            sessionId: sessionId.trim(),
            status: 'active'
        });

        if (!session) {
            res.status(400).json({
                success: false,
                error: 'No active class session.'
            });
            return null;
        }

        const selectedClass = await Class.findOne({
            instituteId: institute.instituteId,
            classId: session.classId,
            status: 'active'
        });

        if (!selectedClass) {
            res.status(404).json({
                success: false,
                error: 'Class not found.'
            });
            return null;
        }

        return { institute, session, selectedClass };
    }

    // Minimal, authorized roster for the active class session. No QR tokens
    // or guardian contact details are returned.
    router.get('/roster', async (req, res) => {
        try {
            const { instituteId, sessionId } = req.query || {};
            if (!validId(instituteId) || !validId(sessionId)) {
                return res.status(400).json({ success: false, error: 'Choose an active session.' });
            }
            const ctx = await attendanceContext(req, res, instituteId, sessionId);
            if (!ctx) return;
            const { institute, session } = ctx;
            const scope = { instituteId: institute.instituteId, classId: session.classId };
            const enrollments = await Enrollment.find({ ...scope, status: 'active' })
                .select('studentId -_id').limit(5001).lean();
            if (enrollments.length > 5000) {
                return res.status(413).json({ success: false, error: 'Class roster exceeds 5000 enrollments.' });
            }
            const ids = [...new Set(enrollments.map(e => e.studentId))];
            const [students, records] = await Promise.all([
                Student.find({ instituteId: scope.instituteId, studentId: { $in: ids }, status: 'active' })
                    .select('studentId fullName grade -_id').sort({ fullName: 1, studentId: 1 }).lean(),
                Attendance.find({ ...scope, sessionId: session.sessionId, studentId: { $in: ids } })
                    .select('studentId status -_id').limit(5001).lean()
            ]);
            if (records.length > 5000) {
                return res.status(413).json({ success: false, error: 'Too many attendance records. Contact support.' });
            }
            const marked = new Map(records.map(r => [r.studentId, r.status || 'recorded']));
            return res.json({
                success: true, sessionId: session.sessionId, classId: session.classId,
                rows: students.map(s => ({
                    studentId: s.studentId, fullName: s.fullName, grade: s.grade,
                    attendanceStatus: marked.get(s.studentId) || null
                }))
            });
        } catch (error) {
            console.error('Attendance roster failed:', error.name);
            return res.status(500).json({ success: false, error: 'Unable to load class roster.' });
        }
    });

    // Both methods share the same institute, class, enrollment and
    // duplicate checks. The client cannot choose the stored method.
    const markAttendance = method => async (req, res) => {

        try {

            const {
                instituteId,
                sessionId,
                qrToken,
                studentId
            } = req.body || {};

            if (
                !validId(instituteId) ||
                !validId(sessionId) ||
                !validId(method === 'manual' ? studentId : qrToken)
            ) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid attendance details.'
                });
            }

            const ctx = await attendanceContext(req, res, instituteId, sessionId);
            if (!ctx) return;
            const { institute, session, selectedClass } = ctx;

            const student = await Student.findOne({
                instituteId: institute.instituteId,
                ...(method === 'manual' ? { studentId: studentId.trim() } : { qrToken: qrToken.trim() }),
                status: 'active'
            });

            if (!student) {
                return res.status(404).json({
                    success: false,
                    error: method === 'manual' ? 'Active student not found.' : 'Invalid student QR code.'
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
                    method,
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
                'Attendance failed:',
                error.name
            );

            return res.status(500).json({
                success: false,
                error: 'Unable to mark attendance.'
            });
        }
    };

    router.post('/scan', markAttendance('qr'));
    router.post('/manual', markAttendance('manual'));

    return router;
};