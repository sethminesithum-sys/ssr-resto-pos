// Read every page of the existing institute-scoped directory. The backend's
// 50-record page limit and authorization remain unchanged.
export async function getAllStudents(api, {instituteId, search = '', grade = '', signal, maxRecords = 5000}) {
  if (!instituteId) throw new Error('Choose an institute first.');
  const byId = new Map();
  let expectedTotal;
  let pages;
  for (let page = 1; ; page += 1) {
    if (signal?.aborted) throw new Error('Student lookup cancelled.');
    const {data} = await api.get('/students', {
      params: {instituteId, search, page, ...(grade ? {grade} : {})},
      ...(signal ? {signal} : {})
    });
    if (!data?.success || !Array.isArray(data.students) ||
        !Number.isSafeInteger(data.total) || data.total < 0 ||
        !Number.isSafeInteger(data.totalPages) || data.totalPages < 0 ||
        Number(data.page) !== page) throw new Error('Invalid student directory response.');
    if (data.total > maxRecords || data.totalPages > Math.ceil(maxRecords / 50)) {
      throw new Error('Too many students. Choose one grade or use search to narrow the list.');
    }
    if (expectedTotal === undefined) {
      expectedTotal = data.total;
      pages = Math.max(1, data.totalPages);
    } else if (data.total !== expectedTotal || Math.max(1, data.totalPages) !== pages) {
      throw new Error('Student records changed while loading. Please refresh and try again.');
    }
    for (const student of data.students) {
      if (student.instituteId !== instituteId || typeof student.studentId !== 'string' ||
          (grade && Number(student.grade) !== Number(grade)) || byId.has(student.studentId)) {
        throw new Error('Student directory changed or returned an invalid record. Please refresh.');
      }
      byId.set(student.studentId, student);
    }
    if (page >= pages) break;
  }
  if (byId.size !== expectedTotal) throw new Error('Student list is incomplete. Please refresh and try again.');
  return [...byId.values()].sort((a,b) => Number(a.grade)-Number(b.grade) ||
    String(a.fullName).localeCompare(String(b.fullName)) || a.studentId.localeCompare(b.studentId));
}
