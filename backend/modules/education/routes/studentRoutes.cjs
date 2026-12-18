const express = require('express');

const getStudentModel = require('../models/Student.cjs');
const getInstituteModel = require('../models/Institute.cjs');
const createEducationAuth = require('../middleware/educationAuth.cjs');

module.exports = function createStudentRoutes(connection) {
    const router = express.Router();

    const Student = getStudentModel(connection);
    const Institute = getInstituteModel(connection);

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

        next();
    });

    // Verify institute ownership
    async function findOwnedInstitute(req, instituteId) {
        if (
            typeof instituteId !== 'string' ||
            !instituteId.trim() ||
            instituteId.length > 100
        ) {
            return null;
        }

        return Institute.findOne({
            instituteId,
            teacherId: req.educationAccount.accountId,
            status: 'active'
        }).lean();
    }

    // Safe student response
    function publicStudent(student) {
        return {
            studentId: student.studentId,
            instituteId: student.instituteId,
            fullName: student.fullName,
            grade: student.grade,
            guardianName: student.guardianName,
            guardianPhone: student.guardianPhone,
            status: student.status,
            createdAt: student.createdAt
        };
    }

    // Register Student
    router.post('/', async (req, res) => {
        try {
            const {
                instituteId,
                fullName,
                grade,
                guardianName = '',
                guardianPhone = ''
            } = req.body || {};

            if (
                typeof fullName !== 'string' ||
                !fullName.trim() ||
                fullName.trim().length > 150 ||
                !Number.isInteger(grade) ||
                grade < 6 ||
                grade > 13 ||
                typeof guardianName !== 'string' ||
                guardianName.length > 150 ||
                typeof guardianPhone !== 'string' ||
                guardianPhone.length > 20 ||
                (
                    guardianPhone.trim() &&
                    !/^(?:0|\+94)[0-9]{9}$/.test(
                        guardianPhone.trim()
                    )
                )
            ) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid student details.'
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

            if (!institute.grades.includes(grade)) {
                return res.status(400).json({
                    success: false,
                    error: 'Grade is not available.'
                });
            }

          const counter = await connection.collection('student_counters')
    .findOneAndUpdate(
        { _id: institute.instituteId },
        { $inc: { sequence: 1 } },
        { upsert: true, returnDocument: 'after' }
    );

const studentId = 'SSR-' + String(counter.sequence).padStart(6, '0');

const student = await Student.create({
    instituteId: institute.instituteId,
    studentId,
    fullName: fullName.trim(),
    grade,
    guardianName: guardianName.trim() || undefined,
    guardianPhone: guardianPhone.trim() || undefined
});

            return res.status(201).json({
                success: true,
                message: 'Student registered successfully.',
                student: publicStudent(student)
            });

        } catch (error) {
            console.error(
                'Student registration failed:',
                error.name
            );

            if (error.name === 'ValidationError') {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid student details.'
                });
            }

            return res.status(500).json({
                success: false,
                error: 'Student registration failed.'
            });
        }
    });

    // List and Search Students
    router.get('/', async (req, res) => {
        try {
            const {
                instituteId,
                search = '',
                grade,
                page = '1'
            } = req.query;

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

            if (
                typeof search !== 'string' ||
                search.length > 150 ||
                typeof page !== 'string' ||
                !/^[1-9][0-9]{0,3}$/.test(page)
            ) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid search parameters.'
                });
            }

            const filter = {
                instituteId: institute.instituteId
            };

            if (grade !== undefined) {
                if (
                    typeof grade !== 'string' ||
                    !/^(6|7|8|9|10|11|12|13)$/.test(grade)
                ) {
                    return res.status(400).json({
                        success: false,
                        error: 'Invalid grade.'
                    });
                }

                filter.grade = Number(grade);
            }

            if (search.trim()) {
                const safeSearch = search.trim().replace(
                    /[.*+?^${}()|[\]\\]/g,
                    '\\$&'
                );

                filter.$or = [
                    {
                        fullName: {
                            $regex: safeSearch,
                            $options: 'i'
                        }
                    },
                    {
                        studentId: {
                            $regex: safeSearch,
                            $options: 'i'
                        }
                    }
                ];
            }

            const pageNumber = Number(page);
            const limit = 50;

            const [students, total] = await Promise.all([
                Student.find(filter)
                    .select('-qrToken -__v -_id')
                    .sort({ createdAt: -1, _id: -1 })
                    .skip((pageNumber - 1) * limit)
                    .limit(limit)
                    .lean(),

                Student.countDocuments(filter)
            ]);

            return res.json({
                success: true,
                count: students.length,
                total,
                page: pageNumber,
                totalPages: Math.ceil(total / limit),
                students: students.map(publicStudent)
            });

        } catch (error) {
            console.error(
                'Student list failed:',
                error.name
            );

            return res.status(500).json({
                success: false,
                error: 'Unable to load students.'
            });
        }
    });

    return router;
};