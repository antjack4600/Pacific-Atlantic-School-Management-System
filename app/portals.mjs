// Portal view builders (Task 4): teacher / student / parent read-only + role-scoped.
// Pure; reuses ruled shapes. No Pedalion. Portals read; only teacher/admin can grade
// (enforced by sms-store; portal sets canGrade accordingly).

export const PORTAL_ROLES = ['teacher', 'student', 'parent'];

function id(x, key) { return x?.[key] ?? x?.id ?? null; }

export function scopeAttendance(attendance, { role, uid, classIds = [], studentId = null }) {
  return (attendance || []).filter((a) => {
    if (role === 'teacher') return a.teacher_id === uid || classIds.includes(a.class_id);
    if (role === 'student') return a.student_id === uid;
    if (role === 'parent') return studentId != null && a.student_id === studentId;
    return false;
  });
}

/**
 * @param {'teacher'|'student'|'parent'} role
 * @param {string} uid
 * @param {{classes?,students?,teachers?,grades?,attendance?,parents?}} data raw collections
 */
export function buildPortal(role, uid, data = {}) {
  if (!PORTAL_ROLES.includes(role)) throw new Error('unknown role / permission-denied');

  const classes = data.classes || [];
  const students = data.students || [];
  const grades = data.grades || [];
  const attendance = data.attendance || [];
  const parents = data.parents || [];

  if (role === 'teacher') {
    const myClasses = classes.filter((c) => c.teacher_id === uid);
    const classIds = myClasses.map((c) => id(c, 'class_id'));
    const rosterIds = new Set();
    for (const c of myClasses) for (const s of (c.student_ids || [])) rosterIds.add(s);
    const myStudents = students.filter((s) => rosterIds.has(id(s, 'student_id')));
    return {
      role, uid, readOnly: false, canGrade: true,
      classes: myClasses, students: myStudents,
      grades: grades.filter((g) => g.teacher_id === uid),
      attendance: scopeAttendance(attendance, { role, uid, classIds }),
    };
  }

  if (role === 'student') {
    const me = students.find((s) => id(s, 'student_id') === uid) || null;
    return {
      role, uid, readOnly: true, canGrade: false,
      student: me,
      classes: classes.filter((c) => (c.student_ids || []).includes(uid)),
      grades: grades.filter((g) => g.student_id === uid),
      attendance: scopeAttendance(attendance, { role, uid }),
    };
  }

  // parent
  const parent = parents.find((p) => id(p, 'parent_id') === uid) || null;
  const childId = parent?.student_id ?? null;
  const child = childId ? (students.find((s) => id(s, 'student_id') === childId) || null) : null;
  return {
    role, uid, readOnly: true, canGrade: false,
    student: child, childId,
    classes: childId ? classes.filter((c) => (c.student_ids || []).includes(childId)) : [],
    grades: childId ? grades.filter((g) => g.student_id === childId) : [],
    attendance: scopeAttendance(attendance, { role, uid, studentId: childId }),
  };
}
