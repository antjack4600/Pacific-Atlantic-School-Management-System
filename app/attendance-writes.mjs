// Pacific Atlantic School Management System — attendance write helpers (pure).
// Maps QR-scan payloads -> attendance records and builds roster batch attendance records.

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Attendance record from a scan payload (QR scan / manual mark). Marks present by default.
 * @param {{student_id: string, class_id: string, status?: string, teacher_id?: string, recorded_by?: string, taken_at?: string}} scan
 * @returns {object} attendance-shaped record (status defaults to 'present')
 */
export function attendanceFromScan(scan = {}) {
 const status = ['present', 'absent', 'tardy', 'leave'].includes(String(scan.status || '')) ? String(scan.status) : 'present';
 return {
  student_id: String(scan.student_id || ''),
  class_id: String(scan.class_id || ''),
  status,
  teacher_id: scan.teacher_id ? String(scan.teacher_id) : undefined,
  recorded_by: scan.recorded_by ? String(scan.recorded_by) : 'scan',
  taken_at: scan.taken_at ? String(scan.taken_at) : new Date().toISOString(),
 };
}

/**
 * Batch attendance records for a class roster (e.g. teacher check-all "Students are present").
 * @param {{class_id: string, teacher_id?: string, student_ids?: string[]}} cls
 * @param {{status?: string, teacher_id?: string, recorded_by?: string, taken_at?: string}} opts
 * @returns {Array<object>} attendance-shaped records (one per rostered student)
 */
export function rosterAttendance(cls = {}, opts = {}) {
 const status = ['present', 'absent', 'tardy', 'leave'].includes(String(opts.status || '')) ? String(opts.status) : 'present';
 const teacher_id = opts.teacher_id ? String(opts.teacher_id) : (cls.teacher_id ? String(cls.teacher_id) : undefined);
 const recorded_by = opts.recorded_by ? String(opts.recorded_by) : (teacher_id ? String(teacher_id) : 'scan');
 const taken_at = opts.taken_at ? String(opts.taken_at) : new Date().toISOString();
 const ids = Array.isArray(cls.student_ids) ? cls.student_ids : [];
 const out = [];
 for (const sid of ids) {
  const student_id = String(sid);
  if (!student_id) continue;
  out.push({ student_id, class_id: String(cls.class_id || ''), status, teacher_id, recorded_by, taken_at });
 }
 return out;
}
