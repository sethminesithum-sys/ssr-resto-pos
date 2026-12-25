import React, { useEffect, useState } from 'react';
import educationApi from './educationApi';
import { classLabel } from './educationCohorts';
import {reportError} from './educationReports';

const money = cents => 'LKR ' + (cents / 100).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const monthNow = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit'}).formatToParts(new Date()).filter(p => ['year','month'].includes(p.type)).sort((a,b) => a.type === 'year' ? -1 : 1).map(p => p.value).join('-');
const button = 'rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40';
const input = 'w-full rounded-lg border border-slate-300 bg-white p-3';
const esc = x => String(x ?? '').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
// Protect spreadsheet users from formula injection.
const csv = x => '"' + String(x ?? '').replace(/^[\s\u0000-\u001f]*[=+@-]/,m=>"'"+m).replace(/"/g,'""') + '"';

export default function MonthlyFeesPanel({instituteId,classes,logout}) {
  const [classId,setClassId] = useState('');
  const [month,setMonth] = useState(monthNow);
  const [report,setReport] = useState(null);
  const [status,setStatus] = useState('all');
  const [loading,setLoading] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [message,setMessage] = useState('');
  const [refresh,setRefresh] = useState(0);
  const fail = e => { if(e.response?.status === 401) return logout(); setError(reportError(e)); };
  useEffect(()=>{
    let current = true;
    setReport(null); setError('');
    if (!classId || !month) {setLoading(false);return;}
    setLoading(true);
    educationApi.get('/fees',{params:{instituteId,classId,month}})
      .then(r=>{if(current) {if(!r.data.success || !Array.isArray(r.data.rows)) throw new Error('Invalid fee report response.');setReport(r.data);}})
      .catch(e=>{if(current) fail(e);})
      .finally(()=>{if(current) setLoading(false);});
    return ()=>{current=false;};
  },[instituteId,classId,month,refresh]);

  async function record(row) {
    if (busy || row.paid || row.eligible!==true || row.amountCents<=0 || !window.confirm('Confirm full payment received: '+row.fullName+' — '+month+' — '+money(row.amountCents)+'?')) return;
    setBusy(true);setError('');setMessage('');
    try {
      const r=await educationApi.post('/fees/mark-paid',{instituteId,classId,month,studentId:row.studentId});
      if (!r.data.success) throw new Error('Payment not confirmed.');
      setMessage(r.data.alreadyPaid?'Payment already recorded.':'Payment recorded.');
      setReport(null);setRefresh(v=>v+1);
    } catch(e){fail(e);} finally{setBusy(false);}
  }
  const rows = report?.rows || [];
  const visible = rows.filter(r=>status==='all'||(status==='paid'?r.paid:!r.paid&&r.amountCents>0));
  const paid=rows.filter(r=>r.paid);
  const unpaid=rows.filter(r=>!r.paid&&r.amountCents>0);
  const exportRows=()=>[['Student ID','Name','Grade','Month','Status','Amount (LKR)'],...visible.map(r=>[r.studentId,r.fullName,r.grade,month,r.paid?'Paid':r.amountCents===0?'No fee':'Not recorded',(r.amountCents/100).toFixed(2)])];
  function exportCsv(){
    const blob=new Blob(['\uFEFF'+exportRows().map(r=>r.map(csv).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='SSR-Fees-'+month+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function printPdf(){
    const w=window.open('','_blank');if(!w){setError('Allow popups to print this report.');return;}
    w.document.write('<!doctype html><html><head><title>Fee Report</title><style>body{font:14px Arial;margin:32px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:8px;text-align:left}h1{font-size:22px}</style></head><body><h1>SSR Tech Solutions — Monthly Fees</h1><p>'+esc(classes.find(c=>c.classId===classId) ? classLabel(classes.find(c=>c.classId===classId)) : report.className)+' · '+esc(month)+' · '+esc(status)+'</p><p>Current active enrollment roster</p><table>'+exportRows().map((r,i)=>'<tr>'+r.map(x=>'<'+(i?'td':'th')+'>'+esc(x)+'</'+(i?'td':'th')+'>').join('')+'</tr>').join('')+'</table></body></html>');w.document.close();w.focus();w.print();
  }
  return <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
    <h3 className="text-xl font-semibold">Monthly class fees</h3>
    <p className="my-2 text-sm text-slate-500">Record full fees already received, once per student, class and month. This does not collect money online.</p>
    <div className="grid gap-3 my-4 sm:grid-cols-2">
      <label className="text-sm font-medium">Class<select className={input} value={classId} disabled={busy} onChange={e=>{setMessage('');setReport(null);setClassId(e.target.value);}}><option value="">Select class</option>{classes.filter(c=>c.status==='active').map(c=><option key={c.classId} value={c.classId}>{classLabel(c)}</option>)}</select></label>
      <label className="text-sm font-medium">Month<input className={input} type="month" value={month} min="2000-01" max={monthNow()} disabled={busy} onChange={e=>{setMessage('');setReport(null);setMonth(e.target.value);}}/></label>
    </div>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    {message && <p role="status" className="rounded-lg bg-emerald-50 p-3">{message}</p>}
    {loading && <p className="my-3">Loading monthly report…</p>}
    {report && <><div className="grid grid-cols-2 gap-3 my-5 sm:grid-cols-3">
      <div className="rounded-lg border p-3"><p className="text-sm text-slate-500">Paid students</p><p className="text-xl font-bold">{paid.length}</p></div>
      <div className="rounded-lg border p-3"><p className="text-sm text-slate-500">Unpaid students</p><p className="text-xl font-bold">{unpaid.length}</p></div>
      <div className="rounded-lg border p-3"><p className="text-sm text-slate-500">Recorded amount</p><p className="text-lg font-bold">{money(paid.reduce((n,r)=>n+r.amountCents,0))}</p></div>
    </div><p className="mb-3 text-xs text-slate-500">Current active roster, eligible from recorded enrollment. Missing payments are not proof of debt; confirm offline receipts. Unpaid estimates use the current class fee; paid records keep their original amount. No partial payments or reversals.</p>
    <div className="flex flex-wrap gap-2 mb-4"><select aria-label="Payment status" className="rounded-lg border p-2" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All</option><option value="paid">Paid</option><option value="unpaid">Unpaid</option></select><button className={button} onClick={exportCsv}>Export CSV (Excel)</button><button className={button} onClick={printPdf}>Print / Save PDF</button></div>
    <div className="overflow-x-auto"><table className="min-w-[600px] w-full text-left text-sm"><thead className="bg-slate-100"><tr>{['Student','Grade','Amount','Status','Action'].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{visible.map(r=><tr key={r.studentId} className="border-b"><td className="p-3">{r.fullName}<div className="text-xs text-slate-500">{r.studentId}</div></td><td>{r.grade}</td><td>{money(r.amountCents)}</td><td>{r.paid?'Paid':r.amountCents===0?'No fee':'Not recorded'}</td><td>{!r.paid&&<button className={button} disabled={busy||loading||r.eligible!==true||r.amountCents<=0} onClick={()=>record(r)}>Mark paid</button>}</td></tr>)}</tbody></table>{!visible.length&&<p className="p-4 text-sm">No matching students.</p>}</div></>}
  </section>;
}
