
const express = require('express');

const getInstituteModel = require('../models/Institute.cjs');
const createEducationAuth = require('../middleware/educationAuth.cjs');

module.exports = function createInstituteRoutes(connection) {
    const router = express.Router();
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

    // Create Institute
    router.post('/', async (req, res) => {
        try {
            const {
                name,
                location = '',
                type = 'physical',
                grades = [6, 7, 8, 9, 10, 11, 12, 13]
            } = req.body || {};

            if (
                typeof name !== 'string' ||
                !name.trim() ||
                name.trim().length > 150 ||
                typeof location !== 'string' ||
                location.length > 250 ||
                !['physical', 'online', 'hybrid'].includes(type) ||
                !Array.isArray(grades) ||
                grades.length === 0 ||
                grades.length > 8 ||
                !grades.every(g =>
                    Number.isInteger(g) && g >= 6 && g <= 13
                )
            ) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid institute details.'
                });
            }

            const institute = await Institute.create({
                teacherId: req.educationAccount.accountId,
                name: name.trim(),
                location: location.trim(),
                type,
                grades: [...new Set(grades)]
            });

            return res.status(201).json({
                success: true,
                message: 'Institute created successfully.',
                institute
            });

        } catch (error) {
            console.error('Institute creation failed:', error.name);

            return res.status(500).json({
                success: false,
                error: 'Institute creation failed.'
            });
        }
    });

    // Get My Institutes
    router.get('/', async (req, res) => {
        try {
            const institutes = await Institute.find({
                teacherId: req.educationAccount.accountId
            })
                .select('-__v')
                .sort({ createdAt: -1 })
                .lean();

            return res.json({
                success: true,
                count: institutes.length,
                institutes
            });

        } catch (error) {
            console.error('Institute list failed:', error.name);

            return res.status(500).json({
                success: false,
                error: 'Unable to load institutes.'
            });
        }
    });

    return router;
};
