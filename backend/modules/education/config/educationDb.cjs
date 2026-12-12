
const mongoose = require('mongoose');

const EDUCATION_DB_URI =
  'mongodb://127.0.0.1:27017/ssr_education_dev';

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
