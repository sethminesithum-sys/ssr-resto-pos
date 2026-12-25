// Additive route; keep the existing classRoutes.cjs unchanged.
const express = require('express');
const getInstituteModel = require('../models/Institute.cjs');
const getClassModel = require('../models/Class.cjs');
const getEnrollmentModel = require('../models/Enrollment.cjs');
const getClassSessionModel = require('../models/ClassSession.cjs');
const getAttendanceModel = require('../models/Attendance.cjs');
const createEducationAuth = require('../middleware/educationAuth.cjs');

module.exports = function createClassEditRoutes(connection) {
  const router = express.Router();
  const Institute = getInstituteModel(connection);
  const Class = getClassModel(connection);
  const Enrollment = getEnrollmentModel(connection);
  const ClassSession = getClassSessionModel(connection);
  const Attendance = getAttendanceModel(connection);
  const {requireEducationAuth,requireEducationRole} = createEducationAuth(connection);
  router.use(requireEducationAuth,requireEducationRole('owner'));
  router.use((req,res,next)=>{
    if(req.educationAccount?.status!=='active')return res.status(403).json({success:false,error:'Account is not active.'});
    res.set('Cache-Control','no-store');next();
  });
  const invalid=(res,status,error)=>res.status(status).json({success:false,error});
  const validId=v=>typeof v==='string'&&v.length>0&&v.length<=100&&v===v.trim();
  const validText=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max;
  const editFields=['name','subject','grade','batch','monthlyFeeCents','type'];
  router.patch('/:classId',async(req,res)=>{
    try {
      const body=req.body;
      if(!body||typeof body!=='object'||Array.isArray(body))return invalid(res,400,'Invalid class details.');
      if(Object.keys(body).some(k=>!['instituteId','confirmFeeChange',...editFields].includes(k)))return invalid(res,400,'Unexpected class field.');
      const {instituteId,name,subject,grade,batch,monthlyFeeCents,type,confirmFeeChange}=body;
      const classId=req.params.classId;
      if(!validId(instituteId)||!validId(classId))return invalid(res,400,'Invalid institute or class.');
      if(!validText(name,150)||!validText(subject,100)||!validText(batch,100)||
        !Number.isInteger(grade)||grade<6||grade>13||
        !Number.isSafeInteger(monthlyFeeCents)||monthlyFeeCents<0||
        !['physical','online','hybrid'].includes(type))return invalid(res,400,'Check class name, subject, grade, batch, fee and type.');
      const owner=await Institute.findOne({instituteId,teacherId:req.educationAccount.accountId,status:'active'}).lean();
      if(!owner)return invalid(res,404,'Institute not found.');
      if(Array.isArray(owner.grades)&&!owner.grades.map(Number).includes(grade))return invalid(res,400,'Grade unavailable in this institute.');
      const scope={instituteId,classId,status:'active'};
      const existing=await Class.findOne(scope).lean();
      if(!existing)return invalid(res,404,'Class not found.');
      const updates={name:name.trim(),subject:subject.trim(),grade,batch:batch.trim(),monthlyFeeCents,type};
      for(const key of editFields)if(!Class.schema.path(key))return invalid(res,409,'This class model does not support editing '+key+'.');
      const cohortChanged=Number(existing.grade)!==grade||String(existing.batch||'Main')!==updates.batch;
      if(cohortChanged) {
        // Grade/batch must not reclassify existing enrollment, attendance or fee history.
        const historyScope={instituteId,classId};
        const history=await Promise.all([
          Enrollment.exists(historyScope),ClassSession.exists(historyScope),Attendance.exists(historyScope),
          connection.collection('education_monthly_fee_payments').findOne(historyScope,{projection:{_id:1}})
        ]);
        if(history.some(Boolean))return invalid(res,409,'Grade or exam batch cannot be changed after enrollment, attendance or fee history exists. Create another class instead.');
      }
      if(existing.monthlyFeeCents!==monthlyFeeCents&&confirmFeeChange!==true)return invalid(res,400,'Confirm the class fee change first.');
      const changed=Object.fromEntries(editFields.filter(k=>existing[k]!==updates[k]).map(k=>[k,updates[k]]));
      if(!Object.keys(changed).length)return res.json({success:true,classId});
      // Do not bypass an immutable model field or write an unknown schema path.
      for(const key of Object.keys(changed))if(Class.schema.path(key).options.immutable)return invalid(res,409,'Class field '+key+' cannot be changed.');
      // Optimistic match on original field values, so concurrent class edits do not silently overwrite.
      const before={...scope,_id:existing._id};
      for(const key of Object.keys(changed)) before[key]=existing[key]===undefined?{$exists:false}:existing[key];
      const saved=await Class.findOneAndUpdate(before,{$set:changed},{new:true,runValidators:true,strict:'throw'});
      if(!saved)return invalid(res,409,'Class changed while editing. Refresh and try again.');
      return res.json({success:true,classId});
    } catch(error) {
      if(error?.code===11000)return invalid(res,409,'A class with these details already exists.');
      if(['ValidationError','CastError','StrictModeError'].includes(error?.name))return invalid(res,400,'Class details do not match model validation.');
      console.error('EDUCATION CLASS EDIT FAILED:',error?.name||'Error');
      return invalid(res,500,'Unable to update class.');
    }
  });
  console.log('EDUCATION CLASS EDIT API READY');
  return router;
};
