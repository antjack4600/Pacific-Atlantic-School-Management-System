// Pacific Atlantic School Management System — parent link helpers (pure).
// Parent linked-child scoping for tuition payment enforcement.

export function linkedStudentId(parent) {
 if (!parent || typeof parent !== 'object' || Array.isArray(parent)) return '';
 const sid = String(parent.student_id || '');
 return sid;
}

export function parentMayRecordFor(parent, student_id, { isAdmin = false } = {}) {
 const sid = student_id == null ? '' : String(student_id);
 if (!parent || typeof parent !== 'object' || Array.isArray(parent)) return isAdmin; // no parent context: only an explicit admin
 const linked = linkedStudentId(parent);
 if (!linked) return false; // parent without linked child
 return linked === sid;
}
