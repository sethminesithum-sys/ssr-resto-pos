const express = require('express');

const getInstituteModel = require('../models/Institute.cjs');
const getStudentModel = require('../models/Student.cjs');
const getClassModel = require('../models/Class.cjs');
const getEnrollmentModel = require('../models/Enrollment.cjs');
const createEducationAuth = require('../middleware/educationAuth.cjs');

module.exports = function createEnrollmentRoutes(connection) {
    const router = express.Router();

    const Institute = getInstituteModel(connection);
    const Student = getStudentModel(connection);
    const Class = getClassModel(connection);
    const Enrollment = getEnrollmentModel(connection);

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

    async function findOwnedInstitute(req, instituteId) {
        return Institute.findOne({
            instituteId: instituteId.trim(),
            teacherId: req.educationAccount.accountId,
            status: 'active'
        });
    }

    // Enroll Student in Class
    router.post('/', async (req, res) => {
        try {
            const {
                instituteId,
                studentId,
                classId
            } = req.body || {};

            if (
                !validId(instituteId) ||
                !validId(studentId) ||
                !validId(classId)
            ) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid enrollment details.'
                });
            }

            const institute = await findOwnedInstitute(
                req,
                instituteId
            );

            if (!institute) {
                return res.status(404).json({
                    success: false,
                    error: 'Institute not found.'
                });
            }

            const [student, selectedClass] = await Promise.all([
                Student.findOne({
                    instituteId: institute.instituteId,
                    studentId: studentId.trim(),
                    status: 'active'
                }),

                Class.findOne({
                    instituteId: institute.instituteId,
                    classId: classId.trim(),
                    status: 'active'
                })
            ]);

            if (!student || !selectedClass) {
                return res.status(404).json({
                    success: false,
                    error: 'Student or class not found.'
                });
            }

            if (student.grade !== selectedClass.grade) {
                return res.status(400).json({
                    success: false,
                    error: 'Student and class grades do not match.'
                });
            }

            const existing = await Enrollment.findOne({
                instituteId: institute.instituteId,
                studentId: student.studentId,
                classId: selectedClass.classId
            });

            if (existing) {
                return res.status(409).json({
                    success: false,
                    error: 'Student is already enrolled.'
                });
            }

            const enrollment = await Enrollment.create({
                instituteId: institute.instituteId,
                studentId: student.studentId,
                classId: selectedClass.classId,
                status: 'active'
            });

            return res.status(201).json({
                success: true,
                message: 'Student enrolled successfully.',
                enrollment
            });

        } catch (error) {
            if (error.code === 11000) {
                return res.status(409).json({
                    success: false,
                    error: 'Student is already enrolled.'
                });
            }

            console.error(
                'Enrollment failed:',
                error.name
            );

            return res.status(500).json({
                success: false,
                error: 'Enrollment failed.'
            });
        }
    });

    // Get Institute Enrollments
    router.get('/', async (req, res) => {
        try {
            const {
                instituteId,
                classId,
                studentId
            } = req.query;

            if (
                !validId(instituteId) ||
                (classId !== undefined && !validId(classId)) ||
                (studentId !== undefined && !validId(studentId))
            ) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid query details.'
                });
            }

            const institute = await findOwnedInstitute(
                req,
                instituteId
            );

            if (!institute) {
                return res.status(404).json({
                    success: false,
                    error: 'Institute not found.'
                });
            }

            const filter = {
                instituteId: institute.instituteId
            };

            if (classId !== undefined) {
                filter.classId = classId.trim();
            }

            if (studentId !== undefined) {
                filter.studentId = studentId.trim();
            }

            const enrollments = await Enrollment.find(filter)
                .select(
                    'enrollmentId instituteId studentId classId enrolledAt status'
                )
                .sort({ createdAt: -1 })
                .limit(500)
                .lean();

            return res.json({
                success: true,
                count: enrollments.length,
                enrollments
            });

        } catch (error) {
            console.error(
                'Enrollment list failed:',
                error.name
            );

            return res.status(500).json({
                success: false,
                error: 'Unable to load enrollments.'
            });
        }
    });

    return router;
};