
import { Html5Qrcode } from 'html5-qrcode';
import React, { useEffect, useState } from 'react';
import { motion, MotionConfig } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { LayoutDashboard, Building2, GraduationCap, Users, UserPlus, QrCode, ClipboardList, LogOut, RefreshCw, ChevronRight, CreditCard, BarChart3, AlertCircle } from 'lucide-react';
import educationApi, { clearEducationToken } from './educationApi';
import AttendancePanel from './AttendancePanel';
import MonthlyFeesPanel from './MonthlyFeesPanel';
import ClassRosterPanel from './ClassRosterPanel';
import UnpaidStudentsPanel from './UnpaidStudentsPanel';
import ClassAnalyticsPanel from './ClassAnalyticsPanel';
import { validExamYear, defaultExam, examText, classLabel, studentExamLabel, matchesCohort, parseClassCohort, registrationClasses, selectRegistrationClass } from './educationCohorts';
import { getAllStudents } from './educationDirectory';
import { pngBytes, cardPath, makeQrZip } from './educationQrZip';
import ClassEditPanel from './ClassEditPanel';

const navigation = [
  { key: 'Overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'Institutes', label: 'Institutes', icon: Building2 },
  { key: 'Classes', label: 'Classes & Fees', icon: GraduationCap },
  { key: 'Students', label: 'Students', icon: Users },
  { key: 'Register', label: 'Register Student', icon: UserPlus },
  { key: 'Scanner', label: 'QR Scanner', icon: QrCode },
  { key: 'Attendance', label: 'Attendance', icon: ClipboardList },
  { key: 'Payments', label: 'Monthly Fees', icon: CreditCard },
  { key: 'Unpaid', label: 'Unpaid Students', icon: AlertCircle },
  { key: 'Analytics', label: 'Analytics', icon: BarChart3 },
  { key: 'Roster', label: 'Class Student Lists', icon: ClipboardList },
  { key: 'Enrollments', label: 'Enrollments', icon: ClipboardList },
  { key: 'Smart Cards', label: 'Smart Cards', icon: CreditCard }
];
const pageNames = Object.fromEntries(navigation.map(({ key, label }) => [key, label]));

const studentFields = [['fullName','Student name'],['grade','Grade'],['academicYear','Academic year'],['olYear','O/L year'],['alYear','A/L year'],['motherName','Mother name'],['motherPhone','Mother phone'],['fatherName','Father name'],['fatherPhone','Father phone'],['guardianName','Guardian name'],['guardianPhone','Guardian phone'],['studentWhatsApp','Student WhatsApp']];
const yearFields = ["academicYear","olYear","alYear"];
const grades = [6, 7, 8, 9, 10, 11, 12, 13];

const inputStyle =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-3 outline-none transition-all duration-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-400';

const buttonStyle =
  'rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50';

export default function EducationDashboard() {
  const navigate = useNavigate();

  const [edit, setEdit] = useState(null);
  const [classEdit, setClassEdit] = useState(null);
  const [gradeFilter, setGradeFilter] = useState('');
  const [bulkQrProgress, setBulkQrProgress] = useState(null);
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
  const [tab, setTab] = useState('Overview');
  const [rosterClassId,setRosterClassId] = useState('');
  const [dataLoading, setDataLoading] = useState(false);
  const [dataFailed, setDataFailed] = useState(false);
  useEffect(() => {
    if (!scanOpen || !instituteId || tab !== 'Scanner') return;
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
    examType: 'OL',
    examYear: '',
    monthlyFee: '',
    type: 'physical'
  });

  const [studentForm, setStudentForm] = useState({
    fullName: '',
    grade: 6,
    examType: 'OL',
    examYear: '',
    classId: '',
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
  const selectableRegistrationClasses = registrationClasses(classes, studentForm);
  const cardTitle = account?.accountType === 'individual_teacher' ? account?.name : selectedInstitute?.name || account?.name;
  const cardSubjects = [...new Set(classes.filter(c => c.status === 'active').map(c => c.subject).filter(Boolean))];
  const cardSubject = cardSubjects.length === 1 ? cardSubjects[0] : '';
  function examLabel(student) {
    const label = studentExamLabel(student);
    return label ? 'G.C.E. ' + label : '';
  }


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
          const grade = first.grades?.[0] || 6;
          setClassForm(v => ({...v, grade, examType:defaultExam(grade), examYear:''}));
          setStudentForm(v => ({...v, grade, examType:defaultExam(grade), examYear:'', classId:''}));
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
      setDataLoading(false);
      setDataFailed(false);
      setClasses([]);
      setStudents([]);
      setEnrollments([]);
      setTotal(0);
      setTotalPages(0);
      return;
    }

    const controller = new AbortController();
    setDataLoading(true);
    setDataFailed(false);
    async function loadData() {
      try {
        const allForEnrollment = tab === 'Enrollments';
        const directory = allForEnrollment
          ? getAllStudents(educationApi, {instituteId, search, grade:gradeFilter, signal:controller.signal})
              .then(students => ({data:{students,total:students.length,totalPages:1}}))
          : educationApi.get('/students', {
              params: { instituteId, search, page, ...(gradeFilter ? {grade:gradeFilter} : {}) },
              signal:controller.signal
            });
        const [classResult, studentResult, enrollmentResult] =
          await Promise.all([
            educationApi.get('/classes', {params:{instituteId},signal:controller.signal}),
            directory,
            educationApi.get('/enrollments', {params:{instituteId},signal:controller.signal})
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
        if (active) { setDataFailed(true); showError(err); }
      } finally {
        if (active) setDataLoading(false);
      }
    }

    const timer = setTimeout(loadData, 250);

    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [instituteId, tab, search, gradeFilter, page, refresh]);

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

  function goTo(item) {
    if (busy || qrBusy || item === tab) return;
    setTab(item);
    setEdit(null); setClassEdit(null); setScanResult(null); setScanOpen(false); setQr(null);
    setError(''); setMessage('');
    setSearch(''); setGradeFilter(''); setPage(1);
    setEnrollmentForm({ studentId: '', classId: '' });
  }

  function changeInstitute(id) {
    setClassEdit(null); setGradeFilter('');
    setQr(null);
    setEdit(null);
    setScanOpen(false);
    setScanResult(null);
    setDataLoading(Boolean(id)); setDataFailed(false);
    setInstituteId(id);
    setRosterClassId('');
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

    setClassForm(previous => ({ ...previous, grade, examType:defaultExam(grade), examYear:'' }));
    setStudentForm(previous => ({ ...previous, grade, examType:defaultExam(grade), examYear:'', classId:'' }));
    setEnrollmentForm({ studentId: '', classId: '' });
  }

  async function createInstitute() {
    const result = await educationApi.post('/institutes', {
      ...instituteForm,
      grades
    });

    const institute = result.data.institute;

    setInstitutes(previous => [institute, ...previous]);
    setGradeFilter(''); setClassEdit(null);
    setQr(null); setEdit(null); setScanOpen(false); setScanResult(null);
    setClasses([]); setStudents([]); setEnrollments([]); setTotal(0); setTotalPages(0);
    setInstituteId(institute.instituteId);
    setRosterClassId('');
    setStudentForm(v=>({...v,classId:''}));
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
    const { monthlyFee, examType, examYear, batch, ...details } = classForm;
    if (!['OL','AL'].includes(examType) || !validExamYear(examYear)) throw new Error('Choose the exam type and year.');
    const cohortBatch = examText(examType)+' '+Number(examYear)+' - '+batch.trim();
    if (!batch.trim() || cohortBatch.length > 100) throw new Error('Enter a shorter batch name.');

    const fee = Number(monthlyFee);

    if (!Number.isFinite(fee) || fee < 0) {
      throw new Error('Enter a valid monthly fee.');
    }

    await educationApi.post('/classes', {
      ...details,
      batch: cohortBatch,
      instituteId,
      monthlyFeeCents: Math.round(fee * 100)
    });

    setClassForm({
      name: '',
      subject: details.subject,
      grade: availableGrades[0] || 6,
      batch: 'Main',
      examType: defaultExam(availableGrades[0] || 6),
      examYear: '',
      monthlyFee: '',
      type: 'physical'
    });

    setMessage('Class created successfully.');
  }

  async function registerStudent() {
    const {classId, examType, examYear, olYear, alYear, ...details} = studentForm;
    if (!['OL','AL'].includes(examType) || !validExamYear(examYear)) throw new Error('Choose O/L or A/L and the exam year.');
    const chosenClass = classId ? classes.find(c=>c.classId===classId) : null;
    if (classId && (dataLoading || dataFailed || !chosenClass || !matchesCohort(chosenClass,details.grade,examType,examYear))) {
      throw new Error('Select a class matching the student grade and exam year.');
    }
    const payload = {
      ...Object.fromEntries(Object.entries(details).filter(([,v])=>v!=='').map(([k,v])=>[k,k==='academicYear'?Number(v):v])),
      examType, examYear:Number(examYear),
      [examType==='OL'?'olYear':'alYear']:Number(examYear),
      instituteId
    };
    const result = await educationApi.post('/students',payload);
    if (!result.data.success || !result.data.student?.studentId) throw new Error('Student registration was not confirmed.');
    const saved = {...payload,...result.data.student};
    setStudentForm({
      fullName:'', grade:availableGrades[0] || 6,
      examType:defaultExam(availableGrades[0] || 6), examYear:'', classId:'',
      guardianName:'', guardianPhone:'', motherPhone:'', fatherPhone:'',
      motherName:'', fatherName:'', academicYear:'',olYear:'',alYear:'',studentWhatsApp:''
    });
    setSearch('');setPage(1);
    let enrollmentMessage='';
    if(classId) {
      try {
        const enrolled=await educationApi.post('/enrollments',{instituteId,studentId:saved.studentId,classId});
        if(!enrolled.data.success)throw new Error('Enrollment not confirmed');
        enrollmentMessage=' and enrolled in '+chosenClass.name;
      } catch(e) {
        if(e.response?.status===401){logout();return;}
        setError('Student '+saved.studentId+' was registered; class enrollment was not confirmed. Check Enrollments before retrying. Do not register again.');
      }
    }
    setMessage('Student registered'+enrollmentMessage+'! ID: '+saved.studentId);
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
      const current = { student, image: result.data.qrImage };
      try { current.cardImage = await createNamedCard(current); }
      catch { setMessage('Original QR is available; named card preview could not be generated.'); }
      setQr(current);
    } catch (err) {
      showError(err);
    } finally {
      setQrBusy(false);
    }
  }

  function beginEdit(student) {
    setTab('Students');
    setQr(null); setScanResult(null); setScanOpen(false);
    setEdit({studentId: student.studentId, ...Object.fromEntries(studentFields.map(([key]) => [key, student[key] ?? ''])),
      olYear:student.olYear ?? (student.examType==='OL'?student.examYear ?? '':''),
      alYear:student.alYear ?? (student.examType==='AL'?student.examYear ?? '':''),
      originalExamType:student.examType || ''
    });
  }
  async function saveEdit() {
    const {studentId, originalExamType, ...fields} = edit;
    const updates = Object.fromEntries(Object.entries(fields).map(([key,value]) => [key, yearFields.includes(key) ? (value === '' ? null : Number(value)) : key === 'grade' ? Number(value) : value]));
    const preferred = originalExamType==='AL' && validExamYear(fields.alYear) ? 'AL' :
      originalExamType==='OL' && validExamYear(fields.olYear) ? 'OL' :
      Number(fields.grade)>=12 && validExamYear(fields.alYear) ? 'AL' :
      validExamYear(fields.olYear) ? 'OL' : validExamYear(fields.alYear) ? 'AL' : null;
    updates.examType=preferred;
    updates.examYear=preferred ? Number(preferred==='AL'?fields.alYear:fields.olYear) : null;
    await educationApi.patch(`/students/${encodeURIComponent(studentId)}`, {instituteId, ...updates});
    setEdit(null); setMessage('Student details updated. Existing QR remains valid.');
  }
  async function copyQr() {
    try {
      const bytes = Uint8Array.from(atob((qr.cardImage || qr.image).split(',')[1]), c => c.charCodeAt(0));
      await navigator.clipboard.write([new ClipboardItem({'image/png': new Blob([bytes], {type:'image/png'})})]);
      setMessage('QR copied. Open WhatsApp, press Ctrl+V and send.');
    } catch (err) { if (qr.cardImage) await downloadNamedCard(); else downloadQr(); setMessage('Clipboard unavailable. Download the card and attach it manually in WhatsApp.'); }
  }
  function downloadQr() {
    const link = document.createElement('a');
    link.href = qr.image;
    link.download = `${qr.student.studentId}-QR.png`;
    link.click();
  }

  async function downloadAllQrCards() {
    if (!instituteId || busy || qrBusy || dataLoading || dataFailed) return;
    const scope = gradeFilter ? 'Grade '+gradeFilter : 'all grades';
    if(!window.confirm('Download existing active student QR cards for '+scope+' in this institute? The ZIP contains private student names and attendance credentials. Store it securely.'))return;
    setQrBusy(true);setError('');setMessage('');
    setBulkQrProgress({done:0,total:0});
    try {
      const list = (await getAllStudents(educationApi,{instituteId,grade:gradeFilter}))
        .filter(s=>s.status==='active');
      if (!list.length) throw new Error('No active students in the selected grade scope.');
      if (list.length > 1000) throw new Error('More than 1000 active students. Download one grade at a time.');
      setBulkQrProgress({done:0,total:list.length});
      const entries=[];
      for (const student of list) {
        const result = await educationApi.get('/students/'+encodeURIComponent(student.studentId)+'/qr',{params:{instituteId}});
        if(!result.data?.success || result.data.studentId!==student.studentId)throw new Error('QR unavailable for '+student.studentId+'. No incomplete archive was downloaded.');
        pngBytes(result.data.qrImage); // validate original QR response
        const card = await createNamedCard({student,image:result.data.qrImage});
        entries.push({name:cardPath(student),bytes:pngBytes(card)});
        setBulkQrProgress({done:entries.length,total:list.length});
      }
      const url=URL.createObjectURL(makeQrZip(entries));
      const a=document.createElement('a');a.href=url;
      a.download='SSR-'+(gradeFilter?'Grade-'+gradeFilter:'All-Grades')+'-QR-Cards.zip';
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      setMessage('Generated '+entries.length+' QR cards in one ZIP, sorted into grade folders.');
    } catch(e) { showError(e); }
    finally {setBulkQrProgress(null);setQrBusy(false);}
  }

  async function createNamedCard(current) {
    try {
      const source = new Image();
      source.src = current.image;
      await source.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 880;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Card image unavailable.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 720, 880);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 720, 130);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 31px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(cardTitle || 'Student attendance'), 360, 57, 650);
      ctx.font = '22px Arial, sans-serif';
      ctx.fillText(cardSubject || 'Student QR Card', 360, 98, 650);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 30px Arial, sans-serif';
      const name = String(current.student.fullName || 'Student');
      // Wrap long names, including names with no spaces, without truncating.
      const lines = [];
      let line = '';
      for (const char of name) {
        if (line && ctx.measureText(line + char).width > 620) {
          lines.push(line.trim()); line = '';
        }
        line += char;
      }
      if (line) lines.push(line.trim());
      const nameSize = Math.min(30, Math.floor(140 / Math.max(1, lines.length)));
      ctx.font = 'bold ' + nameSize + 'px Arial, sans-serif';
      lines.forEach((part, index) => ctx.fillText(part, 360, 170 + index * (nameSize + 5), 620));
      ctx.font = '24px Arial, sans-serif';
      ctx.fillText(String(current.student.studentId), 360, 340, 620);
      // Preserve the original QR pixel content and its white quiet zone.
      ctx.imageSmoothingEnabled = false;
      const qrSize = Math.min(400, source.naturalWidth || 400);
      ctx.drawImage(source, (720 - qrSize) / 2, 370 + (400 - qrSize) / 2, qrSize, qrSize);
      ctx.fillStyle = '#475569';
      ctx.font = '24px Arial, sans-serif';
      ctx.fillText('Grade ' + current.student.grade, 360, 783);
      ctx.font = 'bold 24px Arial, sans-serif';
      ctx.fillText(examLabel(current.student), 360, 817, 650);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 840, 720, 40);
      ctx.fillStyle = '#ffffff';
      ctx.font = '18px Arial, sans-serif';
      ctx.fillText('Powered by SSR Tech Solutions', 360, 866, 650);
      return canvas.toDataURL('image/png');
    } catch (err) {
      throw new Error('Unable to render named QR card: ' + err.message);
    }
  }
  async function downloadNamedCard() {
    if (!qr) return;
    const current = qr;
    try {
      const image = current.cardImage || await createNamedCard(current);
      const link = document.createElement('a');
      link.href = image;
      link.download = current.student.studentId + '-Student-Card.png';
      link.click();
    } catch (err) {
      showError(err);
    }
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
      const bytes = Uint8Array.from(atob((qr.cardImage || qr.image).split(',')[1]), c => c.charCodeAt(0));
      const file = new File([bytes], `${qr.student.studentId}-${qr.cardImage ? 'Student-Card' : 'QR'}.png`, {type:'image/png'});
      if (navigator.canShare?.({files:[file]})) {
        await navigator.share({files:[file], text:`Student ID: ${qr.student.studentId}`});
      } else { if (qr.cardImage) await downloadNamedCard(); else downloadQr(); setMessage('Card downloaded. Open WhatsApp and attach it manually.'); }
    } catch (err) { if (err.name !== 'AbortError') showError(err); }
  }
  async function enrollStudent() {
    if(dataLoading || dataFailed || !selectedStudent || selectedStudent.status!=='active' ||
       !matchingClasses.some(c=>c.classId===enrollmentForm.classId))throw new Error('Choose a valid student and matching class.');
    const result = await educationApi.post('/enrollments', {
      instituteId,
      ...enrollmentForm
    });
    if(!result.data?.success)throw new Error('Enrollment not confirmed.');

    setEnrollmentForm({
      studentId: '',
      classId: ''
    });

    setMessage('Student enrolled successfully.');
  }

  const selectedStudent = students.find(
    student => student.studentId === enrollmentForm.studentId
  );

  const matchingClasses = classes.filter(item => {
    if(item.status !== 'active' || !selectedStudent || Number(item.grade)!==Number(selectedStudent.grade))return false;
    const studentCohort = studentExamLabel(selectedStudent);
    const classCohort = parseClassCohort(item);
    return !classCohort || !studentCohort || studentCohort===examText(classCohort.examType)+' '+classCohort.examYear;
  });

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
        Loading SSR Tech Solutions...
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
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      <aside className="bg-slate-900 text-white p-4 lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:flex lg:flex-col lg:p-5 lg:overflow-y-auto">
        <div className="mb-4 flex items-center gap-3 lg:mb-9">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-base font-bold tracking-tight">SSR</div>
          <div className="min-w-0">
            <h1 className="text-base font-bold leading-tight">SSR Tech Solutions</h1>
            <p className="mt-1 text-xs text-slate-400">Education management</p>
          </div>
          <button onClick={logout} disabled={busy || qrBusy} aria-label="Sign out" title="Sign out" className="ml-auto rounded-lg p-2 text-slate-300 hover:bg-slate-800 lg:hidden"><LogOut size={20}/></button>
        </div>

        <nav aria-label="Education navigation" className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible">
          {navigation.map(({key, label, icon: Icon}) => (
            <button
              key={key}
              disabled={busy || qrBusy}
              aria-current={tab === key ? 'page' : undefined}
              onClick={() => goTo(key)}
              className={`flex shrink-0 items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-medium transition-colors disabled:opacity-50 ${tab === key ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'}`}
            >
              <Icon size={18} aria-hidden="true" />{label}
            </button>
          ))}
        </nav>
        <div className="mt-auto hidden border-t border-slate-700 pt-5 lg:block">
          <p className="truncate text-sm font-semibold">{account.name}</p>
          <p className="mt-1 text-xs capitalize text-slate-400">{account.role}</p>
          <button onClick={logout} disabled={busy || qrBusy} className="mt-4 flex w-full items-center gap-3 rounded-lg px-2 py-2 text-sm text-slate-300 hover:bg-slate-800"><LogOut size={17}/> Sign out</button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-3 py-5 sm:p-6 lg:p-8">
        <motion.header initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{pageNames[tab]}</h2>
            <p className="mt-1 text-sm text-slate-500">Welcome, {account.name}</p>
          </div>
          <button type="button" disabled={busy || qrBusy || dataLoading} onClick={() => {setError('');setRefresh(v=>v+1);}} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"><RefreshCw size={16}/> Refresh</button>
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

        <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <label className="mb-2 block text-sm font-semibold">
            Select Institute
          </label>

          <select
            className={inputStyle}
            value={instituteId}
            disabled={busy || qrBusy}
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
            <section className="mb-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Selected workspace</p>
                  <h3 className="mt-2 break-words text-xl font-semibold">{selectedInstitute?.name || 'Your education workspace'}</h3>
                  <p className="mt-1 text-sm text-slate-500">{selectedInstitute ? 'Manage your students, classes and enrollments.' : 'Create or select an institute to begin.'}</p>
                </div>
                <button disabled={busy || qrBusy} onClick={() => goTo(instituteId ? 'Register' : 'Institutes')} className={buttonStyle}>{instituteId ? '+ Register Student' : '+ Create Institute'}</button>
              </div>
            </section>
            <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
              {[
                ['My institutes', institutes.length, Building2, 'Institutes'],
                ['Classes', classes.length, GraduationCap, 'Classes'],
                ['Students', total, Users, 'Students'],
                ['Loaded enrollments', enrollments.length, ClipboardList, 'Enrollments']
              ].map(([label, value, Icon, target]) => (
                <button key={label} type="button" disabled={busy || qrBusy} onClick={() => goTo(target)} className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm hover:border-blue-300 sm:p-5">
                  <div className="mb-4 flex items-center justify-between gap-2"><Icon size={20} className="text-blue-700" aria-hidden="true"/><ChevronRight size={15} className="text-slate-400"/></div>
                  <p className="text-sm text-slate-500">{label}</p>
                  <p className="mt-2 text-3xl font-semibold tabular-nums">{target === 'Institutes' ? value : !instituteId || dataLoading || dataFailed ? '—' : value}</p>
                </button>
              ))}
            </div>

            <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h3 className="font-semibold">Classes by grade</h3>
                  <button onClick={() => goTo('Classes')} className="text-sm font-medium text-blue-700">View classes</button>
                </div>
                {!instituteId ? <p className="text-sm text-slate-500">Select an institute first.</p> : dataLoading ? <p className="text-sm text-slate-500">Loading classes…</p> : dataFailed ? <p className="text-sm text-slate-500">Class data unavailable. Refresh to retry.</p> : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {availableGrades.map(grade => {
                      const group = classes.filter(c => c.grade === grade && c.status === 'active');
                      return <button key={grade} onClick={() => {setClassForm(v => ({...v,grade,examType:defaultExam(grade),examYear:''}));goTo('Classes');}} className="rounded-lg border border-slate-200 p-3 text-left hover:border-blue-400">
                        <p className="font-medium">Grade {grade}</p>
                        <p className="mt-1 text-xs text-slate-500">{group.length} active {group.length === 1 ? 'class' : 'classes'}</p>
                      </button>;
                    })}
                  </div>
                )}
              </section>
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
                <h3 className="mb-4 font-semibold">Quick actions</h3>
                {[
                  ['Attendance', 'Mark attendance', QrCode],
                  ['Payments', 'Monthly fees', CreditCard],
                  ['Register', 'Register student', UserPlus],
                  ['Students', 'Find a student', Users],
                  ['Enrollments', 'Enroll in a class', ClipboardList],
                  ['Roster', 'Class student lists / PDF', ClipboardList],
                  ['Unpaid', 'Unpaid students and arrears', AlertCircle],
                  ['Analytics', 'Class analytics', BarChart3]
                ].map(([target,label,Icon]) => <button key={target} onClick={() => goTo(target)} disabled={!instituteId || busy || qrBusy} className="flex w-full items-center gap-3 rounded-lg border-b border-slate-100 py-3 text-left text-sm hover:text-blue-700 disabled:opacity-40"><Icon size={18} className="text-blue-700"/><span className="flex-1">{label}</span><ChevronRight size={16} className="text-slate-400"/></button>)}
              </section>
            </div>
            <p className="mt-4 text-xs text-slate-500">Classes and student totals are for the selected institute. Enrollments show records returned by the API.</p>
          </>
        )}

        {tab === 'Smart Cards' && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="max-w-sm rounded-xl bg-slate-900 p-6 text-white">
              <div className="flex items-center justify-between"><span className="text-sm font-semibold">SSR Tech Solutions</span><CreditCard size={22}/></div>
              <p className="mt-10 text-lg font-semibold">Student Smart Card</p>
              <p className="mt-2 text-xs text-slate-300">Education</p>
            </div>
            <h3 className="mt-5 text-xl font-semibold">Student Smart Card</h3>
            <p className="mt-2 text-2xl font-semibold">LKR 350 <span className="text-sm font-normal text-slate-500">per card</span></p>
            <p className="mt-3 text-sm text-slate-500">Card ordering is not connected yet.</p>
          </section>
        )}

        {tab === 'Institutes' && (
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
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
          ['Classes', 'Students', 'Register', 'Scanner', 'Attendance', 'Payments', 'Unpaid', 'Analytics', 'Roster', 'Enrollments'].includes(tab) && (
            <div className="rounded-2xl bg-white p-8 text-center">
              Create or select an institute first.
            </div>
          )}

        {tab === 'Attendance' && instituteId && <AttendancePanel key={instituteId} instituteId={instituteId} classes={classes} logout={logout}/>}
        {tab === 'Payments' && instituteId && <MonthlyFeesPanel key={instituteId} instituteId={instituteId} classes={classes} logout={logout}/>}
        {tab === 'Unpaid' && instituteId && <UnpaidStudentsPanel key={instituteId} instituteId={instituteId} instituteName={selectedInstitute?.name} classes={classes} logout={logout}/>}
        {tab === 'Analytics' && instituteId && <ClassAnalyticsPanel key={instituteId} instituteId={instituteId} classes={classes} logout={logout}/>}
        {tab === 'Roster' && instituteId && <ClassRosterPanel key={instituteId} instituteId={instituteId} instituteName={selectedInstitute?.name} teacherName={account?.name} classes={classes} initialClassId={rosterClassId} logout={logout}/>}
        {tab === 'Classes' && instituteId && (
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h3 className="mb-2 text-xl font-semibold">Create Class</h3>
            <p className="mb-5 text-sm text-slate-500">Choose the grade, exam type and exam year for each batch, then set the monthly fee.</p>

            <form
              className="grid gap-4 md:grid-cols-2"
              onSubmit={event => submit(event, createClass)}
            >
              {[
                ['name', 'Class Name', 150],
                ['subject', 'Subject', 100],
                ['batch', 'Batch Name (e.g. Main)', 86]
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
                    grade: Number(event.target.value),
                    examType: defaultExam(event.target.value),
                    examYear: ''
                  })
                }
              >
                {availableGrades.map(grade => (
                  <option key={grade} value={grade}>Grade {grade}</option>
                ))}
              </select>

              <label className="text-sm font-medium">Exam type
                <select className={inputStyle} value={classForm.examType} onChange={e=>setClassForm(v=>({...v,examType:e.target.value,examYear:''}))}>
                  <option value="OL">G.C.E. O/L</option><option value="AL">G.C.E. A/L</option>
                </select>
              </label>
              <label className="text-sm font-medium">Exam year
                <input required className={inputStyle} type="number" min="2000" max="2100" step="1" placeholder="e.g. 2027" value={classForm.examYear} onChange={e=>setClassForm(v=>({...v,examYear:e.target.value}))}/>
              </label>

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

            {classEdit && <ClassEditPanel key={classEdit.classId} item={classEdit} instituteId={instituteId} grades={availableGrades}
              onCancel={()=>setClassEdit(null)} busy={busy}
              onUpdate={async (event,updates)=>{
                await submit(event,async()=>{
                  const result=await educationApi.patch('/class-edits/'+encodeURIComponent(classEdit.classId),{instituteId,...updates});
                  if(!result.data?.success)throw new Error('Class update not confirmed.');
                  setClassEdit(null);setMessage('Class updated successfully.');
                });
              }}/>}
            <div className="mt-8 grid gap-4 md:grid-cols-2">
              {(!dataLoading && !dataFailed ? classes : []).map(item => (
                <div key={item.classId} className="rounded-xl border border-slate-200 p-5">
                  <p className="text-lg font-bold">{item.name}</p>
                  <p className="text-sm text-slate-500">
                    Grade {item.grade} · {item.subject} · {item.batch || 'Batch not recorded'}
                  </p>
                  <p className="mt-2 font-semibold text-blue-600">
                    LKR {Number.isFinite(item.monthlyFeeCents) ? (item.monthlyFeeCents / 100).toLocaleString('en-LK', {maximumFractionDigits:2}) : '—'} / month
                  </p>
                  {item.status==='active' && <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" disabled={busy} className="rounded-lg border px-3 py-2 text-sm font-semibold text-blue-700" onClick={()=>{setRosterClassId(item.classId);goTo('Roster');}}>Student list / PDF</button>
                    <button type="button" disabled={busy} className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700" onClick={()=>setClassEdit(item)}>Edit class</button>
                  </div>}
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === 'Register' && instituteId && (
          <>
            <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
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
                      grade: Number(event.target.value),
                      examType: defaultExam(event.target.value),
                      examYear: '', classId: ''
                    })
                  }
                >
                  {availableGrades.map(grade => (
                    <option key={grade} value={grade}>Grade {grade}</option>
                  ))}
                </select>

                <label className="text-sm font-medium">Exam type
                  <select className={inputStyle} value={studentForm.examType} onChange={e=>setStudentForm(v=>({...v,examType:e.target.value,examYear:'',classId:''}))}>
                    <option value="OL">G.C.E. O/L</option><option value="AL">G.C.E. A/L</option>
                  </select>
                </label>
                <label className="text-sm font-medium">Exam year
                  <input required className={inputStyle} type="number" min="2000" max="2100" step="1" placeholder="e.g. 2027" value={studentForm.examYear} onChange={e=>setStudentForm(v=>({...v,examYear:e.target.value,classId:''}))}/>
                </label>
                <label className="text-sm font-medium md:col-span-2">Enroll in a class (optional)
                  <select className={inputStyle} value={studentForm.classId} disabled={busy||dataLoading||dataFailed} onChange={e=>setStudentForm(v=>selectRegistrationClass(classes,v,e.target.value))}>
                    <option value="">Register only — enroll later</option>
                    {selectableRegistrationClasses.map(c=><option key={c.classId} value={c.classId}>{classLabel(c)}</option>)}
                  </select>
                  <span className="mt-1 block text-xs text-slate-500">Choose a class from the selected grade. A recorded exam batch fills the exam type and year automatically.</span>
                  {!dataLoading&&!dataFailed&&!selectableRegistrationClasses.length&&<span className="mt-1 block text-sm text-amber-700">No matching active class. Create a class for this grade/batch in Classes &amp; Fees first, or register only.</span>}
                </label>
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
                  ['academicYear','Academic Year','number']
                ].map(([key,label,type]) => <label key={key} className="text-sm font-medium">{label}<input className={inputStyle} type={type} min={type === 'number' ? 2000 : undefined} max={type === 'number' ? 2100 : undefined} value={studentForm[key]} onChange={e => setStudentForm(prev => ({...prev,[key]:e.target.value}))} /></label>)}
                <button disabled={busy} className={buttonStyle}>
                  {busy ? 'Saving...' : studentForm.classId ? 'Register & Enroll Student' : 'Register Student'}
                </button>
              </form>
            </section>

          </>
        )}
        {tab === 'Scanner' && instituteId && (
          <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
              <h3 className="mb-2 text-xl font-semibold">Scan Student QR</h3>
              <p className="mb-4 text-sm text-slate-500">Use your camera to verify a student. This does not mark attendance or payments.</p>
              <button className={buttonStyle} onClick={() => {setQr(null);setEdit(null);setScanResult(null);setError('');setScanOpen(v=>!v);}}>{scanOpen ? 'Stop Camera' : 'Open Camera'}</button>
              <div id="student-camera" className="mt-4 max-w-md" />
              {scanResult && <div className="mt-4 rounded-xl bg-emerald-50 p-4"><h3 className="font-bold">{scanResult.fullName} — {scanResult.studentId}</h3><p>Valid student QR</p><dl className="mt-4 grid gap-3 md:grid-cols-2">{studentFields.map(([key,label]) => <div key={key}><dt className="text-sm text-slate-500">{label}</dt><dd>{scanResult[key] ?? 'Not provided'}</dd></div>)}</dl><button className={buttonStyle} onClick={()=>beginEdit(scanResult)}>Edit Student</button> <button onClick={()=>setScanResult(null)}>Close</button></div>}
            </section>
        )}
        {['Students', 'Register'].includes(tab) && instituteId && (
          <>
            {edit && <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"><h3 className="mb-4 text-xl font-bold">Edit Student — {edit.studentId}</h3><form className="grid gap-4 md:grid-cols-2" onSubmit={event=>submit(event,saveEdit)}>{studentFields.map(([key,label])=><label key={key}>{label}{key==='grade'?<select className={inputStyle} value={edit[key]} onChange={e=>setEdit(prev=>({...prev,[key]:Number(e.target.value)}))}>{availableGrades.map(g=><option key={g} value={g}>{g}</option>)}</select>:<input className={inputStyle} required={key==='fullName'} type={yearFields.includes(key)?'number':'text'} min={yearFields.includes(key)?2000:undefined} max={yearFields.includes(key)?2100:undefined} value={edit[key]} onChange={e=>setEdit(prev=>({...prev,[key]:e.target.value}))}/>}</label>)}<button disabled={busy} className={buttonStyle}>Save Changes</button><button type="button" disabled={busy} onClick={()=>setEdit(null)}>Cancel</button></form></section>}
            {qr && (
              <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                <h3 className="text-xl font-bold">Student QR Card</h3>
                {qr.cardImage ? <img src={qr.cardImage} alt="Named student QR card" className="my-4 w-full max-w-xs rounded-xl border border-slate-200"/> : <div className="my-4 max-w-xs overflow-hidden rounded-xl border border-slate-200 text-center">
                  <div className="bg-slate-900 p-4 text-white"><p className="break-words text-lg font-bold">{cardTitle || 'Student attendance'}</p><p className="text-sm text-slate-300">{cardSubject || 'Student QR Card'}</p></div>
                  <div className="p-4"><p className="break-words text-lg font-semibold">{qr.student.fullName}</p><p className="text-sm text-slate-500">{qr.student.studentId}</p><img src={qr.image} alt="Student QR code" className="mx-auto my-3 h-48 w-48 object-contain"/><p className="font-semibold">{examLabel(qr.student) || 'Exam year not recorded'}</p><p className="text-sm text-slate-500">Grade {qr.student.grade}</p></div>
                  <div className="bg-slate-900 p-3 text-xs text-white">Powered by SSR Tech Solutions</div>
                </div>}
                <label className="block mb-3">WhatsApp recipient<select className={inputStyle} value={recipient} onChange={e=>setRecipient(e.target.value)}>{[['Guardian',qr.student.guardianPhone],['Mother',qr.student.motherPhone],['Father',qr.student.fatherPhone],['Student',qr.student.studentWhatsApp]].filter(([,v])=>v).map(([label,v])=><option key={label} value={v}>{label}: {v}</option>)}</select></label>
                <div className="flex flex-wrap gap-3">
                  <button type="button" className={buttonStyle} onClick={shareQr}>Share Card Image</button>
                  <button type="button" className={buttonStyle} onClick={copyQr}>Copy Card Image</button>
                  <button type="button" className={buttonStyle} onClick={downloadQr}>Download Original QR</button>
                  <button type="button" className={buttonStyle} onClick={downloadNamedCard}>Download Named Card</button>
                  <button type="button" className="rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white" onClick={openWhatsApp}>Open WhatsApp</button>
                  <button type="button" className="rounded-xl border px-4" onClick={() => setQr(null)}>Close</button>
                </div>
                <p className="mt-3 text-sm text-slate-500">Copy Card Image, then Open WhatsApp and press Ctrl+V to attach. Share Card Image opens the device share menu if supported. Otherwise download and attach the PNG in the selected WhatsApp chat. Verify the recipient before sending.</p>
              </section>
            )}
          </>
        )}
        {tab === 'Students' && instituteId && (
          <>
            <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-xl font-semibold">Student Directory ({dataLoading || dataFailed ? '—' : total})</h3>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={()=>{setRosterClassId('all');goTo('Roster');}} disabled={busy||qrBusy} className="rounded-lg border px-4 py-3 text-sm font-semibold text-blue-700">Student Details PDF</button>
                  <button type="button" disabled={busy||qrBusy||dataLoading||dataFailed} className="rounded-lg border px-4 py-3 text-sm font-semibold text-blue-700" onClick={downloadAllQrCards}>{gradeFilter?'Download Grade '+gradeFilter+' QR ZIP':'Download All QR ZIP'}</button>
                  <button onClick={() => goTo('Register')} disabled={busy || qrBusy} className={buttonStyle}>+ Register Student</button>
                </div>
              </div>
              {dataLoading && <p className="mb-3 text-sm text-slate-500">Loading student records…</p>}
              {bulkQrProgress && <div role="status" className="mb-4 rounded-lg bg-blue-50 p-4 text-sm font-medium text-blue-800">
                {bulkQrProgress.total ? 'Generating QR cards: '+bulkQrProgress.done+' / '+bulkQrProgress.total : 'Loading all active student records…'}
                {bulkQrProgress.total>0&&<progress className="mt-2 block w-full" value={bulkQrProgress.done} max={bulkQrProgress.total}/>}
              </div>}
              <div className="mb-4 flex flex-wrap gap-2" aria-label="Filter students by grade">
                {['',...grades].map(g=><button key={g||'all'} type="button" disabled={busy||qrBusy} aria-pressed={String(g)===gradeFilter}
                  onClick={()=>{setGradeFilter(String(g));setPage(1);setEnrollmentForm({studentId:'',classId:''});setEdit(null);}}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium ${String(g)===gradeFilter?'border-blue-700 bg-blue-700 text-white':'border-slate-200 bg-white text-slate-700'}`}>{g?'Grade '+g:'All grades'}</button>)}
              </div>
              <p className="mb-3 text-xs text-slate-500">QR ZIP includes all active students in the selected grade scope, not just the current search or page.</p>
              <input
                disabled={busy||qrBusy}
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
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      {['Student ID', 'Name', 'Grade', 'Exam year', 'Status', 'QR Code'].map(label => (
                        <th key={label} className="p-4">{label}</th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {(!dataLoading && !dataFailed ? students : []).map(student => (
                      <tr key={student.studentId} className="border-b border-slate-100 transition-colors hover:bg-blue-50/50">
                        <td className="p-4 font-semibold text-blue-600">
                          {student.studentId}
                        </td>
                        <td className="p-4">{student.fullName}</td>
                        <td className="p-4"><span className="rounded-md bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-800">Grade {student.grade}</span></td>
                        <td className="p-4">{studentExamLabel(student) || 'Not recorded'}</td>
                        <td className="p-4"><span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium capitalize">{student.status}</span></td>
<td className="p-4">
  <button type="button" disabled={busy || qrBusy || student.status !== 'active'}
    className="rounded-lg bg-blue-600 px-3 py-2 text-white disabled:opacity-40"
    onClick={() => openQr(student)}>View QR</button> <button type="button" disabled={busy || qrBusy} className="rounded-lg border px-3 py-2 disabled:opacity-50" onClick={()=>beginEdit(student)}>Edit</button>
</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {!dataLoading && !dataFailed && !students.length && (
                  <p className="p-6 text-center text-slate-500">
                    No students found.
                  </p>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between gap-3">
                <button
                  disabled={busy || qrBusy || dataLoading || dataFailed || page <= 1}
                  className="rounded-lg border px-4 py-2 disabled:opacity-40"
                  onClick={() => setPage(value => value - 1)}
                >
                  Previous
                </button>

                <span className="text-sm text-slate-500">
                  Page {page} of {Math.max(1, totalPages)}
                </span>

                <button
                  disabled={busy || qrBusy || dataLoading || dataFailed || page >= totalPages}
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
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h3 className="mb-5 text-xl font-bold">
              Enroll Student in Class
            </h3>

            <div className="mb-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium">Grade
                <select className={inputStyle} value={gradeFilter} disabled={busy||qrBusy} onChange={e=>{setGradeFilter(e.target.value);setPage(1);setEnrollmentForm({studentId:'',classId:''});}}>
                  <option value="">All grades (6–13)</option>{grades.map(g=><option key={g} value={g}>Grade {g}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium">Find student
              <input
              className={inputStyle}
              disabled={busy||qrBusy}
              maxLength={150}
              placeholder="Find student by name or ID"
              value={search}
              onChange={event => {
                setSearch(event.target.value);
                setPage(1);
                setEnrollmentForm({ studentId: '', classId: '' });
              }}
            />
            </label></div>
            <p className="mb-4 text-sm text-slate-600">{dataLoading?'Loading all matching students…':dataFailed?'Student list unavailable. Refresh to retry.':students.filter(s=>s.status==='active').length+' active students available'}</p>

            <form
              className="grid gap-4"
              onSubmit={event => submit(event, enrollStudent)}
            >
              <select
                required
                className={inputStyle}
                value={enrollmentForm.studentId}
                disabled={busy||dataLoading||dataFailed}
                onChange={event =>
                  setEnrollmentForm({
                    studentId: event.target.value,
                    classId: ''
                  })
                }
              >
                <option value="">Select Student</option>
                {!dataLoading&&!dataFailed&&grades.map(g=>{
                  const group=students.filter(item=>item.status==='active'&&Number(item.grade)===g);
                  return group.length>0?<optgroup key={g} label={'Grade '+g+' ('+group.length+')'}>
                    {group.map(item=><option key={item.studentId} value={item.studentId}>{item.fullName} — {item.studentId}</option>)}
                  </optgroup>:null;
                })}
              </select>

              <select
                required
                className={inputStyle}
                value={enrollmentForm.classId}
                disabled={busy||dataLoading||dataFailed||!selectedStudent}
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
                    {classLabel(item)}
                  </option>
                ))}
              </select>

              <button
                disabled={busy || dataLoading || dataFailed || !enrollmentForm.studentId || !enrollmentForm.classId}
                className={buttonStyle}
              >
                Enroll Student
              </button>
            </form>

            <h3 className="mb-4 mt-8 font-bold">Recent Enrollments</h3>

            {(!dataLoading && !dataFailed ? enrollments : []).map(item => (
              <div key={item.enrollmentId} className="mb-3 rounded-xl border border-slate-200 p-4">
                <p className="font-semibold">
                  {students.find(student => student.studentId === item.studentId)?.fullName || item.studentId}
                </p>
                <p className="text-sm text-slate-500">
                  {classes.find(entry => entry.classId === item.classId) ? classLabel(classes.find(entry => entry.classId === item.classId)) : item.classId}
                </p>
              </div>
            ))}
          </section>
        )}

        </motion.div>
        <footer className="mt-10 text-center text-xs text-slate-400">
          SSR Tech Solutions
        </footer>
      </main>
    </div>
    </MotionConfig>
  );
}
