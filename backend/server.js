const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const nodemailer = require('nodemailer');
const isSecurityTest = process.env.NODE_ENV === 'test';

const envResult = require('dotenv').config({
  path: isSecurityTest ? '.env.security-test' : '.env',
  override: isSecurityTest
});

if (isSecurityTest && envResult.error) {
  throw new Error('Security test environment missing');
}

if (isSecurityTest) {
  if (
    process.env.MONGO_URI !==
      'mongodb://127.0.0.1:27017/ssr_pos_security_test' ||
    process.env.EDUCATION_DB_URI !==
      'mongodb://127.0.0.1:27017/ssr_education_security_test'
  ) {
    throw new Error('Unsafe test database configuration');
  }

  console.log('SECURITY TEST MODE ENABLED');
}
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET is missing or too short');
}

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
        success: false,
        error: 'Too many login attempts. Try again later.'
    }
});
// JWT Authentication Middleware
function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            success: false,
            error: 'Authentication required'
        });
    }

    const token = authHeader.slice(7);

    try {
        req.user = jwt.verify(token, JWT_SECRET, {
            algorithms: ['HS256'],
            issuer: 'ssr-nexus',
            audience: 'ssr-nexus-api'
        });

        return next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            error: 'Invalid or expired token'
        });
    }
}
const smsRoutes = require('./routes/smsRoutes');

const app = express();
app.use(express.json());
const allowedOrigins = new Set([
    'https://ssr-resto-pos.vercel.app',
    'https://ssr-resto-58dmyfty5-sethmina.vercel.app'
]);

if (process.env.NODE_ENV !== 'production') {
    allowedOrigins.add('http://localhost:5173');
    allowedOrigins.add('http://127.0.0.1:5173');
}

for (const origin of (process.env.CORS_ALLOWED_ORIGINS || '').split(',')) {
    if (origin.trim()) allowedOrigins.add(origin.trim());
}

app.use(cors({
    origin: (origin, callback) => {
        callback(null, !origin || allowedOrigins.has(origin));
    }
}));

// MongoDB Connection
const MONGO_URI = process.env.MONGO_URI;

if (!MONGO_URI) {
  throw new Error('MONGO_URI is not configured');
}
mongoose.connect(MONGO_URI)
  .then(() => console.log('ðŸ”¥ MongoDB Connected Successfully!'))
  .catch(err => console.error('âŒ DB Connection Error:', err.message));

// Gmail SMTP Transporter (Works for ANY shop email without domain purchase)
const gmailTransporter = (!isSecurityTest && process.env.GMAIL_USER && process.env.GMAIL_PASS)
  ? nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_PASS.replace(/\s+/g, '')
      }
    })
  : null;

async function sendEmailViaGmail({ to, subject, html }) {
    if (isSecurityTest) {
    throw new Error('Email sending disabled in test mode');
  }
    if (!gmailTransporter) {
    throw new Error('Gmail transporter is not configured');
  }
  return await gmailTransporter.sendMail({
    from: `"SSR Resto POS" <${process.env.GMAIL_USER}>`,
    to,
    subject,
    html
  });
}



// ðŸš€ Valid 20 Promo Codes for 7-Day Free Trial (SSR2026-1 to SSR2026-20)
const VALID_PROMO_CODES = Array.from({ length: 20 }, (_, i) => `SSR2026-${i + 1}`);

// Updated Restaurant Schema with Trial & Subscription Support
const RestaurantSchema = new mongoose.Schema({
  name: String,
  shopName: String,
  email: String,
  phone: String,
  password: String,
  plan: { type: String, default: 'Starter' },
  is_active: { type: Boolean, default: true },
  hasSelectedPlan: { type: Boolean, default: false },
  isTrial: { type: Boolean, default: false },
  trialExpireDate: { type: Date, default: null }
});
const Restaurant = mongoose.model('Restaurant', RestaurantSchema);

const ComplaintSchema = new mongoose.Schema({
  shopName: String,
  name: String,
  phone: String,
  email: String,
  subject: String,
  description: String,
  date: String
});
const Complaint = mongoose.model('Complaint', ComplaintSchema);

// =========================================================================
// ðŸ”’ SAFE ADDITIVE: 7-Day Trial & Promo Code Expiry Helper & Routes
// (Existing routes & live shops remain untouched unless explicitly guarded)
// =========================================================================

function evaluateRestaurantAccess(resto) {
  if (!resto) {
    return {
      found: false,
      locked: false,
      isTrialExpired: false,
      daysRemaining: 0,
      reason: 'NOT_FOUND'
    };
  }

  // Admin manually blocked account
  if (resto.is_active === false) {
    return {
      found: true,
      locked: true,
      isTrialExpired: false,
      daysRemaining: 0,
      reason: 'ACCOUNT_INACTIVE'
    };
  }

  // Check 7-Day Trial / Promo Trial expiry safely
  if (resto.isTrial && resto.trialExpireDate) {
    const now = Date.now();
    const expireTime = new Date(resto.trialExpireDate).getTime();
    const diffMs = expireTime - now;
    const daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));

    if (diffMs <= 0) {
      return {
        found: true,
        locked: true,
        isTrialExpired: true,
        daysRemaining: 0,
        trialExpireDate: resto.trialExpireDate,
        reason: 'TRIAL_EXPIRED'
      };
    }

    return {
      found: true,
      locked: false,
      isTrialExpired: false,
      daysRemaining,
      trialExpireDate: resto.trialExpireDate,
      reason: 'ACTIVE_TRIAL'
    };
  }

  // Non-trial / existing accounts remain unlocked by default for live safety
  return {
    found: true,
    locked: false,
    isTrialExpired: false,
    daysRemaining: null,
    reason: 'STANDARD_ACCESS'
  };
}

// Optional middleware to attach ONLY to routes you want to lock on trial expiry
const enforceTrialLock = async (req, res, next) => {
  try {
    const email = req.body?.email || req.query?.email || req.headers['x-user-email'];
    const id = req.body?.restaurantId || req.query?.restaurantId || req.headers['x-restaurant-id'];

    if (!email && !id) {
      return next(); // Do not block legacy calls that don't pass identifier
    }

    const resto = id
      ? await Restaurant.findById(id)
      : await Restaurant.findOne({ email: String(email).trim() });

    const status = evaluateRestaurantAccess(resto);
    if (status.locked) {
      return res.status(403).json({
        success: false,
        locked: true,
        isTrialExpired: status.isTrialExpired,
        reason: status.reason,
        message: 'Your 7-day trial has expired. Please select a subscription plan to continue.'
      });
    }

    req.trialStatus = status;
    return next();
  } catch (err) {
    console.error('Trial lock middleware error (non-blocking fallback):', err.message);
    return next();
  }
};

// Check trial / subscription status for frontend lock screen & banner
app.post('/api/trial-status', async (req, res) => {
  try {
    const { email, restaurantId } = req.body || {};
    if (!email && !restaurantId) {
      return res.status(400).json({ success: false, error: 'email or restaurantId is required' });
    }

    const resto = restaurantId
      ? await Restaurant.findById(restaurantId)
      : await Restaurant.findOne({ email: String(email).trim() });

    const status = evaluateRestaurantAccess(resto);
    return res.status(200).json({
      success: true,
      ...status,
      plan: resto?.plan || null,
      hasSelectedPlan: Boolean(resto?.hasSelectedPlan)
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ðŸš€ Text.lk SMS Routes (/api/sms/bill & /api/sms/broadcast)
app.use('/api/sms', smsRoutes);
// Secure Login API
app.post('/api/login', loginLimiter, async (req, res) => {
    try {
        const { email, password } = req.body || {};

        if (
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            !email.trim() ||
            !password ||
            Buffer.byteLength(password, 'utf8') > 72
        ) {
            return res.status(400).json({
                success: false,
                error: 'Invalid email or password'
            });
        }

        const user = await Restaurant.findOne({
            email: email.trim()
        });

        if (
            !user ||
            !user.is_active ||
            typeof user.password !== 'string' ||
            !/^\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(user.password) ||
            !(await bcrypt.compare(password, user.password))
        ) {
            return res.status(401).json({
                success: false,
                error: 'Invalid email or password'
            });
        }

        const token = jwt.sign(
            {
                sub: user._id.toString(),
                role: 'business_owner'
            },
            JWT_SECRET,
            {
                algorithm: 'HS256',
                expiresIn: '2h',
                issuer: 'ssr-nexus',
                audience: 'ssr-nexus-api'
            }
        );

        return res.status(200).json({
            success: true,
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                shopName: user.shopName,
                phone: user.phone,
                plan: user.plan,
                hasSelectedPlan: user.hasSelectedPlan
            }
        });

    } catch (error) {
        console.error('Login failed');

        return res.status(500).json({
            success: false,
            error: 'Internal server error'
        });
    }
});
// ðŸš€ 1. Register API Route (Gmail SMTP + Direct Access Without OTP Block + Trial Support)
app.post('/api/register', async (req, res) => {
  try {
    const { name, email, password, promoCode, plan, shopName, phone } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ success: false, error: 'Please fill all required fields!' });
    }
      if (
    typeof password !== 'string' ||
    password.length < 15 ||
    Buffer.byteLength(password, 'utf8') > 72
) {
    return res.status(400).json({
        success: false,
        error: 'Password must be at least 15 characters and no more than 72 UTF-8 bytes.'
    });
}
    // Check if restaurant already exists
    const existingUser = await Restaurant.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ success: false, error: 'Email already registered!' });
    }

    // Check if valid promo code is provided for 7-day trial
    const isTrialPromo = Boolean(
      promoCode &&
      (VALID_PROMO_CODES.includes(promoCode.toUpperCase()) ||
        promoCode.toUpperCase() === 'SSR2026' ||
        promoCode.toUpperCase().startsWith('SSR-PROMO'))
    );

    const newResto = new Restaurant({
      name,
      shopName: shopName || "My Restaurant",
      email,
      phone: phone || "0712345678",
      password: await require('bcrypt').hash(password, 12),
      plan: isTrialPromo ? '7-Day Trial' : (plan || 'Starter'),
      is_active: true,
      hasSelectedPlan: isTrialPromo ? true : false, // Skip subscription plans if trial promo used!
      isTrial: isTrialPromo ? true : false,
      trialExpireDate: isTrialPromo ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) : null
    });

    await newResto.save();



    // Send Welcome Email via Gmail Nodemailer (Non-blocking: registration succeeds even if mail is delayed)
    if (gmailTransporter) {
      sendEmailViaGmail({
        to: email,
        subject: 'Welcome to SSR Resto POS - Account Activated',
        html: `
          <div style="font-family: Arial, sans-serif; padding: 20px; background: #0f172a; color: #fff; border-radius: 10px;">
            <h2 style="color: #f97316;">Welcome to SSR Cloud POS!</h2>
            <p>Hello ${name},</p>
            <p>Your shop <strong>${newResto.shopName}</strong> has been registered on SSR Cloud POS.</p>
            ${isTrialPromo ? '<p style="color: #10b981; font-weight: bold;">ðŸŽ 7-Day Free Trial Promo Code Applied Successfully!</p>' : ''}

            <p>Best Regards,<br>SSR Team</p>
          </div>
        `
      })
        .then(info => console.log('Gmail Welcome Email sent:', info.messageId))
        .catch(error => console.error('Gmail send warning (non-blocking):', error.message || error));
    }

    const trialState = evaluateRestaurantAccess(newResto);

    res.status(200).json({
      success: true,
      message: 'Registration successful! Account ready.',
      token: jwt.sign(
    {
        sub: newResto._id.toString(),
        role: 'business_owner'
    },
    JWT_SECRET,
    {
        algorithm: 'HS256',
        expiresIn: '2h',
        issuer: 'ssr-nexus',
        audience: 'ssr-nexus-api'
    }
),
      skipOtp: true,
      isTrial: isTrialPromo,
      hasSelectedPlan: isTrialPromo,
      isTrialExpired: trialState.isTrialExpired,
      locked: trialState.locked,
      daysRemaining: trialState.daysRemaining,
      user: {
        id: newResto._id,
        name: newResto.name,
        shopName: newResto.shopName,
        email: newResto.email,
        phone: newResto.phone,
        plan: newResto.plan,
        isTrial: newResto.isTrial,
        hasSelectedPlan: newResto.hasSelectedPlan,
        trialExpireDate: newResto.trialExpireDate
      }
    });
  } catch (err) {
    console.error('Registration API Error:', err);
    res.status(500).json({ success: false, error: 'Internal server error during registration.' });
  }
});

// Legacy OTP API - Permanently Disabled
app.post('/api/verify-otp', (req, res) => {
    return res.status(410).json({
        success: false,
        error: 'OTP verification is no longer supported.'
    });
});
// Clear All Data API - Permanently Disabled
app.all('/api/admin/clear-all-data', (req, res) => {
    return res.status(403).json({
        success: false,
        error: 'This operation is disabled for security reasons.'
    });
});
// Super Admin API Protection
function requireAdmin(req, res, next) {
    if (req.user?.role !== 'super_admin') {
        return res.status(403).json({
            success: false,
            error: 'Admin access required'
        });
    }

    return next();
}
// Secure Super Admin Login API
const adminLoginLimiter = require('express-rate-limit').rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    message: {
        success: false,
        error: 'Too many login attempts. Try again later.'
    }
});

app.post('/api/admin/login', adminLoginLimiter, async (req, res) => {
    try {
        const { username, password } = req.body || {};

        if (
            typeof username !== 'string' ||
            typeof password !== 'string' ||
            !username || !password ||
            username.length > 100 ||
            Buffer.byteLength(password, 'utf8') > 72
        ) {
            return res.status(400).json({
                success: false,
                error: 'Invalid login details'
            });
        }

        const adminUsername = process.env.ADMIN_USERNAME;
        const adminHash = process.env.ADMIN_PASSWORD_HASH;

        if (!adminUsername || !adminHash || !JWT_SECRET) {
            return res.status(503).json({
                success: false,
                error: 'Admin login unavailable'
            });
        }

        const validPassword = await require('bcrypt').compare(
            password,
            adminHash
        );

        if (username !== adminUsername || !validPassword) {
            return res.status(401).json({
                success: false,
                error: 'Invalid login credentials'
            });
        }

        const token = jwt.sign(
            {
                sub: 'ssr-super-admin',
                role: 'super_admin'
            },
            JWT_SECRET,
            {
                algorithm: 'HS256',
                expiresIn: '1h',
                issuer: 'ssr-nexus',
                audience: 'ssr-nexus-api'
            }
        );

        res.set('Cache-Control', 'no-store');

        return res.json({
            success: true,
            token
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            error: 'Admin login failed'
        });
    }
});
app.use('/api/admin', requireAuth, requireAdmin);
// ðŸš€ 4. Admin Restaurants Route
app.get('/api/admin/restaurants', async (req, res) => {
  try {
    const restaurants = await Restaurant.find({})
    .select('_id name shopName email phone plan is_active hasSelectedPlan isTrial trialExpireDate');
    res.status(200).json({ success: true, data: restaurants });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ðŸš€ 5. Admin Financial Stats Route
app.get('/api/admin/financial-stats', async (req, res) => {
  try {
    const totalRestaurants = await Restaurant.countDocuments({});
    const activeSubscriptions = await Restaurant.countDocuments({ is_active: true });
    res.status(200).json({
      success: true,
      stats: {
        totalRestaurants,
        activeSubscriptions,
        totalRevenue: totalRestaurants * 5000
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ðŸš€ 6. Admin Complaints / Support Tickets Routes
app.get('/api/admin/complaints', async (req, res) => {
  try {
    const complaints = await Complaint.find({}).sort({ _id: -1 });
    res.status(200).json({ success: true, data: complaints });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/admin/complaints', async (req, res) => {
  try {
    const { shopName, name, phone, email, subject, description, date } = req.body;
    const newComplaint = new Complaint({ shopName, name, phone, email, subject, description, date });
    await newComplaint.save();
    res.status(200).json({ success: true, message: 'Complaint saved successfully!' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ðŸš€ 7. Restaurant Status Update Route (Block/Unblock)
app.patch('/api/admin/restaurants/:id/status', async (req, res) => {
  try {
    const resto = await Restaurant.findById(req.params.id);
    if (!resto) return res.status(404).json({ success: false, error: 'Restaurant not found' });

    resto.is_active = resto.is_active === false ? true : false;
    await resto.save();
    res.status(200).json({ success: true, is_active: resto.is_active });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/', (req, res) => res.send('SSR Resto POS Backend is running smoothly with 7-Day Trial Support!'));

const PORT = isSecurityTest ? 5001 : (process.env.PORT || 5000);
const HOST = isSecurityTest ? '127.0.0.1' : '0.0.0.0';


const educationDemo = process.env.EDUCATION_DEMO_MODE === 'true';
const educationProduction = process.env.EDUCATION_PRODUCTION_MODE === 'true';
const educationEnabled = isSecurityTest || educationDemo || educationProduction;

async function startServer() {
    try {
        if (educationProduction && (educationDemo || isSecurityTest)) throw new Error('Conflicting education modes');
        if (educationEnabled) {
            const connectEducationDB = require(
                './modules/education/config/educationDb.cjs'
            );

            const createAuthRoutes = require(
                './modules/education/routes/authRoutes.cjs'
            );

            const getEducationAccountModel = require(
                './modules/education/models/EducationAccount.cjs'
            );

          if (
    isSecurityTest &&
    process.env.EDUCATION_DB_URI !==
    'mongodb://127.0.0.1:27017/ssr_education_security_test'
) {
    throw new Error('Unsafe education test database');
}

            const expectedEducationDB = isSecurityTest
    ? 'ssr_education_security_test'
    : educationProduction ? 'ssr_education_demo' : 'ssr_education_demo';
const educationConnection = await connectEducationDB(expectedEducationDB);

if (educationConnection.name !== expectedEducationDB) {
    throw new Error('Unexpected education database');
}


            const EducationAccount =
                getEducationAccountModel(educationConnection);

            await EducationAccount.init();
            // Super Admin - Education Accounts API
app.get('/api/admin/education/accounts', async (req, res) => {
    try {
        const accounts = await EducationAccount.find({})
            .select(
                'accountId accountType name email phone instituteName instituteIds status createdAt'
            )
            .sort({ createdAt: -1 })
            .lean();

        res.set('Cache-Control', 'no-store');

        return res.json({
            success: true,
            count: accounts.length,
            data: accounts
        });

    } catch (error) {
        console.error('Admin education accounts failed:', error.name);

        return res.status(500).json({
            success: false,
            error: 'Unable to load education accounts'
        });
    }
});

            app.use(
                '/api/education/auth',
                createAuthRoutes(educationConnection)
            );

      console.log('EDUCATION AUTH API READY');

if (educationEnabled) {
    const createInstituteRoutes = require(
        './modules/education/routes/instituteRoutes.cjs'
    );

    app.use(
        '/api/education/institutes',
        createInstituteRoutes(educationConnection)
    );

    console.log('EDUCATION INSTITUTE API READY');
    const createClassRoutes = require(
    './modules/education/routes/classRoutes.cjs'
);

app.use(
    '/api/education/classes',
    createClassRoutes(educationConnection)
);

console.log('EDUCATION CLASS API READY');
const createClassEditRoutes = require('./modules/education/routes/classEditRoutes.cjs');

app.use('/api/education/class-edits', createClassEditRoutes(educationConnection));
const createStudentRoutes = require(
    './modules/education/routes/studentRoutes.cjs'
);

app.use(
    '/api/education/students',
    createStudentRoutes(educationConnection)
);

console.log('EDUCATION STUDENT API READY');
const createEnrollmentRoutes = require(
    './modules/education/routes/enrollmentRoutes.cjs'
);

app.use(
    '/api/education/enrollments',
    createEnrollmentRoutes(educationConnection)
);

console.log('EDUCATION ENROLLMENT API READY');
const createSessionRoutes = require(
    './modules/education/routes/sessionRoutes.cjs'
);

app.use(
    '/api/education/sessions',
    createSessionRoutes(educationConnection)
);

console.log('EDUCATION SESSION API READY');
const createAttendanceRoutes = require(
    './modules/education/routes/attendanceRoutes.cjs'
);

app.use(
    '/api/education/attendance',
    createAttendanceRoutes(educationConnection)
);

console.log('EDUCATION ATTENDANCE API READY');
const createMonthlyFeeRoutes = require(
    './modules/education/routes/monthlyFeeRoutes.cjs'
);

app.use(
    '/api/education/fees',
    createMonthlyFeeRoutes(educationConnection)
);

console.log('EDUCATION MONTHLY FEES API READY');
}
}
        // SSR CLOTHING MODULE: isolated mount
        if (process.env.CLOTHING_ENABLED === 'true') {
            try {
                await require('./modules/clothing/index.cjs')(app);
            } catch (clothingError) {
                // Never stop the existing POS/Education server if clothing is not configured.
                console.error('Clothing module not started:', clothingError.name);
            }
        }
        require('./educationFrontend.cjs')(app);
        app.listen(PORT, HOST, () => {
            console.log(`Backend running on ${HOST}:${PORT}`);
        });

    } catch (error) {
        console.error('Server startup failed:', error.name);
        process.exit(1);
    }
}

startServer();
