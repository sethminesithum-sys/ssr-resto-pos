
const express = require('express');
const bcrypt = require('bcrypt');
const { rateLimit } = require('express-rate-limit');

const getEducationAccountModel = require(
    '../models/EducationAccount.cjs'
);

module.exports = function createAuthRoutes(connection) {
    const router = express.Router();
    const EducationAccount =
        getEducationAccountModel(connection);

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
                status: 'pending',
                emailVerified: false,
                instituteIds: []
            });

            return res.status(201).json({
                success: true,
                message: 'Registration successful. Awaiting admin approval.',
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

    return router;
};
