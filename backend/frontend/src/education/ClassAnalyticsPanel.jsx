import React,{useEffect,useState} from 'react';
import educationApi from './educationApi';
import {classLabel} from './educationCohorts';
import {currentMonth,monthLabel,money,reportError} from './educationReports';

function Chart({title,description,rows,field,format=String,color='#2563eb'}){
  const max=Math.max(1,...rows.map(r=>r[field]));
  return <div className="rounded-xl border border-slate-200 bg-white p-4">
    <h4 className="font-semibold">{title}</h4><p className="mt-1 text-xs text-slate-500">{description}</p>
    {!rows.length?<p className="py-5 text-sm text-slate-500">No records in this period.</p>:<div className="mt-5 overflow-x-auto"><div className="flex items-end gap-2" style={{minWidth:Math.max(320,rows.length*60)}}>
      {rows.map(r=><div key={r.month} className="flex min-w-0 flex-1 flex-col items-center">
        <div className="flex h-40 w-full items-end justify-center border-b border-slate-200">
          <div className="flex w-full flex-col items-center justify-end gap-1" style={{height:'100%'}}><span className="text-[11px] font-medium tabular-nums">{format(r[field])}</span><div title={monthLabel(r.month)+': '+format(r[field])} style={{height:r[field]>0?Math.max(1,Math.round(115*r[field]/max)):0,background:color,width:'62%',borderRadius:'4px 4px 0 0'}}/></div>
        </div><span className="mt-2 whitespace-nowrap text-[11px] text-slate-500">{monthLabel(r.month)}</span>
      </div>)}
    </div></div>}
  </div>;
}
export default function ClassAnalyticsPanel({instituteId,classes,logout}){
  const [classId,setClassId]=useState('');
  const [month,setMonth]=useState(currentMonth);
  const [report,setReport]=useState(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [reload,setReload]=useState(0);
  useEffect(()=>{
    let active=true;setReport(null);setError('');
    if(!classId||!month){setLoading(false);return;}
    setLoading(true);
    educationApi.get('/fees/analytics',{params:{instituteId,classId,month}})
      .then(r=>{if(active){if(!r.data.success||!Array.isArray(r.data.rows))throw new Error('Invalid analytics response.');setReport(r.data);}})
      .catch(e=>{if(active){if(e.response?.status===401)logout();else setError(reportError(e));}})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[instituteId,classId,month,reload]);
  const rows=report?.rows||[],last=rows.at(-1),previous=rows.at(-2);
  const change=last&&previous?last.students-previous.students:null;
  const collecting=rows.reduce((n,r)=>n+r.amountCents,0);
  return <section className="space-y-5">
    <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
      <h3 className="text-xl font-semibold">Class analytics</h3>
      <p className="my-2 text-sm text-slate-500">Compare monthly attendance and class fee records over up to 12 months.</p>
      <div className="grid gap-3 sm:grid-cols-2 my-4">
        <label className="text-sm font-medium">Class<select className="w-full rounded-lg border border-slate-300 bg-white p-3" value={classId} onChange={e=>{setReport(null);setClassId(e.target.value);}}><option value="">Choose a class</option>{classes.filter(c=>c.status==='active').map(c=><option key={c.classId} value={c.classId}>{classLabel(c)}</option>)}</select></label>
        <label className="text-sm font-medium">Through month<input className="w-full rounded-lg border border-slate-300 bg-white p-3" type="month" min="2000-01" max={currentMonth()} value={month} onChange={e=>{setReport(null);setMonth(e.target.value);}}/></label>
      </div>
      {classId&&<button className="rounded-lg border px-4 py-2 text-sm" onClick={()=>{setReport(null);setReload(v=>v+1);}} disabled={loading}>Refresh analytics</button>}
      {error&&<p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}{loading&&<p className="mt-3">Loading recorded activity…</p>}
    </div>
    {report&&<><div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-500">Students attended · {monthLabel(month)}</p><p className="text-2xl font-semibold mt-2">{last?.students??'—'}</p><p className="mt-1 text-xs text-slate-500">{change===null?'No previous month for comparison':(change>0?'+':'')+change+' vs previous month'}</p></div>
      <div className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-500">Paid students · {monthLabel(month)}</p><p className="text-2xl font-semibold mt-2">{last?.paidStudents??'—'}</p></div>
      <div className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-500">Fees recorded for report months</p><p className="text-xl font-semibold mt-2">{money(collecting)}</p></div>
    </div>
    <Chart title="Student attendance trend" description="Distinct students marked present each month — not total class enrollment." rows={rows} field="students"/>
    <Chart title="Class fee payment trend" description="Number of students with a recorded full payment for each fee month." rows={rows} field="paidStudents" color="#0f766e"/>
    <div className="rounded-xl border bg-white p-4 overflow-x-auto"><h4 className="mb-3 font-semibold">Monthly totals</h4><table className="w-full min-w-[500px] text-left text-sm"><thead className="bg-slate-100"><tr>{['Month','Students attended','Attendance marks','Paid students','Recorded fees'].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.month} className="border-b"><td className="p-3">{monthLabel(r.month)}</td><td className="p-3">{r.students}</td><td className="p-3">{r.visits}</td><td className="p-3">{r.paidStudents}</td><td className="p-3">{money(r.amountCents)}</td></tr>)}</tbody></table></div>
    <p className="text-xs text-slate-500">Only stored attendance and payments are counted. An empty/zero month may mean no records yet, not necessarily zero enrollment. The current month is incomplete. Backdated payments count in the fee month, not the cash receipt month.</p>
    </>}
  </section>;
}
