// Parent communication + teacher↔teacher messaging. Local-first; no external send. safeDocId; no `__proto__`.
import { safeDocId } from './referential-integrity.mjs';
import { randomHex } from './random-id.mjs';
export const MESSAGE_KINDS = ['parent', 'teacher']; // 'parent' = school↔parent, 'teacher' = teacher↔teacher

export function createMessage(input = {}) {
 const from = String(input.from ?? '').trim()
 const to = String(input.to ?? '').trim()
 const body = String(input.body ?? '').trim()
 if (!from || !to) throw new Error('invalid-argument: from and to required')
 if (!body) throw new Error('invalid-argument: body required')
 const kind = input.kind === 'teacher' ? 'teacher' : 'parent'
 return {
 message_id: safeDocId(input.message_id ?? `msg-${Date.now()}-${randomHex(4)}`),
 from, to, body, kind,
 subject: typeof input.subject === 'string' ? input.subject : '',
 created_at: typeof input.created_at === 'string' && input.created_at ? input.created_at : new Date().toISOString(),
 student_id: typeof input.student_id === 'string' && input.student_id.trim() !== '' ? safeDocId(input.student_id) : null, // for parent comms about a child; no `__proto__`
 read: false,
 }
}

// Messages visible to a participant (as sender or recipient), newest first. No secrets.
export function messagesFor(uid, messages) {
 return (messages || [])
 .filter((m) => m.from === uid || m.to === uid)
 .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
}

// Messages addressed to a participant (recipient), newest first.
export function inboxFor(uid, messages) {
 return (messages || []).filter((m) => m.to === uid).sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
}
