const express = require('express');
const QRCode = require('qrcode');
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
            studentWhatsApp: student.studentWhatsApp,
            examType: student.examType,
            examYear: student.examYear,
            motherPhone: student.motherPhone,
            fatherPhone: student.fatherPhone,
            motherName: student.motherName,
            fatherName: student.fatherName,
            academicYear: student.academicYear,
            olYear: student.olYear,
            alYear: student.alYear,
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
                guardianPhone = '',
                studentWhatsApp = '',
                motherPhone,
                fatherPhone,
                motherName,
                fatherName,
                academicYear,
                olYear,
                alYear,
                examType,
                examYear
            } = req.body || {};

            if (
                (motherPhone !== undefined && (typeof motherPhone !== "string" || !/^(?:0|\+94)[0-9]{9}$/.test(motherPhone))) ||
                (fatherPhone !== undefined && (typeof fatherPhone !== "string" || !/^(?:0|\+94)[0-9]{9}$/.test(fatherPhone))) ||
                (motherName !== undefined && (typeof motherName !== "string" || motherName.length > 150)) ||
                (fatherName !== undefined && (typeof fatherName !== "string" || fatherName.length > 150)) ||
                (academicYear !== undefined && (!Number.isInteger(academicYear) || academicYear < 2000 || academicYear > 2100)) ||
                (olYear !== undefined && (!Number.isInteger(olYear) || olYear < 2000 || olYear > 2100)) ||
                (alYear !== undefined && (!Number.isInteger(alYear) || alYear < 2000 || alYear > 2100)) ||
                typeof studentWhatsApp !== 'string' ||
studentWhatsApp.length > 20 ||
(
    studentWhatsApp.trim() &&
    !/^(?:0|\+94)[0-9]{9}$/.test(studentWhatsApp.trim())
) ||
(
    examType !== undefined &&
    !['OL', 'AL'].includes(examType)
) ||
(
    examYear !== undefined &&
    (
        !Number.isInteger(examYear) ||
        examYear < 2000 ||
        examYear > 2100
    )
) ||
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
    guardianPhone: guardianPhone.trim() || undefined,
    studentWhatsApp: studentWhatsApp.trim() || undefined,
    motherPhone,
    fatherPhone,
    motherName,
    fatherName,
    academicYear,
    olYear,
    alYear,
    examType,
    examYear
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

    router.post('/scan', async (req, res) => {
        try {
            const { instituteId, token } = req.body || {};
            const institute = await findOwnedInstitute(req, instituteId);
            if (!institute) return res.status(404).json({error: 'Institute not found.'});
            if (typeof token !== 'string' || !/^[a-f0-9-]{36}$/i.test(token)) return res.status(400).json({error: 'Invalid QR code.'});
            const student = await Student.findOne({instituteId: institute.instituteId, qrToken: token, status: 'active'}).lean();
            if (!student) return res.status(404).json({error: 'Student not found.'});
            res.set('Cache-Control', 'no-store');
            return res.json({success: true, student: publicStudent(student)});
        } catch (error) { return res.status(500).json({error: 'Scan failed.'}); }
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
    // Update Student Details
    router.patch('/:studentId', async (req, res) => {
        try {
            const { studentId } = req.params;
            const { instituteId, ...updates } = req.body || {};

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

            const allowedFields = [
                'fullName',
                'grade',
                'guardianName',
                'guardianPhone',
                'studentWhatsApp',
                'examType',
                'examYear', 'academicYear', 'olYear', 'alYear', 'motherName', 'fatherName', 'motherPhone', 'fatherPhone'
            ];

            const fields = Object.keys(updates);

            if (
                !fields.length ||
                fields.some(field => !allowedFields.includes(field))
            ) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid update fields.'
                });
            }

            const set = {};
            const unset = {};

            for (const field of fields) {
                const value = updates[field];

                if (field === 'grade') {
                    if (
                        !Number.isInteger(value) ||
                        !institute.grades.includes(value)
                    ) {
                        return res.status(400).json({
                            success: false,
                            error: 'Invalid grade.'
                        });
                    }

                    set[field] = value;
                    continue;
                }

                if (['examYear','academicYear','olYear','alYear'].includes(field)) {
                    if (value === null) {
                        unset[field] = 1;
                        continue;
                    }

                    if (
                        !Number.isInteger(value) ||
                        value < 2000 ||
                        value > 2100
                    ) {
                        return res.status(400).json({
                            success: false,
                            error: 'Invalid exam year.'
                        });
                    }

                    set[field] = value;
                    continue;
                }

                if (field === 'examType') {
                    if (value === null || value === '') {
                        unset[field] = 1;
                        continue;
                    }

                    if (!['OL', 'AL'].includes(value)) {
                        return res.status(400).json({
                            success: false,
                            error: 'Invalid exam type.'
                        });
                    }

                    set[field] = value;
                    continue;
                }

                if (typeof value !== 'string') {
                    return res.status(400).json({
                        success: false,
                        error: 'Invalid student details.'
                    });
                }

                const cleaned = value.trim();

                if (
                    field === 'guardianPhone' ||
                    field === 'studentWhatsApp' || field === 'motherPhone' || field === 'fatherPhone'
                ) {
                    if (
                        cleaned &&
                        !/^(?:0|\+94)[0-9]{9}$/.test(cleaned)
                    ) {
                        return res.status(400).json({
                            success: false,
                            error: 'Invalid phone number.'
                        });
                    }
                } else if (
                    cleaned.length > 150 ||
                    (field === 'fullName' && !cleaned)
                ) {
                    return res.status(400).json({
                        success: false,
                        error: 'Invalid name.'
                    });
                }

                if (!cleaned && field !== 'fullName') {
                    unset[field] = 1;
                } else {
                    set[field] = cleaned;
                }
            }

            const update = {};

            if (Object.keys(set).length) {
                update.$set = set;
            }

            if (Object.keys(unset).length) {
                update.$unset = unset;
            }

            const student = await Student.findOneAndUpdate(
                {
                    instituteId: institute.instituteId,
                    studentId
                },
                update,
                {
                    new: true,
                    runValidators: true
                }
            );

            if (!student) {
                return res.status(404).json({
                    success: false,
                    error: 'Student not found.'
                });
            }

            return res.json({
                success: true,
                message: 'Student updated successfully.',
                student: publicStudent(student)
            });

        } catch (error) {
            console.error(
                'Student update failed:',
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
                error: 'Student update failed.'
            });
        }
    });
        // Generate Student QR Code
    router.get('/:studentId/qr', async (req, res) => {
        try {
            const { studentId } = req.params;
            const { instituteId } = req.query;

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

            const student = await Student.findOne({
                instituteId: institute.instituteId,
                studentId,
                status: 'active'
            }).select('+qrToken').lean();

            if (!student || !student.qrToken) {
                return res.status(404).json({
                    success: false,
                    error: 'Student QR not found.'
                });
            }

            const qrImage = await QRCode.toDataURL(
                student.qrToken,
                {
                    width: 400,
                    margin: 2,
                    errorCorrectionLevel: 'M'
                }
            );

            res.set('Cache-Control', 'no-store');

            return res.json({
                success: true,
                studentId: student.studentId,
                fullName: student.fullName,
                qrImage
            });

        } catch (error) {
            console.error('QR generation failed:', error.name);

            return res.status(500).json({
                success: false,
                error: 'Unable to generate QR code.'
            });
        }
    });
    return router;
};