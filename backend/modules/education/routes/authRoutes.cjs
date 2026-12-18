
const express = require('express');
const bcrypt = require('bcrypt');
const { rateLimit } = require('express-rate-limit');
const createEducationAuth = require('../middleware/educationAuth.cjs');
const getEducationAccountModel = require(
    '../models/EducationAccount.cjs'
);

module.exports = function createAuthRoutes(connection) {
    const router = express.Router();
    const EducationAccount =
        getEducationAccountModel(connection);
const { requireEducationAuth, requireEducationRole } =
    createEducationAuth(connection);
    const registrationLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 5,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
            success: false,
            error: 'Too many registration attempts.'
        }
    });

    router.post('/register', registrationLimiter, async (req, res) => {
        res.set('Cache-Control', 'no-store');

        try {
            const {
                accountType,
                name,
                email,
                phone,
                password,
                instituteName
            } = req.body || {};

            if (!['individual_teacher', 'institute'].includes(accountType)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid account type.'
                });
            }

            if (
                typeof name !== 'string' ||
                !name.trim() ||
                name.trim().length > 150 ||
                typeof email !== 'string' ||
                email.trim().length > 254 ||
                !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
                typeof phone !== 'string' ||
                !/^\+?[0-9]{9,15}$/.test(phone.trim())
            ) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid registration details.'
                });
            }

            if (
                typeof password !== 'string' ||
                password.length < 15 ||
                Buffer.byteLength(password, 'utf8') > 72
            ) {
                return res.status(400).json({
                    success: false,
                    error: 'Password must have at least 15 characters and no more than 72 UTF-8 bytes.'
                });
            }

            if (
                accountType === 'institute' &&
                (
                    typeof instituteName !== 'string' ||
                    !instituteName.trim() ||
                    instituteName.trim().length > 150
                )
            ) {
                return res.status(400).json({
                    success: false,
                    error: 'Valid institute name is required.'
                });
            }

            const normalizedEmail = email.trim().toLowerCase();

            const existingAccount = await EducationAccount.exists({
                email: normalizedEmail
            });

            if (existingAccount) {
                return res.status(409).json({
                    success: false,
                    error: 'Unable to register this account.'
                });
            }

            const passwordHash = await bcrypt.hash(password, 12);

            const account = await EducationAccount.create({
                accountType,
                name: name.trim(),
                email: normalizedEmail,
                phone: phone.trim(),
                passwordHash,
                instituteName:
                    accountType === 'institute'
                        ? instituteName.trim()
                        : undefined,
                role: 'owner',
                  status: (
                  process.env.EDUCATION_DEMO_MODE === 'true' &&
                 connection.name === 'ssr_education_demo'
            ) ? 'active' : 'pending',
                emailVerified: false,
                instituteIds: []
            });

            return res.status(201).json({
                success: true,
                message: account.status === 'active'
    ? 'Registration successful. You can now sign in.'
    : 'Registration successful. Awaiting admin approval.',
                account: {
                    accountId: account.accountId,
                    accountType: account.accountType,
                    status: account.status
                }
            });

        } catch (error) {
            if (error.code === 11000) {
                return res.status(409).json({
                    success: false,
                    error: 'Unable to register this account.'
                });
            }

            if (error.name === 'ValidationError') {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid registration details.'
                });
            }

            console.error('Education registration failed:', error.name);

            return res.status(500).json({
                success: false,
                error: 'Registration failed.'
            });
        }
    });

        // Education Login API
    const jwt = require('jsonwebtoken');

    const loginLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 5,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
            success: false,
            error: 'Too many login attempts.'
        }
    });

    router.post('/login', loginLimiter, async (req, res) => {
        res.set('Cache-Control', 'no-store');

        try {
            const { email, password } = req.body || {};

            if (
                typeof email !== 'string' ||
                !email.trim() ||
                email.length > 254 ||
                typeof password !== 'string' ||
                !password ||
                Buffer.byteLength(password, 'utf8') > 72
            ) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid login details.'
                });
            }

            const account = await EducationAccount.findOne({
                email: email.trim().toLowerCase()
            }).select('+passwordHash');

            if (
                !account ||
                !(await bcrypt.compare(password, account.passwordHash))
            ) {
                return res.status(401).json({
                    success: false,
                    error: 'Invalid email or password.'
                });
            }

            if (account.status === 'pending') {
                return res.status(403).json({
                    success: false,
                    error: 'Account awaiting admin approval.'
                });
            }

            if (account.status !== 'active') {
                return res.status(403).json({
                    success: false,
                    error: 'Account access unavailable.'
                });
            }

            const secret = process.env.JWT_SECRET;

            if (!secret) {
                return res.status(503).json({
                    success: false,
                    error: 'Login service unavailable.'
                });
            }

            const token = jwt.sign(
                {
                    sub: account.accountId,
                    tokenVersion: account.tokenVersion,
                    scope: 'education'
                },
                secret,
                {
                    algorithm: 'HS256',
                    expiresIn: '1h',
                    issuer: 'ssr-nexus-education',
                    audience: 'ssr-education-api'
                }
            );

            await EducationAccount.updateOne(
                { accountId: account.accountId },
                { $set: { lastLoginAt: new Date() } }
            );

            return res.status(200).json({
                success: true,
                message: 'Login successful.',
                token,
                account: {
                    accountId: account.accountId,
                    accountType: account.accountType,
                    name: account.name,
                    role: account.role,
                    status: account.status,
                    instituteIds: account.instituteIds
                }
            });

        } catch (error) {
            console.error('Education login failed:', error.name);

            return res.status(500).json({
                success: false,
                error: 'Login failed.'
            });
        }
    });
        router.get('/me', requireEducationAuth, (req, res) => {
        const account = req.educationAccount;

        res.set('Cache-Control', 'no-store');

        return res.status(200).json({
            success: true,
            account: {
                accountId: account.accountId,
                accountType: account.accountType,
                name: account.name,
                email: account.email,
               role: account.role,
               status: account.status,
               instituteIds: account.instituteIds || []
            }
        });
    });
    return router;
};
