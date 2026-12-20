
const mongoose = require('mongoose');

const EDUCATION_DB_URI = process.env.EDUCATION_DB_URI;

if (!EDUCATION_DB_URI) {
  throw new Error('EDUCATION_DB_URI is not configured');
}

async function connectEducationDB(expectedDatabase) {
  const demoMode = process.env.EDUCATION_DEMO_MODE === 'true';
  const productionMode = process.env.EDUCATION_PRODUCTION_MODE === 'true';
  const testMode = process.env.NODE_ENV === 'test';

  if (productionMode && (demoMode || testMode)) {
    throw new Error('Conflicting education modes');
  }

  if (demoMode && process.env.NODE_ENV === 'production') {
    throw new Error('Demo mode forbidden in production');
  }

  if (demoMode && EDUCATION_DB_URI !==
      'mongodb://127.0.0.1:27017/ssr_education_demo') {
    throw new Error('Demo education requires local database');
  }

  if (testMode && EDUCATION_DB_URI !==
      'mongodb://127.0.0.1:27017/ssr_education_security_test') {
    throw new Error('Unsafe education test database');
  }

  if (expectedDatabase) {
    const uri = new URL(EDUCATION_DB_URI);
    if (decodeURIComponent(uri.pathname.slice(1)) !== expectedDatabase) {
      throw new Error('Unexpected education database URI');
    }
    if (process.env.EDUCATION_PRODUCTION_MODE === 'true' && uri.protocol !== 'mongodb+srv:') {
      throw new Error('Production education requires Atlas SRV URI');
    }
  }
  const connection = mongoose.createConnection(
    EDUCATION_DB_URI,
    {
      serverSelectionTimeoutMS: 5000
    }
  );

  try {
    await connection.asPromise();

    if (expectedDatabase && connection.name !== expectedDatabase) throw new Error('Unexpected education database');
    console.log('EDUCATION DATABASE CONNECTED');
    console.log('Database:', connection.name);

    return connection;
  } catch (error) {
    await connection.close().catch(() => {});
    throw error;
  }
}

module.exports = connectEducationDB;
