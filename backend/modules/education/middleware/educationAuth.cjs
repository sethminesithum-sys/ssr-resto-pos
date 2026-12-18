
const jwt = require('jsonwebtoken');
const getEducationAccountModel = require('../models/EducationAccount.cjs');

module.exports = function createEducationAuth(connection) {
    const EducationAccount = getEducationAccountModel(connection);

    async function requireEducationAuth(req, res, next) {
        const authorization = req.headers.authorization;

        if (
            typeof authorization !== 'string' ||
            !authorization.startsWith('Bearer ')
        ) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required.'
            });
        }

        const token = authorization.slice(7).trim();
        const secret = process.env.JWT_SECRET;

        if (!secret) {
            return res.status(503).json({
                success: false,
                error: 'Authentication unavailable.'
            });
        }

        let payload;

        try {
            payload = jwt.verify(token, secret, {
                algorithms: ['HS256'],
                issuer: 'ssr-nexus-education',
                audience: 'ssr-education-api',
                maxAge: '1h'
            });

            if (
                payload.scope !== 'education' ||
                typeof payload.sub !== 'string' ||
                !payload.sub ||
                !Number.isInteger(payload.exp) ||
                !Number.isInteger(payload.tokenVersion) ||
                payload.tokenVersion < 0
            ) {
                throw new Error('Invalid token payload');
            }
        } catch {
            return res.status(401).json({
                success: false,
                error: 'Invalid or expired token.'
            });
        }

        try {
            const account = await EducationAccount
                .findOne({ accountId: payload.sub })
                .select(
                    'accountId accountType name email role status instituteIds tokenVersion'
                )
                .lean();

            if (!account) {
                return res.status(401).json({
                    success: false,
                    error: 'Account not found.'
                });
            }

            if (account.status !== 'active') {
                return res.status(403).json({
                    success: false,
                    error: 'Account access restricted.'
                });
            }

            if (account.tokenVersion !== payload.tokenVersion) {
                return res.status(401).json({
                    success: false,
                    error: 'Session expired. Please login again.'
                });
            }

            req.educationAccount = {
                accountId: account.accountId,
                accountType: account.accountType,
                name: account.name,
                email: account.email,
                role: account.role,
                status: account.status,
                instituteIds: account.instituteIds || []
            };

            return next();

        } catch (error) {
            console.error(
                'Education authentication failed:',
                error.name
            );

            return res.status(500).json({
                success: false,
                error: 'Authentication failed.'
            });
        }
    }

    function requireEducationRole(...allowedRoles) {
        return function (req, res, next) {
            if (!req.educationAccount) {
                return res.status(401).json({
                    success: false,
                    error: 'Authentication required.'
                });
            }

            if (!allowedRoles.includes(req.educationAccount.role)) {
                return res.status(403).json({
                    success: false,
                    error: 'Permission denied.'
                });
            }

            return next();
        };
    }

    return {
        requireEducationAuth,
        requireEducationRole
    };
};
