// Pacific Atlantic School Management System — parent link helpers (pure).
// Parent linked-child scoping for tuition payment enforcement.

export function linkedStudentId(parent) {
 if (!parent || typeof parent !== 'object' || Array.isArray(parent)) return '';
 const sid = String(parent.student_id || '');
 return sid;
}

/**
 * Find a parent's link record for an auth uid.
 * `/parents` documents are keyed by `parent_id` with a `uid` field (enrollment),
 * but some flows store them keyed by uid - accept both, never trust client input.
 * @param {Array<object>} rows all /parents docs
 * @param {string} uid verified auth uid
 */
export function pickParentLink(rows, uid) {
 const list = Array.isArray(rows) ? rows.filter((p) => p && typeof p === 'object') : [];
 const id = String(uid || '');
 if (!id) return null;
 const byId = list.find((p) => String(p.parent_id ?? p.id ?? '') === id);
 if (byId && String(byId.student_id || '')) return byId;
 const byUid = list.find((p) => String(p.uid ?? '') === id);
 if (byUid && String(byUid.student_id || '')) return byUid;
 return byId || byUid || null;
}

export function parentMayRecordFor(parent, student_id, { isAdmin = false } = {}) {
 const sid = student_id == null ? '' : String(student_id);
 if (!parent || typeof parent !== 'object' || Array.isArray(parent)) return isAdmin; // no parent context: only an explicit admin
 const linked = linkedStudentId(parent);
 if (!linked) return false; // parent without linked child
 return linked === sid;
}
