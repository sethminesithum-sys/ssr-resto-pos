
const mongoose = require('mongoose');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

const getInstituteModel = require('./models/Institute.cjs');
const getStudentModel = require('./models/Student.cjs');

async function runTest() {
const db = mongoose.createConnection(
  'mongodb://127.0.0.1:27017/ssr_education_security_test',
  {
    serverSelectionTimeoutMS: 5000
  }
);

  const runId = randomUUID();
  const teacherId = `DEMO-TEACHER-${runId}`;
  const otherTeacherId = `OTHER-TEACHER-${runId}`;

  try {
    await db.asPromise();

    const Institute = getInstituteModel(db);
    const Student = getStudentModel(db);

    await Institute.init();
    await Student.init();

    console.log('DATABASE CONNECTED:', db.name);

    const institutes = await Institute.create([
      { teacherId, name: 'Demo Institute A' },
      { teacherId, name: 'Demo Institute B' },
      { teacherId, name: 'Demo Institute C' },
      {
        teacherId: otherTeacherId,
        name: 'Demo Institute D'
      }
    ]);

    for (const institute of institutes) {
      await Student.create([
        {
          instituteId: institute.instituteId,
          fullName: 'Demo Student Grade 6',
          grade: 6
        },
        {
          instituteId: institute.instituteId,
          fullName: 'Demo Student Grade 13',
          grade: 13
        }
      ]);
    }

    const myInstitutes = await Institute.find({
      teacherId
    });

    assert.equal(myInstitutes.length, 3);

    console.log('\nTEACHER 01 INSTITUTES:');

    for (const institute of myInstitutes) {
      const students = await Student.find({
        instituteId: institute.instituteId
      });

      assert.equal(students.length, 2);

      console.log(
        institute.name + ': ' +
        students.length + ' students'
      );
    }

    const unauthorized = await Institute.findOne({
      teacherId,
      instituteId: institutes[3].instituteId
    });

    assert.equal(unauthorized, null);

    console.log('\nOwnership query: PASSED');
    console.log('Institute separation: PASSED');
    console.log('Grade 6 and 13: PASSED');
    console.log('MULTI-INSTITUTE TEST PASSED');

  } finally {
    await db.close();
  }
}

runTest().catch(error => {
  console.error('TEST FAILED:', error.message);
  process.exitCode = 1;
});
