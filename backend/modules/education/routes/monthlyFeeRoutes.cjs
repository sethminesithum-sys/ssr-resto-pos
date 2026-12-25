const express = require('express');
const mongoose = require('mongoose');
const getInstituteModel = require('../models/Institute.cjs');
const getClassModel = require('../models/Class.cjs');
const getStudentModel = require('../models/Student.cjs');
const getEnrollmentModel = require('../models/Enrollment.cjs');
const getAttendanceModel = require('../models/Attendance.cjs');
const createEducationAuth = require('../middleware/educationAuth.cjs');

const schema = new mongoose.Schema({
  instituteId: { type: String, required: true, immutable: true },
  classId: { type: String, required: true, immutable: true },
  studentId: { type: String, required: true, immutable: true },
  month: { type: String, required: true, immutable: true, match: /^20\d{2}-(0[1-9]|1[0-2])$/ },
  amountCents: { type: Number, required: true, immutable: true, min: 0, validate: Number.isSafeInteger },
  recordedBy: { type: String, required: true, immutable: true },
  recordedAt: { type: Date, default: Date.now, immutable: true }
}, { collection: 'education_monthly_fee_payments', timestamps: true });
schema.index({ instituteId: 1, classId: 1, month: 1, studentId: 1 }, { unique: true });

module.exports = function createMonthlyFeeRoutes(connection) {
  const router = express.Router();
  const Institute = getInstituteModel(connection);
  const Class = getClassModel(connection);
  const Student = getStudentModel(connection);
  const Enrollment = getEnrollmentModel(connection);
  const Attendance = getAttendanceModel(connection);
  const Payment = connection.models.EducationMonthlyFee || connection.model('EducationMonthlyFee', schema);
  const { requireEducationAuth, requireEducationRole } = createEducationAuth(connection);
  router.use(requireEducationAuth, requireEducationRole('owner'));
  router.use((req,res,next) => {
    if (req.educationAccount?.status !== 'active') return res.status(403).json({success:false,error:'Account is not active.'});
    res.set('Cache-Control','no-store'); next();
  });
  const validId = x => typeof x === 'string' && x.length > 0 && x.length <= 150 && x.trim() === x;
  const validMonth = x => typeof x === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(x);
  const respond = (res,s,error) => res.status(s).json({success:false,error});
  const monthFormatter=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit'});
  const monthOf = value => {
    if (!value) return null;
    if (typeof value === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value)) return value;
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return null;
    const parts = monthFormatter.formatToParts(date);
    const month=parts.find(p=>p.type==='year').value+'-'+parts.find(p=>p.type==='month').value;
    return validMonth(month)?month:null;
  };
  const todayMonth=()=>monthOf(new Date());
  function monthsUntil(end,count=24) {
    const [year,month]=end.split('-').map(Number);
    return Array.from({length:count},(_,i)=>{
      const d=new Date(Date.UTC(year,month-1-i,1));
      return d.toISOString().slice(0,7);
    }).filter(validMonth).reverse();
  }
  function enrollmentMonth(e) {
    const recorded=monthOf(e?.enrolledAt) || monthOf(e?.createdAt);
    return recorded || todayMonth();
  }
  function dueFrom(e,cls) {
    return [enrollmentMonth(e),monthOf(cls.createdAt)].filter(Boolean).sort().at(-1);
  }
  const studentProjection = 'studentId fullName grade examType examYear olYear alYear academicYear status -_id';
  const contactProjection = ' guardianName guardianPhone motherName motherPhone fatherName fatherPhone studentWhatsApp createdAt';
  async function activeRoster(c) {
    const scope={instituteId:c.instituteId,classId:c.classId};
    const enrolled=await Enrollment.find({...scope,status:'active'}).select('studentId enrolledAt createdAt -_id').limit(5001).lean();
    if(enrolled.length>5000) {const error=new Error('Roster exceeds 5000 enrollments.');error.reportLimit=true;throw error;}
    const byId=new Map();
    enrolled.forEach(e=>{const previous=byId.get(e.studentId); if(!previous||enrollmentMonth(e)<enrollmentMonth(previous))byId.set(e.studentId,e);});
    const students=await Student.find({instituteId:c.instituteId,studentId:{$in:[...byId.keys()]},status:'active'}).select(studentProjection).sort({fullName:1,studentId:1}).lean();
    return {students,byId};
  }
  function monthState(c,firstMonth,month,payment,through) {
    const eligible=month>=firstMonth && month<=through;
    return {month,paid:!!payment,eligible,amountCents:payment?payment.amountCents:c.cls.monthlyFeeCents,recordedAt:payment?.recordedAt||null};
  }
  async function classContext(req,res,source) {
    const {instituteId,classId} = source || {};
    if (!validId(instituteId) || !validId(classId)) {
      respond(res,400,'Choose a valid class.'); return null;
    }
    const owned = await Institute.exists({instituteId,teacherId:req.educationAccount.accountId,status:'active'});
    if (!owned) { respond(res,404,'Institute not found.'); return null; }
    const cls = await Class.findOne({instituteId,classId,status:'active'}).lean();
    if (!cls) { respond(res,404,'Class not found.'); return null; }
    return {instituteId,classId,cls};
  }
  async function context(req,res,source) {
    const month = source?.month;
    if (!validMonth(month)) { respond(res,400,'Choose a valid month.'); return null; }
    const c = await classContext(req,res,source); if (!c) return null;
    const {cls} = c;
    if (!Number.isSafeInteger(cls.monthlyFeeCents) || cls.monthlyFeeCents < 0) {
      respond(res,409,'Class fee is not configured.'); return null;
    }
    return {...c,month};
  }
  // Monthly report: current active roster, restricted to months student was enrolled.
  router.get('/', async (req,res) => {
    try {
      const c=await context(req,res,req.query); if(!c)return;
      if(c.month>todayMonth())return respond(res,400,'Choose the current or a previous month.');
      const {students,byId}=await activeRoster(c);
      const payments=await Payment.find({instituteId:c.instituteId,classId:c.classId,month:c.month,studentId:{$in:students.map(s=>s.studentId)}}).select('studentId amountCents recordedAt -_id').lean();
      const paid=new Map(payments.map(p=>[p.studentId,p]));
      const rows=students.map(s=>({...s,...monthState(c,dueFrom(byId.get(s.studentId),c.cls),c.month,paid.get(s.studentId),c.month)})).filter(r=>r.eligible||r.paid);
      return res.json({success:true,month:c.month,className:c.cls.name,monthlyFeeCents:c.cls.monthlyFeeCents,rows});
    } catch(e) {if(e.reportLimit)return respond(res,413,e.message); console.error('Fee report failed:',e.name);return respond(res,500,'Unable to load fee report.');}
  });
  // Payment history for scanned student, including unpaid eligible months.
  router.get('/student-status', async (req,res) => {
    try {
      const c=await context(req,res,req.query);if(!c)return;
      const {studentId}=req.query;
      if(!validId(studentId))return respond(res,400,'Invalid student.');
      if(c.month>todayMonth())return respond(res,400,'Choose the current or a previous month.');
      const scope={instituteId:c.instituteId,classId:c.classId,studentId};
      const [student,enrollment]=await Promise.all([
        Student.exists({instituteId:c.instituteId,studentId,status:'active'}),
        Enrollment.findOne({...scope,status:'active'}).select('studentId enrolledAt createdAt -_id').lean()
      ]);
      if(!student||!enrollment)return respond(res,404,'Active enrollment not found.');
      const through=todayMonth(),firstTrackedMonth=dueFrom(enrollment,c.cls);
      const months=monthsUntil(through);
      const queryMonths=[...new Set([...months,c.month])];
      const payments=await Payment.find({...scope,month:{$in:queryMonths}}).select('month amountCents recordedAt -_id').lean();
      const byMonth=new Map(payments.map(p=>[p.month,p]));
      const history=months.map(m=>monthState(c,firstTrackedMonth,m,byMonth.get(m),through)).filter(r=>r.eligible||r.paid).reverse();
      const selected=monthState(c,firstTrackedMonth,c.month,byMonth.get(c.month),through);
      return res.json({success:true,studentId,...selected,monthlyFeeCents:c.cls.monthlyFeeCents,history,
        firstTrackedMonth,throughMonth:through,windowStart:months[0]});
    } catch(e){console.error('Student fee lookup failed:',e.name);return respond(res,500,'Unable to load student fee status.');}
  });

  // Current active students with recorded gaps, last 24 months.
  router.get('/arrears', async (req,res) => {
    try {
      const c=await context(req,res,req.query);if(!c)return;
      if(c.month>todayMonth())return respond(res,400,'Choose the current or a previous month.');
      const {students,byId}=await activeRoster(c);
      const months=monthsUntil(c.month);
      const payments=await Payment.find({instituteId:c.instituteId,classId:c.classId,month:{$in:months},studentId:{$in:students.map(s=>s.studentId)}}).select('studentId month amountCents recordedAt -_id').lean();
      const paid=new Map(payments.map(p=>[JSON.stringify([p.studentId,p.month]),p]));
      const rows=students.map(s=>{
        const firstMonth=dueFrom(byId.get(s.studentId),c.cls);
        const missing=months.map(m=>monthState(c,firstMonth,m,paid.get(JSON.stringify([s.studentId,m])),c.month)).filter(r=>r.eligible&&!r.paid&&r.amountCents>0);
        return {studentId:s.studentId,fullName:s.fullName,grade:s.grade,examType:s.examType,examYear:s.examYear,olYear:s.olYear,alYear:s.alYear,missing,
          arrearsCount:missing.filter(r=>r.month<c.month).length,estimatedCents:missing.reduce((sum,r)=>sum+r.amountCents,0)};
      }).filter(r=>r.missing.length).sort((a,b)=>b.missing.length-a.missing.length||a.fullName.localeCompare(b.fullName));
      return res.json({success:true,month:c.month,windowStart:months[0],monthlyFeeCents:c.cls.monthlyFeeCents,rows});
    }catch(e){if(e.reportLimit)return respond(res,413,e.message);console.error('Arrears report failed:',e.name);return respond(res,500,'Unable to load unpaid student list.');}
  });

  // Recorded monthly activity, including former students' historic records.
  router.get('/analytics', async (req,res)=>{
    try{
      const c=await classContext(req,res,req.query);if(!c)return;
      const end=req.query.month||todayMonth();
      if(!validMonth(end)||end>todayMonth())return respond(res,400,'Invalid reporting month.');
      const months=monthsUntil(end,12);
      const scope={instituteId:c.instituteId,classId:c.classId};
      const [activity,fees]=await Promise.all([
        Attendance.aggregate([
          {$match:{...scope,status:'present'}},
          {$project:{studentId:1,month:{$cond:[{$eq:[{$type:'$attendanceDate'},'date']},{$dateToString:{format:'%Y-%m',date:'$attendanceDate',timezone:'Asia/Colombo'}},{$substrBytes:[{$convert:{input:'$attendanceDate',to:'string',onError:'',onNull:''}},0,7]}]}}},
          {$match:{month:{$in:months}}},
          {$group:{_id:{month:'$month',studentId:'$studentId'},visits:{$sum:1}}},
          {$group:{_id:'$_id.month',students:{$sum:1},visits:{$sum:'$visits'}}}
        ]),
        Payment.aggregate([
          {$match:{...scope,month:{$in:months}}},
          {$group:{_id:'$month',paidStudents:{$sum:1},amountCents:{$sum:'$amountCents'}}}
        ])
      ]);
      const a=new Map(activity.map(x=>[x._id,x])),f=new Map(fees.map(x=>[x._id,x]));
      const created=monthOf(c.cls.createdAt);
      const rows=months.filter(m=>!created||m>=created).map(m=>({month:m,students:a.get(m)?.students||0,visits:a.get(m)?.visits||0,paidStudents:f.get(m)?.paidStudents||0,amountCents:f.get(m)?.amountCents||0}));
      return res.json({success:true,month:end,rows,className:c.cls.name});
    }catch(e){console.error('Class analytics failed:',e.name);return respond(res,500,'Unable to load class analytics.');}
  });

  // Full student details for authorized owner only; never include QR tokens, credentials or private security fields.
  router.get('/directory',async(req,res)=>{
    try {
      const {instituteId,classId}=req.query;
      if(!validId(instituteId))return respond(res,400,'Choose an institute.');
      const owned=await Institute.exists({instituteId,teacherId:req.educationAccount.accountId,status:'active'});
      if(!owned)return respond(res,404,'Institute not found.');
      let cls=null,filter={instituteId};
      if(classId){
        const c=await classContext(req,res,req.query);if(!c)return;cls=c.cls;
        const {students}=await activeRoster(c);filter={instituteId,studentId:{$in:students.map(s=>s.studentId)},status:'active'};
      }
      const students=await Student.find(filter).select(studentProjection+contactProjection).sort({fullName:1,studentId:1}).limit(5001).lean();
      if(students.length>5000)return respond(res,413,'Directory exceeds 5000 students. Select a class.');
      const enrollments=await Enrollment.find({instituteId,studentId:{$in:students.map(s=>s.studentId)},status:'active'}).select('studentId classId -_id').limit(20001).lean();
      if(enrollments.length>20000)return respond(res,413,'Too many enrollment records. Export a smaller class.');
      const classIds=[...new Set(enrollments.map(e=>e.classId))];
      const classes=await Class.find({instituteId,classId:{$in:classIds},status:'active'}).select('classId name grade batch subject -_id').lean();
      const labels=new Map(classes.map(x=>[x.classId,[x.name,'Grade '+x.grade,x.batch].filter(Boolean).join(' — ')]));
      const byStudent=new Map();
      enrollments.forEach(e=>{if(labels.has(e.classId)){const list=byStudent.get(e.studentId)||[];list.push(labels.get(e.classId));byStudent.set(e.studentId,list);}});
      const rows=students.map(s=>({...s,classNames:[...new Set(byStudent.get(s.studentId)||[])]}));
      return res.json({success:true,class:cls?{classId:cls.classId,name:cls.name,grade:cls.grade,batch:cls.batch,subject:cls.subject}:null,rows});
    }catch(e){if(e.reportLimit)return respond(res,413,e.message);console.error('Student directory failed:',e.name);return respond(res,500,'Unable to load student directory.');}
  });

  // Class roster: all active enrolled students, not just a directory page.
  router.get('/roster', async (req,res) => {
    try {
      const c = await classContext(req,res,req.query); if (!c) return;
      const scope = {instituteId:c.instituteId,classId:c.classId};
      const enrollments = await Enrollment.find({...scope,status:'active'}).select('studentId -_id').limit(5001).lean();
      if (enrollments.length > 5000) return respond(res,413,'Roster exceeds 5000 enrollments. Export unavailable.');
      const ids = [...new Set(enrollments.map(e => e.studentId))];
      const rows = await Student.find({instituteId:c.instituteId,studentId:{$in:ids},status:'active'})
        .select('studentId fullName grade examType examYear olYear alYear -_id').sort({fullName:1,studentId:1}).lean();
      const {classId,name,grade,batch,subject} = c.cls;
      return res.json({success:true,class:{classId,name,grade,batch,subject},rows});
    } catch(e) { console.error('Class roster failed:',e.name); return respond(res,500,'Unable to load class roster.'); }
  });
  // Record a full monthly payment. Amount derives from the class, never the client.
  router.post('/mark-paid', async (req,res) => {
    try {
      const c = await context(req,res,req.body); if (!c) return;
      const {studentId} = req.body;
      if(c.month>todayMonth())return respond(res,400,'Future payments are not supported.');
      if (!validId(studentId)) return respond(res,400,'Invalid student.');
      const scope = {instituteId:c.instituteId,classId:c.classId,studentId};
      const [student,enrollment] = await Promise.all([
        Student.exists({instituteId:c.instituteId,studentId,status:'active'}),
        Enrollment.findOne({...scope,status:'active'}).select('studentId enrolledAt createdAt -_id').lean()
      ]);
      if (!student || !enrollment) return respond(res,404,'Active enrollment not found.');
      const existing=await Payment.findOne({...scope,month:c.month}).select('month -_id').lean();
      if(existing)return res.json({success:true,alreadyPaid:true});
      if(c.month<dueFrom(enrollment,c.cls))return respond(res,400,'Month predates the recorded enrollment.');
      if (c.cls.monthlyFeeCents === 0) return respond(res,400,'Set a positive monthly class fee first.');
      // Confirm index availability before writes, including deployments with autoIndex disabled.
      await Payment.createIndexes();
      const filter = {...scope,month:c.month};
      try {
        const result = await Payment.updateOne(filter,{$setOnInsert:{...filter,amountCents:c.cls.monthlyFeeCents,recordedBy:req.educationAccount.accountId,recordedAt:new Date()}},{upsert:true,runValidators:true});
        return res.json({success:true,alreadyPaid:result.upsertedCount === 0});
      } catch(e) {
        if(e.code === 11000) return res.json({success:true,alreadyPaid:true});
        throw e;
      }
    } catch (e) { console.error('Fee record failed:',e.name); return respond(res,500,'Unable to record payment.'); }
  });
  console.log('SSR EDUCATION FEES V3 READY');
  return router;
};
