import React,{useState} from 'react';
import {defaultExam,examText,parseClassCohort,validExamYear} from './educationCohorts';
const inputStyle='w-full rounded-lg border border-slate-300 bg-white px-3 py-3';
const btn='rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50';
export default function ClassEditPanel({item,grades,busy,onCancel,onUpdate}) {
  const recorded=parseClassCohort(item);
  const [form,setForm]=useState({
    name:item.name||'',subject:item.subject||'',grade:Number(item.grade),batch:recorded?.batch||item.batch||'Main',
    examType:recorded?.examType||defaultExam(item.grade),examYear:recorded?.examYear||'',
    monthlyFee:Number.isSafeInteger(item.monthlyFeeCents)?String(item.monthlyFeeCents/100):'',
    type:item.type||'physical'
  });
  const [error,setError]=useState('');
  const change=(key,value)=>setForm(v=>({...v,[key]:value}));
  function save(event){
    event.preventDefault();setError('');
    const name=form.name.trim(),subject=form.subject.trim(),batchName=form.batch.trim(),fee=Number(form.monthlyFee);
    if(!name||!subject||!batchName||form.monthlyFee===''||!Number.isFinite(fee)||fee<0){setError('Complete the class name, subject, batch and valid fee.');return;}
    if(form.examYear!==''&&!validExamYear(form.examYear)){setError('Choose a valid exam year.');return;}
    const batch=form.examYear ? examText(form.examType)+' '+Number(form.examYear)+' - '+batchName : batchName;
    if(batch.length>100){setError('Batch name is too long.');return;}
    if(recorded&&!form.examYear){setError('Keep an exam year for an existing exam batch.');return;}
    const monthlyFeeCents=Math.round(fee*100);
    if(!Number.isSafeInteger(monthlyFeeCents)){setError('Fee is too large.');return;}
    const cohortChanged=Number(item.grade)!==form.grade||batch!==(item.batch||'Main');
    const feeChanged=monthlyFeeCents!==item.monthlyFeeCents;
    if(cohortChanged&&!window.confirm('Changing grade or batch is allowed only for a class with no enrollment or attendance/payment history. Existing records will never be moved. Continue?'))return;
    if(feeChanged&&!window.confirm('This changes the current class fee, including any unpaid months calculated using the class fee. Already recorded payments keep their original amount. Continue?'))return;
    onUpdate(event,{name,subject,grade:form.grade,batch,monthlyFeeCents,type:form.type,confirmFeeChange:feeChanged});
  }
  return <section className="mt-6 rounded-xl border border-blue-200 bg-blue-50/40 p-4 sm:p-5" aria-label="Edit class">
    <div className="mb-4 flex items-start justify-between gap-3">
      <div><h3 className="text-lg font-semibold">Edit class — {item.name}</h3><p className="text-sm text-slate-600">Existing student IDs, QR codes, enrollments, attendance and recorded payments are preserved.</p></div>
      <button type="button" disabled={busy} className="rounded-lg border bg-white px-3 py-2 text-sm" onClick={onCancel}>Cancel</button>
    </div>
    {error&&<p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    <form className="grid gap-4 md:grid-cols-2" onSubmit={save}>
      {['name','subject','batch'].map(key=><label className="text-sm font-medium" key={key}>{key==='name'?'Class name':key==='subject'?'Subject':'Batch name'}
        <input required disabled={busy} className={inputStyle} maxLength={key==='name'?150:key==='subject'?100:86} value={form[key]} onChange={e=>change(key,e.target.value)}/>
      </label>)}
      <label className="text-sm font-medium">Grade<select disabled={busy} className={inputStyle} value={form.grade} onChange={e=>setForm(v=>({...v,grade:Number(e.target.value),examType:defaultExam(e.target.value)}))}>
        {[...new Set([...(grades||[]),Number(item.grade)])].sort((a,b)=>a-b).map(g=><option key={g} value={g}>Grade {g}</option>)}
      </select></label>
      <label className="text-sm font-medium">Exam type<select disabled={busy} className={inputStyle} value={form.examType} onChange={e=>change('examType',e.target.value)}>
        <option value="OL">G.C.E. O/L</option><option value="AL">G.C.E. A/L</option>
      </select></label>
      <label className="text-sm font-medium">Exam year {recorded?'':'(optional for legacy class)'}<input disabled={busy} required={!!recorded} className={inputStyle} type="number" min="2000" max="2100" step="1" value={form.examYear} onChange={e=>change('examYear',e.target.value)}/></label>
      <label className="text-sm font-medium">Monthly fee (LKR)<input required disabled={busy} className={inputStyle} type="number" min="0" step="0.01" value={form.monthlyFee} onChange={e=>change('monthlyFee',e.target.value)}/></label>
      <label className="text-sm font-medium">Class type<select disabled={busy} className={inputStyle} value={form.type} onChange={e=>change('type',e.target.value)}>
        <option value="physical">Physical</option><option value="online">Online</option><option value="hybrid">Hybrid</option>
      </select></label>
      <button disabled={busy} className={btn}>{busy?'Saving…':'Save class changes'}</button>
    </form>
  </section>;
}
