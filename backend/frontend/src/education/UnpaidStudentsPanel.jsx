import React,{useEffect,useRef,useState} from 'react';
import educationApi from './educationApi';
import {classLabel, studentExamLabel} from './educationCohorts';
import {currentMonth,monthLabel,money,reportError,openReport} from './educationReports';
const button='rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40';
const input='w-full rounded-lg border border-slate-300 bg-white p-3';

export default function UnpaidStudentsPanel({instituteId,instituteName,classes,logout}) {
  const [classId,setClassId]=useState('');
  const [month,setMonth]=useState(currentMonth);
  const [report,setReport]=useState(null);
  const [search,setSearch]=useState('');
  const [loading,setLoading]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [reload,setReload]=useState(0);
  const lock=useRef(false);
  useEffect(()=>{
    let active=true;setReport(null);setError('');
    if(!classId||!month){setLoading(false);return;}
    setLoading(true);
    educationApi.get('/fees/arrears',{params:{instituteId,classId,month}})
      .then(r=>{if(active){if(!r.data.success||!Array.isArray(r.data.rows))throw new Error('Invalid arrears response.');setReport(r.data);}})
      .catch(e=>{if(active){if(e.response?.status===401)logout();else setError(reportError(e));}})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[instituteId,classId,month,reload]);
  async function record(student,fee){
    if(lock.current||busy||loading||!report||!fee.eligible||fee.paid||fee.amountCents<=0)return;
    if(!window.confirm('Confirm full fee actually received: '+student.fullName+' · '+monthLabel(fee.month)+' · '+money(fee.amountCents)+'?'))return;
    lock.current=true;setBusy(true);setNotice('');setError('');
    try{
      const r=await educationApi.post('/fees/mark-paid',{instituteId,classId,studentId:student.studentId,month:fee.month});
      if(!r.data.success)throw new Error('Payment not confirmed.');
      setNotice(r.data.alreadyPaid?'Already recorded.':'Payment recorded.');
    }catch(e){if(e.response?.status===401)logout();else setNotice(reportError(e)+' — verify status before collecting again.');}
    finally{setReport(null);setReload(v=>v+1);setBusy(false);lock.current=false;}
  }
  const rows=report?.rows||[];
  const visible=rows.filter(s=>(s.fullName+' '+s.studentId).toLowerCase().includes(search.toLowerCase()));
  const past=rows.filter(s=>s.arrearsCount>0).length;
  function print(){
    if(!report||busy||loading)return;
    try{openReport('Unpaid Student Report',instituteName+' · '+classLabel(classes.find(c=>c.classId===classId)||{name:'Class'})+' · '+monthLabel(report.windowStart)+' to '+monthLabel(month),({append,table})=>{
      append('p','Missing payment records, not independently verified debts. Estimates use the current fee. Filter: '+(search||'All students'));
      table(['Student ID','Student name','Exam','Months not recorded','Estimated due'],visible.map(s=>[s.studentId,s.fullName,studentExamLabel(s)||'—',s.missing.map(r=>monthLabel(r.month)).join(', '),money(s.estimatedCents)]));
    },true);}catch(e){setError(e.message);}
  }
  return <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
    <h3 className="text-xl font-semibold">Unpaid students & arrears</h3>
    <p className="my-2 text-sm text-slate-500">View students with missing recorded monthly payments. Check offline receipts before collecting.</p>
    <div className="grid gap-3 my-4 sm:grid-cols-2">
      <label className="text-sm font-medium">Class<select className={input} value={classId} disabled={busy} onChange={e=>{setReport(null);setNotice('');setClassId(e.target.value);}}><option value="">Select class</option>{classes.filter(c=>c.status==='active').map(c=><option value={c.classId} key={c.classId}>{classLabel(c)}</option>)}</select></label>
      <label className="text-sm font-medium">Through month<input type="month" className={input} min="2000-01" max={currentMonth()} value={month} disabled={busy} onChange={e=>{setReport(null);setNotice('');setMonth(e.target.value);}}/></label>
    </div>
    {error&&<p role="alert" className="my-3 rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    {notice&&<p role="status" className="my-3 rounded-lg bg-slate-100 p-3">{notice}</p>}
    {loading&&<p className="my-3">Loading unpaid student records…</p>}
    {report&&<><div className="grid gap-3 sm:grid-cols-3 my-4">
      {[[rows.length,'Students with missing fees'],[past,'Students with previous arrears'],[money(rows.reduce((n,r)=>n+r.estimatedCents,0)),'Estimated outstanding']].map(([v,l])=><div key={l} className="rounded-lg border p-4"><p className="text-sm text-slate-500">{l}</p><p className="mt-2 text-xl font-bold">{v}</p></div>)}
    </div>
    <p className="my-2 text-xs text-slate-500">Report window: {monthLabel(report.windowStart)} to {monthLabel(report.month)}. Current active enrollments only; no months before recorded class/enrollment start. Current fee used for all estimates.</p>
    <div className="flex flex-wrap gap-3 my-4"><input className={input+' max-w-sm'} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name or student ID"/><button className={button} disabled={busy} onClick={print}>Print / Save PDF</button><button className="rounded-lg border px-4 py-2" disabled={busy} onClick={()=>{setReport(null);setReload(v=>v+1);}}>Refresh</button></div>
    <div className="divide-y">{visible.map(s=><div key={s.studentId} className="py-4"><div className="flex flex-wrap items-baseline justify-between gap-2"><div><p className="font-semibold">{s.fullName}</p><p className="text-sm text-slate-500">{s.studentId} · {studentExamLabel(s)||'Grade '+s.grade}</p></div><p className="font-semibold text-amber-800">{money(s.estimatedCents)} <span className="text-xs font-normal">({s.missing.length} months)</span></p></div><div className="my-3 flex flex-wrap gap-2">{s.missing.map(fee=><button key={fee.month} className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-blue-700 hover:bg-blue-50 disabled:opacity-40" disabled={busy||loading} onClick={()=>record(s,fee)}>{monthLabel(fee.month)} · Mark paid</button>)}</div></div>)}</div>
    {!visible.length&&<p className="py-5 text-sm text-slate-500">No matching unpaid students in the reporting period.</p>}</>}
  </section>;
}
