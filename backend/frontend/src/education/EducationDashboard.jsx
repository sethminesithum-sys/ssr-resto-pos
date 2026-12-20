
import { Html5Qrcode } from 'html5-qrcode';
import React, { useEffect, useState } from 'react';
import { motion, MotionConfig } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import educationApi, { clearEducationToken } from './educationApi';

const symbols = { Overview: '▦', Institutes: '▤', Classes: '▥', Students: '♙', Enrollments: '✓' };

const studentFields = [['fullName','Student name'],['grade','Grade'],['academicYear','Academic year'],['olYear','O/L year'],['alYear','A/L year'],['motherName','Mother name'],['motherPhone','Mother phone'],['fatherName','Father name'],['fatherPhone','Father phone'],['guardianName','Guardian name'],['guardianPhone','Guardian phone'],['studentWhatsApp','Student WhatsApp']];
const yearFields = ["academicYear","olYear","alYear"];
const grades = [6, 7, 8, 9, 10, 11, 12, 13];

const inputStyle =
  'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none transition-all duration-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-400';

const buttonStyle =
  'rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white shadow-md shadow-indigo-200 transition-all duration-200 hover:bg-indigo-700 hover:-translate-y-0.5 disabled:opacity-50 disabled:transform-none';

export default function EducationDashboard() {
  const navigate = useNavigate();

  const [edit, setEdit] = useState(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [recipient, setRecipient] = useState('');
  const [qr, setQr] = useState(null);
  const [qrBusy, setQrBusy] = useState(false);
  const [account, setAccount] = useState(null);
  const [institutes, setInstitutes] = useState([]);
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [enrollments, setEnrollments] = useState([]);

  const [instituteId, setInstituteId] = useState('');
  const [tab, setTab] = useState('Students');
  useEffect(() => {
    if (!scanOpen || !instituteId || tab !== 'Students') return;
    const scanner = new Html5Qrcode('student-camera');
    let cancelled = false, found = false;
    const started = scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: 220 }, async token => {
      if (cancelled || found) return;
      found = true;
      try {
        const result = await educationApi.post('/students/scan', { instituteId, token });
        if (!cancelled) setScanResult(result.data.student);
      } catch (err) { if (!cancelled) showError(err); }
      finally { if (!cancelled) setScanOpen(false); }
    }).catch(err => { if (!cancelled) { setError(String(err)); setScanOpen(false); } });
    return () => { cancelled = true; started.then(async () => { if (scanner.isScanning) await scanner.stop(); scanner.clear(); }).catch(() => {}); };
  }, [scanOpen, instituteId, tab]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [refresh, setRefresh] = useState(0);

  const [instituteForm, setInstituteForm] = useState({
    name: '',
    location: '',
    type: 'physical'
  });

  const [classForm, setClassForm] = useState({
    name: '',
    subject: '',
    grade: 6,
    batch: 'Main',
    monthlyFee: '',
    type: 'physical'
  });

  const [studentForm, setStudentForm] = useState({
    fullName: '',
    grade: 6,
    guardianName: '',
    guardianPhone: '',
      motherPhone: '',
      fatherPhone: '',
      motherName: '',
      fatherName: '',
      academicYear: '',
      olYear: '',
      alYear: '',
      studentWhatsApp: '',

  });

  const [enrollmentForm, setEnrollmentForm] = useState({
    studentId: '',
    classId: ''
  });

  const selectedInstitute = institutes.find(
    item => item.instituteId === instituteId
  );

  const availableGrades = selectedInstitute?.grades || grades;

  function logout() {
    clearEducationToken();
    navigate('/education/login', { replace: true });
  }

  function showError(err) {
    if (err.response?.status === 401) {
      logout();
      return;
    }

    setError(
      err.response?.data?.error ||
      err.message ||
      'Something went wrong.'
    );
  }

  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        const profile = await educationApi.get('/auth/me');
        const result = await educationApi.get('/institutes');

        if (!active) return;

        setAccount(profile.data.account);
        setInstitutes(result.data.institutes || []);

        const first = result.data.institutes?.[0];

        if (first) {
          setInstituteId(first.instituteId);
        }
      } catch (err) {
        if (active) showError(err);
      } finally {
        if (active) setLoading(false);
      }
    }

    initialize();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    if (!instituteId) {
      setClasses([]);
      setStudents([]);
      setEnrollments([]);
      setTotal(0);
      setTotalPages(0);
      return;
    }

    async function loadData() {
      try {
        const [classResult, studentResult, enrollmentResult] =
          await Promise.all([
            educationApi.get('/classes', {
              params: { instituteId }
            }),
            educationApi.get('/students', {
              params: { instituteId, search, page }
            }),
            educationApi.get('/enrollments', {
              params: { instituteId }
            })
          ]);

        if (!active) return;

        setClasses(classResult.data.classes || []);
        setStudents(studentResult.data.students || []);
        setTotal(studentResult.data.total || 0);
        setTotalPages(studentResult.data.totalPages || 0);
        setEnrollments(
          enrollmentResult.data.enrollments || []
        );
      } catch (err) {
        if (active) showError(err);
      }
    }

    const timer = setTimeout(loadData, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [instituteId, search, page, refresh]);

  async function submit(event, action) {
    event.preventDefault();

    setBusy(true);
    setError('');
    setMessage('');

    try {
      await action();
      setRefresh(value => value + 1);
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  }

  function changeInstitute(id) {
    setQr(null);
    setEdit(null);
    setScanOpen(false);
    setScanResult(null);
    setInstituteId(id);
    setSearch('');
    setPage(1);
    setClasses([]);
    setStudents([]);
    setEnrollments([]);
    setTotal(0);
    setTotalPages(0);

    const institute = institutes.find(
      item => item.instituteId === id
    );

    const grade = institute?.grades?.[0] || 6;

    setClassForm(previous => ({ ...previous, grade }));
    setStudentForm(previous => ({ ...previous, grade }));
    setEnrollmentForm({ studentId: '', classId: '' });
  }

  async function createInstitute() {
    const result = await educationApi.post('/institutes', {
      ...instituteForm,
      grades
    });

    const institute = result.data.institute;

    setInstitutes(previous => [institute, ...previous]);
    setInstituteId(institute.instituteId);
    setSearch('');
    setPage(1);
    setEnrollmentForm({ studentId: '', classId: '' });

    setInstituteForm({
      name: '',
      location: '',
      type: 'physical'
    });

    setMessage('Institute created successfully.');
  }

  async function createClass() {
    const { monthlyFee, ...details } = classForm;

    const fee = Number(monthlyFee);

    if (!Number.isFinite(fee) || fee < 0) {
      throw new Error('Enter a valid monthly fee.');
    }

    await educationApi.post('/classes', {
      ...details,
      instituteId,
      monthlyFeeCents: Math.round(fee * 100)
    });

    setClassForm({
      name: '',
      subject: '',
      grade: availableGrades[0] || 6,
      batch: 'Main',
      monthlyFee: '',
      type: 'physical'
    });

    setMessage('Class created successfully.');
  }

  async function registerStudent() {
    const result = await educationApi.post('/students', {
      ...Object.fromEntries(Object.entries(studentForm).filter(([k,v]) => v !== "").map(([k,v]) => [k, ["academicYear","olYear","alYear"].includes(k) ? Number(v) : v])),
      instituteId
    });

    const saved = { ...studentForm, ...result.data.student };
    setStudentForm({
      fullName: '',
      grade: availableGrades[0] || 6,
      guardianName: '',
      guardianPhone: '',
      motherPhone: '',
      fatherPhone: '',
      motherName: '',
      fatherName: '',
      academicYear: '',
      olYear: '',
      alYear: '',
      studentWhatsApp: '',

    });

    setSearch('');
    setPage(1);

    setMessage(
      `Student registered! ID: ${result.data.student.studentId}`
    );
    await openQr(saved);
  }

  async function openQr(student) {
    setScanResult(null); setScanOpen(false); setEdit(null);
    setQrBusy(true);
    setQr(null);
    try {
      const result = await educationApi.get(
        `/students/${encodeURIComponent(student.studentId)}/qr`,
        { params: { instituteId } }
      );
      if (!/^data:image\/png;base64,/.test(result.data.qrImage || '')) {
        throw new Error('QR image unavailable. Please retry from the directory.');
      }
      setRecipient(student.guardianPhone || student.motherPhone || student.fatherPhone || student.studentWhatsApp || "");
      setQr({ student, image: result.data.qrImage });
    } catch (err) {
      showError(err);
    } finally {
      setQrBusy(false);
    }
  }

  function beginEdit(student) {
    setQr(null); setScanResult(null); setScanOpen(false);
    setEdit({studentId: student.studentId, ...Object.fromEntries(studentFields.map(([key]) => [key, student[key] ?? '']))});
  }
  async function saveEdit() {
    const {studentId, ...fields} = edit;
    const updates = Object.fromEntries(Object.entries(fields).map(([key,value]) => [key, yearFields.includes(key) ? (value === '' ? null : Number(value)) : key === 'grade' ? Number(value) : value]));
    await educationApi.patch(`/students/${encodeURIComponent(studentId)}`, {instituteId, ...updates});
    setEdit(null); setMessage('Student details updated. Existing QR remains valid.');
  }
  async function copyQr() {
    try {
      const bytes = Uint8Array.from(atob(qr.image.split(',')[1]), c => c.charCodeAt(0));
      await navigator.clipboard.write([new ClipboardItem({'image/png': new Blob([bytes], {type:'image/png'})})]);
      setMessage('QR copied. Open WhatsApp, press Ctrl+V and send.');
    } catch (err) { downloadQr(); setMessage('Clipboard unavailable. QR downloaded; attach it manually in WhatsApp.'); }
  }
  function downloadQr() {
    const link = document.createElement('a');
    link.href = qr.image;
    link.download = `${qr.student.studentId}-QR.png`;
    link.click();
  }

  function openWhatsApp() {
    let phone = String(recipient || '').replace(/[\s()+-]/g, '');
    if (/^07\d{8}$/.test(phone)) phone = '94' + phone.slice(1);
    if (!/^947\d{8}$/.test(phone)) {
      setError('Enter a valid Sri Lankan guardian WhatsApp number.');
      return;
    }
    const message = `Student ID: ${qr.student.studentId}. Student QR card.`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
  }

  async function shareQr() {
    try {
      const bytes = Uint8Array.from(atob(qr.image.split(',')[1]), c => c.charCodeAt(0));
      const file = new File([bytes], `${qr.student.studentId}-QR.png`, {type:'image/png'});
      if (navigator.canShare?.({files:[file]})) {
        await navigator.share({files:[file], text:`Student ID: ${qr.student.studentId}`});
      } else { downloadQr(); openWhatsApp(); }
    } catch (err) { if (err.name !== 'AbortError') showError(err); }
  }
  async function enrollStudent() {
    await educationApi.post('/enrollments', {
      instituteId,
      ...enrollmentForm
    });

    setEnrollmentForm({
      studentId: '',
      classId: ''
    });

    setMessage('Student enrolled successfully.');
  }

  const selectedStudent = students.find(
    student => student.studentId === enrollmentForm.studentId
  );

  const matchingClasses = classes.filter(
    item =>
      item.status === 'active' &&
      item.grade === selectedStudent?.grade
  );

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
        Loading SSR Nexus Education...
      </div>
    );
  }

  if (!account) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-100 p-6">
        <p>{error || 'Unable to load your account.'}</p>
        <button className={buttonStyle} onClick={logout}>
          Return to Login
        </button>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50 to-slate-100 text-slate-900 lg:flex">

      <aside className="bg-gradient-to-b from-slate-950 via-slate-900 to-indigo-950 p-6 text-white lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 shadow-xl">
        <div className="mb-10">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500 text-xl font-black shadow-lg shadow-indigo-500/30">S</div>
          <h1 className="text-2xl font-black tracking-tight">
            SSR NEXUS
          </h1>
          <p className="text-sm font-semibold tracking-widest text-indigo-400">
            EDUCATION
          </p>
        </div>

        <nav className="flex flex-wrap gap-2 lg:flex-col">
          {[
            'Overview',
            'Institutes',
            'Classes',
            'Students',
            'Enrollments'
          ].map(item => (
            <motion.button
              whileHover={{ x: 3 }}
              whileTap={{ scale: 0.98 }}
              aria-current={tab === item ? "page" : undefined}
              key={item}
              onClick={() => {
                setTab(item); setEdit(null); setScanResult(null); setScanOpen(false); setQr(null);
                setError('');
                setMessage('');
              }}
              className={`flex items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium transition-colors ${
                tab === item
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <span aria-hidden="true" className="text-lg">{symbols[item]}</span>{item}
            </motion.button>
          ))}
        </nav>

        <button
          onClick={logout}
          className="mt-8 rounded-xl border border-slate-700 px-4 py-3 text-sm text-slate-300 hover:bg-slate-800"
        >
          Sign Out
        </button>
      </aside>

      <main className="min-w-0 flex-1 p-4 md:p-8">

        <motion.header initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-indigo-600">
              Education Management System
            </p>
            <h2 className="mt-1 text-3xl font-bold">
              {tab}
            </h2>
            <p className="mt-1 text-slate-500">
              Welcome, {account.name}
            </p>
          </div>

          <div className="rounded-2xl border border-indigo-100 bg-white px-5 py-3 shadow-sm">
            <p className="font-semibold">{account.name}</p>
            <p className="text-xs uppercase text-slate-500">
              {account.role}
            </p>
          </div>
        </motion.header>

        {error && (
          <div role="alert" className="mb-5 rounded-xl bg-red-50 p-4 text-red-700">
            {error}
          </div>
        )}

        {message && (
          <div role="status" className="mb-5 rounded-xl bg-emerald-50 p-4 text-emerald-700">
            {message}
          </div>
        )}

        <section className="mb-6 rounded-2xl bg-white p-5 shadow-sm">
          <label className="mb-2 block text-sm font-semibold">
            Select Institute
          </label>

          <select
            className={inputStyle}
            value={instituteId}
            onChange={event => changeInstitute(event.target.value)}
          >
            <option value="">Select an institute</option>

            {institutes.map(item => (
              <option key={item.instituteId} value={item.instituteId}>
                {item.name}
              </option>
            ))}
          </select>
        </section>

        <motion.div key={tab} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
        {tab === 'Overview' && (
          <>
            <section className="relative overflow-hidden mb-6 rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-900 to-violet-600 p-8 text-white shadow-xl shadow-indigo-200">
              <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-20 h-72 w-72 rounded-full border-[32px] border-white/10" />
              <p className="relative text-sm font-semibold tracking-widest text-indigo-200">
                YOUR EDUCATION WORKSPACE
              </p>
              <h2 className="mt-3 text-3xl font-bold">
                Manage your classes smarter.
              </h2>
              <p className="mt-3 max-w-xl text-indigo-100">
                Manage institutes, register students and organize
                class enrollments from one dashboard.
              </p>

              <button
                onClick={() =>
                  setTab(instituteId ? 'Students' : 'Institutes')
                }
                className="mt-6 rounded-xl bg-white px-5 py-3 font-bold text-indigo-700"
              >
                {instituteId ? '+ Register Student' : '+ Create Institute'}
              </button>
            </section>

            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              {[
                ['My Institutes', institutes.length],
                ['Classes', classes.length],
                ['Students', total],
                ['Loaded Enrollments', enrollments.length]
              ].map(([label, value], index) => (
                <motion.div key={label} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.07 }} whileHover={{ y: -4 }} className="rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm hover:shadow-lg">
                  <div aria-hidden="true" className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-xl text-indigo-600">{["▤", "▥", "♙", "✓"][index]}</div>
                  <p className="text-sm text-slate-500">{label}</p>
                  <p className="mt-3 text-3xl font-bold text-indigo-700">
                    {value}
                  </p>
                </motion.div>
              ))}
            </div>

            <p className="mt-4 text-sm text-slate-500">
              Class and student statistics apply to the selected
              institute. Student totals reflect the current search.
            </p>
          </>
        )}

        {tab === 'Institutes' && (
          <section className="rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm">
            <h3 className="mb-5 text-xl font-bold">Create Institute</h3>

            <form
              className="grid gap-4 md:grid-cols-2"
              onSubmit={event => submit(event, createInstitute)}
            >
              <input
                required
                maxLength={150}
                className={inputStyle}
                placeholder="Institute Name"
                value={instituteForm.name}
                onChange={event =>
                  setInstituteForm({
                    ...instituteForm,
                    name: event.target.value
                  })
                }
              />

              <input
                maxLength={250}
                className={inputStyle}
                placeholder="Location"
                value={instituteForm.location}
                onChange={event =>
                  setInstituteForm({
                    ...instituteForm,
                    location: event.target.value
                  })
                }
              />

              <select
                className={inputStyle}
                value={instituteForm.type}
                onChange={event =>
                  setInstituteForm({
                    ...instituteForm,
                    type: event.target.value
                  })
                }
              >
                <option value="physical">Physical</option>
                <option value="online">Online</option>
                <option value="hybrid">Hybrid</option>
              </select>

              <button disabled={busy} className={buttonStyle}>
                Create Institute
              </button>
            </form>

            <h3 className="mb-4 mt-8 font-bold">My Institutes</h3>

            {institutes.map(item => (
              <div key={item.instituteId} className="mb-3 rounded-xl border border-slate-200 p-4">
                <p className="font-semibold">{item.name}</p>
                <p className="text-sm text-slate-500">
                  {item.location} · {item.type}
                </p>
              </div>
            ))}
          </section>
        )}

        {!instituteId &&
          ['Classes', 'Students', 'Enrollments'].includes(tab) && (
            <div className="rounded-2xl bg-white p-8 text-center">
              Create or select an institute first.
            </div>
          )}

        {tab === 'Classes' && instituteId && (
          <section className="rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm">
            <h3 className="mb-5 text-xl font-bold">Create Class</h3>

            <form
              className="grid gap-4 md:grid-cols-2"
              onSubmit={event => submit(event, createClass)}
            >
              {[
                ['name', 'Class Name', 150],
                ['subject', 'Subject', 100],
                ['batch', 'Batch', 100]
              ].map(([key, placeholder, maxLength]) => (
                <input
                  key={key}
                  required
                  maxLength={maxLength}
                  className={inputStyle}
                  placeholder={placeholder}
                  value={classForm[key]}
                  onChange={event =>
                    setClassForm({
                      ...classForm,
                      [key]: event.target.value
                    })
                  }
                />
              ))}

              <select
                className={inputStyle}
                value={classForm.grade}
                onChange={event =>
                  setClassForm({
                    ...classForm,
                    grade: Number(event.target.value)
                  })
                }
              >
                {availableGrades.map(grade => (
                  <option key={grade} value={grade}>Grade {grade}</option>
                ))}
              </select>

              <input
                required
                type="number"
                min="0"
                step="0.01"
                className={inputStyle}
                placeholder="Monthly Fee (LKR)"
                value={classForm.monthlyFee}
                onChange={event =>
                  setClassForm({
                    ...classForm,
                    monthlyFee: event.target.value
                  })
                }
              />

              <select
                className={inputStyle}
                value={classForm.type}
                onChange={event =>
                  setClassForm({
                    ...classForm,
                    type: event.target.value
                  })
                }
              >
                <option value="physical">Physical</option>
                <option value="online">Online</option>
                <option value="hybrid">Hybrid</option>
              </select>

              <button disabled={busy} className={buttonStyle}>
                Create Class
              </button>
            </form>

            <div className="mt-8 grid gap-4 md:grid-cols-2">
              {classes.map(item => (
                <div key={item.classId} className="rounded-xl border border-slate-200 p-5">
                  <p className="text-lg font-bold">{item.name}</p>
                  <p className="text-sm text-slate-500">
                    Grade {item.grade} · {item.subject}
                  </p>
                  <p className="mt-2 font-semibold text-indigo-600">
                    LKR {(item.monthlyFeeCents / 100).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === 'Students' && instituteId && (
          <>
            <section className="mb-6 rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm">
              <h3 className="mb-5 text-xl font-bold">
                Register New Student
              </h3>

              <form
                className="grid gap-4 md:grid-cols-2"
                onSubmit={event => submit(event, registerStudent)}
              >
                <input
                  required
                  maxLength={150}
                  className={inputStyle}
                  placeholder="Student Full Name"
                  value={studentForm.fullName}
                  onChange={event =>
                    setStudentForm({
                      ...studentForm,
                      fullName: event.target.value
                    })
                  }
                />

                <select
                  className={inputStyle}
                  value={studentForm.grade}
                  onChange={event =>
                    setStudentForm({
                      ...studentForm,
                      grade: Number(event.target.value)
                    })
                  }
                >
                  {availableGrades.map(grade => (
                    <option key={grade} value={grade}>Grade {grade}</option>
                  ))}
                </select>

                <input
                  maxLength={150}
                  className={inputStyle}
                  placeholder="Guardian Name (Optional)"
                  value={studentForm.guardianName}
                  onChange={event =>
                    setStudentForm({
                      ...studentForm,
                      guardianName: event.target.value
                    })
                  }
                />

                <input
                  type="tel"
                  maxLength={20}
                  className={inputStyle}
                  required
                  placeholder="Guardian WhatsApp Number"
                  value={studentForm.guardianPhone}
                  onChange={event =>
                    setStudentForm({
                      ...studentForm,
                      guardianPhone: event.target.value
                    })
                  }
                />

                {[
                  ['motherName','Mother Name','text'], ['motherPhone','Mother Phone','tel'],
                  ['fatherName','Father Name','text'], ['fatherPhone','Father Phone','tel'],
                  ['studentWhatsApp','Student WhatsApp (optional)','tel'],
                  ['academicYear','Academic Year','number'], ['olYear','O/L Exam Year','number'], ['alYear','A/L Exam Year','number']
                ].map(([key,label,type]) => <label key={key} className="text-sm font-medium">{label}<input className={inputStyle} type={type} min={type === 'number' ? 2000 : undefined} max={type === 'number' ? 2100 : undefined} value={studentForm[key]} onChange={e => setStudentForm(prev => ({...prev,[key]:e.target.value}))} /></label>)}
                <button disabled={busy} className={buttonStyle}>
                  {busy ? 'Saving...' : 'Register Student'}
                </button>
              </form>
            </section>

            <section className="mb-6 rounded-2xl bg-white p-6 shadow-sm">
              <h3 className="mb-4 text-xl font-bold">Scan Student QR</h3>
              <button className={buttonStyle} onClick={() => {setQr(null);setEdit(null);setScanResult(null);setError('');setScanOpen(v=>!v);}}>{scanOpen ? 'Stop Camera' : 'Open Camera'}</button>
              <div id="student-camera" className="mt-4 max-w-md" />
              {scanResult && <div className="mt-4 rounded-xl bg-emerald-50 p-4"><h3 className="font-bold">{scanResult.fullName} — {scanResult.studentId}</h3><p>Valid student QR</p><dl className="mt-4 grid gap-3 md:grid-cols-2">{studentFields.map(([key,label]) => <div key={key}><dt className="text-sm text-slate-500">{label}</dt><dd>{scanResult[key] ?? 'Not provided'}</dd></div>)}</dl><button className={buttonStyle} onClick={()=>beginEdit(scanResult)}>Edit Student</button> <button onClick={()=>setScanResult(null)}>Close</button></div>}
            </section>
            {edit && <section className="mb-6 rounded-2xl bg-white p-6 shadow-sm"><h3 className="mb-4 text-xl font-bold">Edit Student — {edit.studentId}</h3><form className="grid gap-4 md:grid-cols-2" onSubmit={event=>submit(event,saveEdit)}>{studentFields.map(([key,label])=><label key={key}>{label}{key==='grade'?<select className={inputStyle} value={edit[key]} onChange={e=>setEdit(prev=>({...prev,[key]:Number(e.target.value)}))}>{availableGrades.map(g=><option key={g} value={g}>{g}</option>)}</select>:<input className={inputStyle} required={key==='fullName'} type={yearFields.includes(key)?'number':'text'} min={yearFields.includes(key)?2000:undefined} max={yearFields.includes(key)?2100:undefined} value={edit[key]} onChange={e=>setEdit(prev=>({...prev,[key]:e.target.value}))}/>}</label>)}<button disabled={busy} className={buttonStyle}>Save Changes</button><button type="button" disabled={busy} onClick={()=>setEdit(null)}>Cancel</button></form></section>}
            {qr && (
              <section className="mb-6 rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm">
                <h3 className="text-xl font-bold">Student QR Card</h3>
                <p>{qr.student.fullName} - {qr.student.studentId}</p>
                <img src={qr.image} alt="Student QR code" className="my-4 h-48 w-48 object-contain" />
                <label className="block mb-3">WhatsApp recipient<select className={inputStyle} value={recipient} onChange={e=>setRecipient(e.target.value)}>{[['Guardian',qr.student.guardianPhone],['Mother',qr.student.motherPhone],['Father',qr.student.fatherPhone],['Student',qr.student.studentWhatsApp]].filter(([,v])=>v).map(([label,v])=><option key={label} value={v}>{label}: {v}</option>)}</select></label>
                <div className="flex flex-wrap gap-3">
                  <button type="button" className={buttonStyle} onClick={shareQr}>Share QR Image</button>
                  <button type="button" className={buttonStyle} onClick={copyQr}>Copy QR Image</button>
                  <button type="button" className={buttonStyle} onClick={downloadQr}>Download QR</button>
                  <button type="button" className="rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white" onClick={openWhatsApp}>Open WhatsApp</button>
                  <button type="button" className="rounded-xl border px-4" onClick={() => setQr(null)}>Close</button>
                </div>
                <p className="mt-3 text-sm text-slate-500">Copy QR Image, then Open WhatsApp and press Ctrl+V to attach. Share QR Image opens the device share menu if supported. Otherwise download and attach the PNG in the selected WhatsApp chat. Verify the recipient before sending.</p>
              </section>
            )}
            <section className="rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm">
              <h3 className="mb-4 text-xl font-bold">
                Student Directory ({total})
              </h3>

              <input
                className={inputStyle}
                placeholder="Search by name or student ID..."
                maxLength={150}
                value={search}
                onChange={event => {
                  setSearch(event.target.value);
                  setPage(1);
                  setEnrollmentForm({ studentId: '', classId: '' });
                }}
              />

              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      {['Student ID', 'Name', 'Grade', 'Status', 'QR Code'].map(label => (
                        <th key={label} className="p-4">{label}</th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {students.map(student => (
                      <tr key={student.studentId} className="border-b border-slate-100 transition-colors hover:bg-indigo-50/50">
                        <td className="p-4 font-semibold text-indigo-600">
                          {student.studentId}
                        </td>
                        <td className="p-4">{student.fullName}</td>
                        <td className="p-4">{student.grade}</td>
                        <td className="p-4">{student.status}</td>
<td className="p-4">
  <button type="button" disabled={qrBusy || student.status !== 'active'}
    className="rounded-lg bg-indigo-600 px-3 py-2 text-white disabled:opacity-40"
    onClick={() => openQr(student)}>View QR</button> <button type="button" className="rounded-lg border px-3 py-2" onClick={()=>beginEdit(student)}>Edit</button>
</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {!students.length && (
                  <p className="p-6 text-center text-slate-500">
                    No students found.
                  </p>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between gap-3">
                <button
                  disabled={page <= 1}
                  className="rounded-lg border px-4 py-2 disabled:opacity-40"
                  onClick={() => setPage(value => value - 1)}
                >
                  Previous
                </button>

                <span className="text-sm text-slate-500">
                  Page {page} of {Math.max(1, totalPages)}
                </span>

                <button
                  disabled={page >= totalPages}
                  className="rounded-lg border px-4 py-2 disabled:opacity-40"
                  onClick={() => setPage(value => value + 1)}
                >
                  Next
                </button>
              </div>
            </section>
          </>
        )}

        {tab === 'Enrollments' && instituteId && (
          <section className="rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm">
            <h3 className="mb-5 text-xl font-bold">
              Enroll Student in Class
            </h3>

            <input
              className={`${inputStyle} mb-4`}
              placeholder="Find student by name or ID"
              value={search}
              onChange={event => {
                setSearch(event.target.value);
                setPage(1);
                setEnrollmentForm({ studentId: '', classId: '' });
              }}
            />

            <form
              className="grid gap-4"
              onSubmit={event => submit(event, enrollStudent)}
            >
              <select
                required
                className={inputStyle}
                value={enrollmentForm.studentId}
                onChange={event =>
                  setEnrollmentForm({
                    studentId: event.target.value,
                    classId: ''
                  })
                }
              >
                <option value="">Select Student</option>
                {students.filter(item => item.status === 'active').map(item => (
                  <option key={item.studentId} value={item.studentId}>
                    {item.fullName} - {item.studentId}
                  </option>
                ))}
              </select>

              <select
                required
                className={inputStyle}
                value={enrollmentForm.classId}
                onChange={event =>
                  setEnrollmentForm({
                    ...enrollmentForm,
                    classId: event.target.value
                  })
                }
              >
                <option value="">Select Class</option>
                {matchingClasses.map(item => (
                  <option key={item.classId} value={item.classId}>
                    {item.name} - Grade {item.grade}
                  </option>
                ))}
              </select>

              <button
                disabled={busy || !enrollmentForm.studentId || !enrollmentForm.classId}
                className={buttonStyle}
              >
                Enroll Student
              </button>
            </form>

            <h3 className="mb-4 mt-8 font-bold">Recent Enrollments</h3>

            {enrollments.map(item => (
              <div key={item.enrollmentId} className="mb-3 rounded-xl border border-slate-200 p-4">
                <p className="font-semibold">
                  {students.find(student => student.studentId === item.studentId)?.fullName || item.studentId}
                </p>
                <p className="text-sm text-slate-500">
                  {classes.find(entry => entry.classId === item.classId)?.name || item.classId}
                </p>
              </div>
            ))}
          </section>
        )}

        </motion.div>
        <footer className="mt-10 text-center text-xs text-slate-400">
          SSR Nexus Education · SSR Tech Solutions
        </footer>
      </main>
    </div>
    </MotionConfig>
  );
}
