
const mongoose = require('mongoose');

const EDUCATION_DB_URI = process.env.EDUCATION_DB_URI;

if (!EDUCATION_DB_URI) {
  throw new Error('EDUCATION_DB_URI is not configured');
}

async function connectEducationDB() {
  const connection = mongoose.createConnection(
    EDUCATION_DB_URI,
    {
      serverSelectionTimeoutMS: 5000
    }
  );

  try {
    await connection.asPromise();

    console.log('EDUCATION DATABASE CONNECTED');
    console.log('Database:', connection.name);

    return connection;
  } catch (error) {
    await connection.close().catch(() => {});
    throw error;
  }
}

module.exports = connectEducationDB;
