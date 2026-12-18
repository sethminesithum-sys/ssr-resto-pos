
const express = require('express');

const getInstituteModel = require('../models/Institute.cjs');
const getClassModel = require('../models/Class.cjs');
const createEducationAuth = require('../middleware/educationAuth.cjs');

module.exports = function createClassRoutes(connection) {
    const router = express.Router();

    const Institute = getInstituteModel(connection);
    const Class = getClassModel(connection);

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

    // Create Class
    router.post('/', async (req, res) => {
        try {
            const {
                instituteId,
                name,
                subject,
                grade,
                batch = 'Main',
                monthlyFeeCents,
                type = 'physical'
            } = req.body || {};

            if (
                typeof instituteId !== 'string' ||
                !instituteId.trim() ||
                instituteId.length > 150 ||
                typeof name !== 'string' ||
                !name.trim() ||
                name.trim().length > 150 ||
                typeof subject !== 'string' ||
                !subject.trim() ||
                subject.trim().length > 100 ||
                !Number.isInteger(grade) ||
                grade < 6 ||
                grade > 13 ||
                typeof batch !== 'string' ||
                !batch.trim() ||
                batch.trim().length > 100 ||
                !Number.isSafeInteger(monthlyFeeCents) ||
                monthlyFeeCents < 0 ||
                !['physical', 'online', 'hybrid'].includes(type)
            ) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid class details.'
                });
            }

            // Verify institute ownership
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

            if (
                !Array.isArray(institute.grades) ||
                !institute.grades.includes(grade)
            ) {
                return res.status(400).json({
                    success: false,
                    error: 'Grade is not available in this institute.'
                });
            }

            const newClass = await Class.create({
                instituteId: institute.instituteId,
                name: name.trim(),
                subject: subject.trim(),
                grade,
                batch: batch.trim(),
                monthlyFeeCents,
                currency: 'LKR',
                type,
                status: 'active'
            });

            return res.status(201).json({
                success: true,
                message: 'Class created successfully.',
                class: newClass
            });

        } catch (error) {
            console.error('Class creation failed:', error.name);

            return res.status(500).json({
                success: false,
                error: 'Class creation failed.'
            });
        }
    });

    // Get My Classes
    router.get('/', async (req, res) => {
        try {
            const { instituteId } = req.query;

            if (
                instituteId !== undefined &&
                (
                    typeof instituteId !== 'string' ||
                    !instituteId.trim() ||
                    instituteId.length > 150
                )
            ) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid institute ID.'
                });
            }

            const instituteFilter = {
                teacherId: req.educationAccount.accountId,
                status: 'active'
            };

            if (instituteId !== undefined) {
                instituteFilter.instituteId = instituteId.trim();
            }

            const institutes = await Institute.find(instituteFilter)
                .select('instituteId -_id')
                .lean();

            if (instituteId !== undefined && institutes.length === 0) {
                return res.status(404).json({
                    success: false,
                    error: 'Institute not found.'
                });
            }

            const instituteIds = institutes.map(
                institute => institute.instituteId
            );

            const classes = await Class.find({
                instituteId: { $in: instituteIds }
            })
                .select('-__v')
                .sort({ createdAt: -1 })
                .lean();

            return res.json({
                success: true,
                count: classes.length,
                classes
            });

        } catch (error) {
            console.error('Class list failed:', error.name);

            return res.status(500).json({
                success: false,
                error: 'Unable to load classes.'
            });
        }
    });

    return router;
};
