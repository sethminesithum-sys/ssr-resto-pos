
const express = require('express');

const getInstituteModel = require('../models/Institute.cjs');
const getClassModel = require('../models/Class.cjs');
const getClassSessionModel = require('../models/ClassSession.cjs');
const createEducationAuth = require('../middleware/educationAuth.cjs');

module.exports = function createSessionRoutes(connection) {
    const router = express.Router();

    const Institute = getInstituteModel(connection);
    const Class = getClassModel(connection);
    const ClassSession = getClassSessionModel(connection);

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

    function getSriLankaDate() {
        const parts = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Asia/Colombo',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).formatToParts(new Date());

        const get = type =>
            parts.find(part => part.type === type).value;

        return `${get('year')}-${get('month')}-${get('day')}`;
    }

    // START CLASS SESSION

    router.post('/start', async (req, res) => {
        try {
            const { instituteId, classId } = req.body || {};

            if (!validId(instituteId) || !validId(classId)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid session details.'
                });
            }

            const institute = await findOwnedInstitute(
                req, instituteId
            );

            if (!institute) {
                return res.status(404).json({
                    success: false,
                    error: 'Institute not found.'
                });
            }

            const selectedClass = await Class.findOne({
                instituteId: institute.instituteId,
                classId: classId.trim(),
                status: 'active'
            });

            if (!selectedClass) {
                return res.status(404).json({
                    success: false,
                    error: 'Class not found.'
                });
            }

            const existing = await ClassSession.findOne({
                instituteId: institute.instituteId,
                classId: selectedClass.classId,
                status: 'active'
            });

            if (existing) {
                return res.status(409).json({
                    success: false,
                    error: 'An active session already exists.'
                });
            }

            const session = await ClassSession.create({
                instituteId: institute.instituteId,
                classId: selectedClass.classId,
                sessionDate: getSriLankaDate(),
                startedBy: req.educationAccount.accountId
            });

            return res.status(201).json({
                success: true,
                message: 'Class session started.',
                session
            });

        } catch (error) {
            if (error.code === 11000) {
                return res.status(409).json({
                    success: false,
                    error: 'Session already exists.'
                });
            }

            console.error('Session start failed:', error.name);

            return res.status(500).json({
                success: false,
                error: 'Unable to start session.'
            });
        }
    });

    // GET ACTIVE CLASS SESSION

    router.get('/active', async (req, res) => {
        try {
            const { instituteId, classId } = req.query;

            if (!validId(instituteId) || !validId(classId)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid session details.'
                });
            }

            const institute = await findOwnedInstitute(
                req, instituteId
            );

            if (!institute) {
                return res.status(404).json({
                    success: false,
                    error: 'Institute not found.'
                });
            }

            const session = await ClassSession.findOne({
                instituteId: institute.instituteId,
                classId: classId.trim(),
                status: 'active'
            }).lean();

            return res.json({
                success: true,
                session: session || null
            });

        } catch (error) {
            console.error('Session lookup failed:', error.name);

            return res.status(500).json({
                success: false,
                error: 'Unable to retrieve session.'
            });
        }
    });

    // CLOSE CLASS SESSION

    router.post('/close', async (req, res) => {
        try {
            const { instituteId, sessionId } = req.body || {};

            if (!validId(instituteId) || !validId(sessionId)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid session details.'
                });
            }

            const institute = await findOwnedInstitute(
                req, instituteId
            );

            if (!institute) {
                return res.status(404).json({
                    success: false,
                    error: 'Institute not found.'
                });
            }

            const session = await ClassSession.findOneAndUpdate(
                {
                    instituteId: institute.instituteId,
                    sessionId: sessionId.trim(),
                    status: 'active'
                },
                {
                    $set: {
                        status: 'closed',
                        endedAt: new Date(),
                        endedBy: req.educationAccount.accountId
                    }
                },
                {
                    new: true,
                    runValidators: true
                }
            );

            if (!session) {
                return res.status(404).json({
                    success: false,
                    error: 'Active session not found.'
                });
            }

            return res.json({
                success: true,
                message: 'Class session closed.',
                session
            });

        } catch (error) {
            console.error('Session close failed:', error.name);

            return res.status(500).json({
                success: false,
                error: 'Unable to close session.'
            });
        }
    });

    return router;
};
