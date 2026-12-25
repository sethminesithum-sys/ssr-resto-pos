import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import educationApi from './educationApi';
import { classLabel } from './educationCohorts';
import { monthLabel, reportError } from './educationReports';

const button = 'rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40';
const input = 'w-full rounded-lg border border-slate-300 bg-white p-3';

export default function AttendancePanel({ instituteId, classes, logout }) {
  const [classId, setClassId] = useState('');
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [recent, setRecent] = useState([]);
  const [reload, setReload] = useState(0);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const cameraQueue = useRef(Promise.resolve());

  const fail = err => {
    if (err.response?.status === 401) return logout();
    setError(err.response?.data?.error || err.message || 'Unable to complete request.');
  };

  useEffect(() => {
    let active = true;
    setSession(null); setRecent([]); setResult(null); setError('');
    if (!classId) { setLoading(false); return; }
    setLoading(true);
    educationApi.get('/sessions/active', { params: { instituteId, classId } })
      .then(r => { if (active) setSession(r.data.session || null); })
      .catch(e => { if (active) fail(e); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [instituteId, classId, reload]);

  useEffect(() => {
    if (!scanning || !session?.sessionId) return;
    let cancelled = false, found = false, scanner;
    const start = cameraQueue.current.catch(() => {}).then(async () => {
      if (cancelled) return;
      scanner = new Html5Qrcode('attendance-camera');
      await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: 220 }, async qrToken => {
        if (cancelled || found) return;
        found = true;
        setBusy(true); setError('');
        try {
          const r = await educationApi.post('/attendance/scan', { instituteId, sessionId: session.sessionId, qrToken });
          if (!cancelled) {
            if (!r.data.success) throw new Error('Attendance not confirmed.');
            setResult({ ...r.data, duplicate: false });
            setRecent(old => [{ ...r.data.student, markedAt: r.data.attendance?.markedAt }, ...old].slice(0, 30));
          }
        } catch (e) {
          if (!cancelled) {
            if (e.response?.status === 409 && e.response.data?.alreadyMarked) setResult({ ...e.response.data, duplicate: true });
            else fail(e);
          }
        } finally {
          if (!cancelled) { setBusy(false); setScanning(false); }
        }
      });
    }).catch(e => { if (!cancelled) { setError(String(e)); setScanning(false); } });
    return () => {
      cancelled = true;
      cameraQueue.current = start.then(async () => {
        if (scanner?.isScanning) await scanner.stop();
        if (scanner) scanner.clear();
      }).catch(() => {});
    };
  }, [scanning, session?.sessionId, instituteId]);

  async function startSession() {
    setBusy(true); setError(''); setResult(null);
    try {
      const r = await educationApi.post('/sessions/start', { instituteId, classId });
      setSession(r.data.session); setRecent([]);
    } catch (e) {
      if (e.response?.status === 409) setReload(v => v + 1);
      else fail(e);
    } finally { setBusy(false); }
  }

  async function closeSession() {
    if (!session || !window.confirm('Close this class session?')) return;
    setBusy(true); setError('');
    try {
      await educationApi.post('/sessions/close', { instituteId, sessionId: session.sessionId });
      setSession(null); setResult(null);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  return <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
    <h3 className="text-xl font-semibold">Class attendance</h3>
    <p className="my-2 text-sm text-slate-500">Select the class, start a session and scan each enrolled student's QR card.</p>
    <label className="block my-4 text-sm font-medium">Class
      <select className={input} value={classId} disabled={loading || busy || scanning || paymentBusy} onChange={e => setClassId(e.target.value)}>
        <option value="">Choose a class</option>
        {classes.filter(c => c.status === 'active').map(c => <option key={c.classId} value={c.classId}>{classLabel(c)}</option>)}
      </select>
    </label>
    {error && <p role="alert" className="my-3 rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    {loading && <p>Checking for an active session…</p>}
    {classId && !loading && <div className="flex flex-wrap gap-2 mb-4">
      {!session && <button className={button} disabled={busy} onClick={startSession}>Start class session</button>}
      {session && <><span className="self-center rounded-lg bg-emerald-50 p-2 text-sm font-medium text-emerald-800">Active · {session.sessionDate}</span>
        <button className={button} disabled={busy || paymentBusy || !!result} onClick={() => {setResult(null);setError('');setScanning(v => !v);}}>{scanning ? 'Stop camera' : 'Scan next student'}</button>
        <button className="rounded-lg border px-4 py-3 text-sm" disabled={busy || scanning || paymentBusy} onClick={closeSession}>Close session</button></>}
      <button className="rounded-lg border px-4 py-3 text-sm" disabled={busy || scanning || paymentBusy} onClick={() => setReload(v => v + 1)}>Refresh session</button>
    </div>}
    <div id="attendance-camera" className="max-w-md" />
    {busy && scanning && <p className="my-3 text-sm">Saving attendance…</p>}
    {result && <div role="status" className={'my-4 rounded-lg p-4 ' + (result.duplicate ? 'bg-amber-50' : 'bg-emerald-50')}>
      <p className="font-bold">{result.duplicate ? 'Already recorded — no duplicate created' : 'Attendance recorded'}</p>
      <p>{result.student?.fullName} · {result.student?.studentId} · Grade {result.student?.grade}</p>
    </div>}
    {result?.student?.studentId && session && <AttendancePayment key={session.sessionId+':'+result.student.studentId}
      instituteId={instituteId} classId={classId} student={result.student} sessionDate={session.sessionDate}
      logout={logout} onBusy={setPaymentBusy} onContinue={()=>{setResult(null);setError('');setScanning(true);}}/>}
    {result && !result.student?.studentId && <div className="my-3"><p className="text-sm text-slate-600">Student details unavailable. Check fees from Monthly Fees.</p><button className={button} onClick={()=>{setResult(null);setScanning(true);}}>Continue scanning</button></div>}
    {!!recent.length && <div className="mt-5"><h4 className="font-semibold">Scans saved on this screen ({recent.length})</h4><p className="text-xs text-slate-500">This is not the full session report.</p>
      {recent.map((r,i) => <div key={r.studentId + i} className="border-b py-2 text-sm">{r.fullName} · {r.studentId}</div>)}</div>}
  </section>;
}

const sriLankaMonth = () => {
  const parts = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit'}).formatToParts(new Date());
  return parts.find(p=>p.type==='year').value+'-'+parts.find(p=>p.type==='month').value;
};
const money = cents => 'LKR '+(cents/100).toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});

function AttendancePayment({instituteId,classId,student,sessionDate,logout,onBusy,onContinue}) {
  const [month,setMonth] = useState(()=> /^20\d{2}-(0[1-9]|1[0-2])/.test(sessionDate || '') ? sessionDate.slice(0,7) : sriLankaMonth());
  const [info,setInfo] = useState(null);
  const [loading,setLoading] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [refresh,setRefresh] = useState(0);
  const mounted=useRef(true), lock=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  useEffect(()=>{
    let active=true;
    setInfo(null);setError('');
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) {setLoading(false);return;}
    setLoading(true);
    educationApi.get('/fees/student-status',{params:{instituteId,classId,studentId:student.studentId,month}})
      .then(r=>{if(active){if(!r.data.success || r.data.month!==month || r.data.studentId!==student.studentId) throw new Error('Payment status could not be verified.');setInfo(r.data);}})
      .catch(e=>{if(active){if(e.response?.status===401)logout();else setError(reportError(e));}})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[instituteId,classId,student.studentId,month,refresh]);

  async function record() {
    if (lock.current || busy || loading || !info || info.month!==month || info.paid || info.eligible!==true || info.amountCents<=0) return;
    if(!window.confirm('Confirm FULL payment received for '+student.fullName+' — '+month+' — '+money(info.amountCents)+'?'))return;
    lock.current=true;setBusy(true);onBusy(true);setError('');setNotice('');
    try {
      const r=await educationApi.post('/fees/mark-paid',{instituteId,classId,studentId:student.studentId,month});
      if(!r.data.success)throw new Error('Payment not confirmed.');
      if(mounted.current)setNotice(r.data.alreadyPaid?'Payment was already recorded.':'Payment recorded successfully.');
    }catch(e){
      if(mounted.current){
        if(e.response?.status===401)logout();
        else setNotice(e.response?.data?.error || 'Payment not confirmed. Check the status before trying again.');
      }
    }finally{
      lock.current=false;
      if(mounted.current){setInfo(null);setRefresh(v=>v+1);setBusy(false);onBusy(false);}
    }
  }
  return <div className="my-4 rounded-xl border border-slate-200 bg-white p-4">
    <h4 className="text-lg font-semibold">Monthly class fee and arrears</h4>
    {info && Array.isArray(info.history) && <div className="my-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border p-3"><p className="text-xs text-slate-500">Previous unpaid months</p><p className="text-xl font-bold">{info.history.filter(r=>r.eligible&&!r.paid&&r.amountCents>0&&r.month<info.throughMonth).length}</p></div>
        <div className="rounded-lg border p-3"><p className="text-xs text-slate-500">Estimated outstanding</p><p className="text-lg font-bold">{money(info.history.filter(r=>r.eligible&&!r.paid&&r.amountCents>0).reduce((n,r)=>n+r.amountCents,0))}</p></div>
        <div className="rounded-lg border p-3"><p className="text-xs text-slate-500">Paid months in report</p><p className="text-xl font-bold">{info.history.filter(r=>r.paid).length}</p></div>
      </div>
      <p className="my-3 text-sm font-medium">Choose a month to record payment</p>
      <div className="max-h-60 overflow-y-auto border rounded-lg divide-y">
        {info.history.map(r=><div key={r.month} className="flex flex-wrap items-center gap-2 justify-between p-3 text-sm">
          <span className="font-medium">{monthLabel(r.month)} {r.month===info.throughMonth?'(current)':''}</span>
          <span className={r.paid?'text-emerald-700':r.amountCents>0?'text-amber-800':'text-slate-500'}>{r.paid?'Paid':r.amountCents===0?'No fee':'Not recorded'} · {money(r.amountCents)}</span>
          <button disabled={busy||loading||r.month===month} className="rounded-lg border px-3 py-1.5 font-medium text-blue-700 disabled:opacity-40" onClick={()=>{setInfo(null);setNotice('');setMonth(r.month);}}>{r.month===month?'Selected':'Select'}</button>
        </div>)}
        {!info.history.length&&<p className="p-3 text-sm text-slate-500">No eligible months in this period.</p>}
      </div>
      <p className="mt-2 text-xs text-slate-500">Up to 24 months, from recorded enrollment. Missing records may include offline payments. Unpaid estimates use the current class fee.</p>
    </div>}
    <label className="my-3 block text-sm font-medium">Payment month
      <input className={input+' max-w-xs block mt-1'} type="month" min="2000-01" max={sriLankaMonth()} value={month} disabled={busy}
        onChange={e=>{setNotice('');setInfo(null);setMonth(e.target.value);}}/>
    </label>
    {loading && <p className="my-2 text-sm text-slate-500">Checking payment status…</p>}
    {error && <p role="alert" className="my-2 text-red-800">{error}</p>}
    {notice && <p role="status" className="my-2 text-sm">{notice}</p>}
    {info && info.month===month && <div className={'my-3 rounded-lg p-3 '+(info.paid?'bg-emerald-50':'bg-slate-100')}>
      <p className="font-semibold">{info.paid?'Paid — '+money(info.amountCents):!info.eligible?'Before recorded enrollment / not due':info.amountCents===0?'No fee configured / due':'Not recorded — '+money(info.amountCents)}</p>
      {info.paid && <p className="text-sm">This month is already recorded. Do not collect it again.</p>}
    </div>}
    <div className="flex flex-wrap gap-2">
      {info && !info.paid && info.eligible===true && info.amountCents>0 && <button className={button} disabled={busy||loading} onClick={record}>{busy?'Recording…':'Fee received — Mark '+monthLabel(month)+' paid'}</button>}
      <button className="rounded-lg border px-4 py-3 text-sm font-medium" disabled={busy} onClick={onContinue}>{info?.paid?'Continue to next student':'No payment now — Next student'}</button>
      <button className="rounded-lg border px-4 py-3 text-sm" disabled={busy||loading} onClick={()=>{setNotice('');setInfo(null);setRefresh(v=>v+1);}}>Refresh fee status</button>
    </div>
    <p className="mt-3 text-xs text-slate-500">Skipping payment does not undo attendance or change an existing payment. Record only money actually received.</p>
  </div>;
}
