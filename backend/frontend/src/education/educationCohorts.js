export const validExamYear = value => Number.isInteger(Number(value)) && Number(value) >= 2000 && Number(value) <= 2100;
export const defaultExam = grade => Number(grade) >= 12 ? 'AL' : 'OL';
export const examText = exam => exam === 'AL' ? 'A/L' : 'O/L';
export const classLabel = item => [item.name, 'Grade ' + item.grade, item.batch].filter(Boolean).join(' — ');
export function studentExamLabel(student) {
  if (!student) return '';
  const ol = student.olYear || (student.examType === 'OL' ? student.examYear : null);
  const al = student.alYear || (student.examType === 'AL' ? student.examYear : null);
  if (student.examType === 'AL' && validExamYear(al)) return 'A/L ' + al;
  if (student.examType === 'OL' && validExamYear(ol)) return 'O/L ' + ol;
  if (Number(student.grade) >= 12 && validExamYear(al)) return 'A/L ' + al;
  if (validExamYear(ol)) return 'O/L ' + ol;
  if (validExamYear(al)) return 'A/L ' + al;
  return '';
}
export function matchesCohort(item, grade, exam, year) {
  if (item.status !== 'active' || Number(item.grade) !== Number(grade)) return false;
  const cohort = /^(O\/L|A\/L) (\d{4})(?: - |$)/.exec(item.batch || '');
  return !cohort || (cohort[1] === examText(exam) && Number(cohort[2]) === Number(year));
}

export function parseClassCohort(item) {
  const match = /^(O\/L|A\/L) (\d{4})(?: - (.*))?$/.exec(item?.batch || '');
  return match && validExamYear(match[2]) ? {
    examType: match[1] === 'A/L' ? 'AL' : 'OL',
    examYear: match[2],
    batch: match[3] || 'Main'
  } : null;
}

export function registrationClasses(classes, form) {
  return classes.filter(c => c.status === 'active' && Number(c.grade) === Number(form.grade) &&
    (!validExamYear(form.examYear) || matchesCohort(c, form.grade, form.examType, form.examYear)));
}

export function selectRegistrationClass(classes, form, classId) {
  if (!classId) return {...form,classId:''};
  const cls=registrationClasses(classes,form).find(c=>c.classId===classId);
  if(!cls) return {...form,classId:''};
  const cohort=parseClassCohort(cls);
  return {...form,classId,...(cohort ? {examType:cohort.examType,examYear:cohort.examYear} : {})};
}
