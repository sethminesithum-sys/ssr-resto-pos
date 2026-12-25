import React, { useEffect, useState } from 'react';
import educationApi from './educationApi';
import { classLabel, studentExamLabel } from './educationCohorts';
import {openReport,reportError} from './educationReports';

const button = 'rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40';
const input = 'w-full rounded-lg border border-slate-300 bg-white p-3';
const headers = ['No.', 'Student ID', 'Student name', 'Grade', 'Exam year', 'Status','Classes'];
const cells = (s, i) => [i + 1,s.studentId,s.fullName,s.grade,studentExamLabel(s)||'Not recorded',s.status||'—',(s.classNames||[]).join('; ')||'Not enrolled'];
const value = x=>x===undefined||x===null||x===''?'Not recorded':String(x);
const registeredDate = x=>x&&Number.isFinite(new Date(x).getTime())?new Date(x).toLocaleDateString('en-GB',{timeZone:'Asia/Colombo'}):'Not recorded';

export default function ClassRosterPanel({instituteId,instituteName,teacherName,classes,initialClassId,logout}) {
  const [classId,setClassId] = useState(initialClassId || '');
  const [roster,setRoster] = useState(null);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState('');
  const [reload,setReload] = useState(0);
  useEffect(() => {
    let active = true;
    setRoster(null); setError('');
    if (!classId) {setLoading(false);return;}
    setLoading(true);
    educationApi.get('/fees/directory',{params:{instituteId,...(classId==='all'?{}:{classId})}})
      .then(r => {
        if (!active) return;
        if (!r.data.success || !Array.isArray(r.data.rows)) throw new Error('Invalid directory response.');
        if(classId!=='all'&&r.data.class?.classId!==classId)throw new Error('Class report does not match selection.');
        setRoster(r.data);
      })
      .catch(e => {if(active) {if(e.response?.status===401) logout(); else setError(reportError(e));}})
      .finally(() => {if(active)setLoading(false);});
    return () => {active=false;};
  },[instituteId,classId,reload]);

  function printReport(full=false) {
    if (!roster || loading || (classId!=='all'&&roster.class?.classId!==classId)) return;
    if(full&&!window.confirm('The detailed PDF contains private student and guardian contact details. Save only to a secure, authorized location. Continue?'))return;
    const reportName=roster.class?classLabel(roster.class):'All institute students';
    try{
      openReport(full?'Student Registration Details':'Class Student List',[teacherName,instituteName,reportName].filter(Boolean).join(' · '),({append,table})=>{
        append('p','Students in report: '+roster.rows.length);
        if(!full){table(headers,roster.rows.map(cells));return;}
        roster.rows.forEach((s,i)=>{
          const section=append('section');section.className='profile';
          append('h2',(i+1)+'. '+s.fullName+' · '+s.studentId,section);
          const details=append('div',undefined,section);details.className='detail';
          const entries=[['Status',s.status],['Grade',s.grade],['Exam type and year',studentExamLabel(s)],['O/L year',s.olYear||(s.examType==='OL'?s.examYear:null)],['A/L year',s.alYear||(s.examType==='AL'?s.examYear:null)],['Academic year',s.academicYear],['Registered date',registeredDate(s.createdAt)],['Active classes',(s.classNames||[]).join('; ')||'Not enrolled'],['Guardian name',s.guardianName],['Guardian phone',s.guardianPhone],['Mother name',s.motherName],['Mother phone',s.motherPhone],['Father name',s.fatherName],['Father phone',s.fatherPhone],['Student WhatsApp',s.studentWhatsApp]];
          entries.forEach(([label,v])=>{const d=append('div',undefined,details);append('strong',label+': ',d);append('span',value(v),d);});
        });
      },!full);
    }catch(e){setError(e.message);}
  }
  return <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
    <h3 className="text-xl font-semibold">Student reports</h3>
    <p className="my-2 text-sm text-slate-500">Select an active class or all institute students. Export the class list or all saved registration details.</p>
    <label className="block my-4 text-sm font-medium">Report scope
      <select className={input} value={classId} onChange={e=>{setRoster(null);setClassId(e.target.value);}}>
        <option value="">Choose report scope</option>
        <option value="all">All institute students</option>
        {classes.filter(c=>c.status==='active').map(c=><option key={c.classId} value={c.classId}>{classLabel(c)}</option>)}
      </select>
    </label>
    {error && <p role="alert" className="my-3 rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    {loading && <p>Loading student report…</p>}
    {roster && !loading && <><div className="my-4 flex flex-wrap items-center justify-between gap-3">
      <p className="font-semibold">{roster.rows.length} students</p>
      <div className="flex flex-wrap gap-2"><button className={button} onClick={()=>printReport(false)}>Student list PDF</button><button className="rounded-lg border px-4 py-3 text-sm font-semibold text-blue-700" onClick={()=>printReport(true)}>Full details PDF</button></div>
    </div>
    <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-100"><tr>{headers.map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{roster.rows.map((s,i)=><tr key={s.studentId} className="border-b">{cells(s,i).map((v,j)=><td key={j} className="p-3">{v}</td>)}</tr>)}</tbody></table></div>
    {!roster.rows.length && <p className="p-4 text-sm text-slate-500">No students match the selected report scope.</p>}</>}
    {classId && <button className="mt-4 rounded-lg border px-4 py-2 text-sm" disabled={loading} onClick={()=>{setRoster(null);setReload(v=>v+1);}}>Refresh list</button>}
  </section>;
}
