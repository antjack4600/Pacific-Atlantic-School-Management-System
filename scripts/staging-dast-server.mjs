#!/usr/bin/env node
// Local staging server for DAST/pentest (NO real data, NO Firebase).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEnrollmentHandler } from '../app/enrollment-http.mjs';

const PORT = Number(process.env.PORT || 8787);
const WEB = fileURLToPath(new URL('../website/', import.meta.url));

const users = [
  { user_id: 'u-admin', school_id: 'sch-test', role: 'admin', account_kind: 'school', status: 'active', username: 'admin_test', name: 'Admin Test' },
  { user_id: 'u-teacher', school_id: 'sch-test', role: 'teacher', status: 'active', username: 'teacher_test', name: 'Teacher Test' },
  { user_id: 'u-student', school_id: 'sch-test', role: 'student', status: 'active', username: 'student_test', name: 'Student Test', student_id: 'stu-1' },
  { user_id: 'u-parent', school_id: 'sch-test', role: 'parent', status: 'active', username: 'parent_test', name: 'Parent Test', student_id: 'stu-1' },
];
const tables = {
  users: [...users],
  schools: [{ school_id: 'sch-test', name: 'Test School', city: 'Test City' }],
  students: [{ student_id: 'stu-1', user_id: 'u-student', school_id: 'sch-test', name: 'Student Test', class_id: 'class-1' }],
  parents: [{ parent_id: 'p-1', uid: 'u-parent', school_id: 'sch-test', student_id: 'stu-1', name: 'Parent Test' }],
  teachers: [{ teacher_id: 't-1', uid: 'u-teacher', school_id: 'sch-test', name: 'Teacher Test' }],
  classes: [{ class_id: 'class-1', school_id: 'sch-test', name: 'Class 1', teacher_id: 't-1', student_ids: ['stu-1'] }],
  grades: [{ grade_id: 'g-1', school_id: 'sch-test', student_id: 'stu-1', subject_id: 'math', score_percent: 90, letter: 'A', passed: true, level: 'excellent', term: '2026-T1' }],
  attendance: [{ attendance_id: 'a-1', school_id: 'sch-test', student_id: 'stu-1', class_id: 'class-1', status: 'present', taken_at: '2026-12-20' }],
  messages: [], finance: [], audit_logs: [], payroll: [], staff_attendance: [],
};
const store = {
  async list(name) { return [...(tables[name] || [])]; },
  async getDoc(name, id) { return (tables[name] || []).find((r) => (r.user_id || r.school_id || r.id || r.student_id || r.class_id || r.grade_id || r.attendance_id || r.parent_id || r.teacher_id) === id) || null; },
  async addDoc(name, doc) { (tables[name] = tables[name] || []).push({ id: `id-${Date.now()}`, ...doc }); return { id: doc.id || `id-${Date.now()}` }; },
  async runTransaction(fn) {
    const tx = {
      async get(name, id) { return store.getDoc(name,id); },
      async list(name) { return store.list(name); },
      async update(name, id, patch) { const t=tables[name]||[]; const i=t.findIndex((r)=>(r.user_id||r.school_id||r.id)===id); if(i>=0) t[i]={...t[i],...patch}; },
      async set(name, id, data) { const t=tables[name]=tables[name]||[]; const i=t.findIndex((r)=>(r.user_id||r.school_id||r.id)===id); if(i>=0) t[i]={...t[i],...data}; else t.push({user_id:id,...data}); },
      async delete(name,id){ const t=tables[name]||[]; const i=t.findIndex((r)=>(r.user_id||r.school_id||r.id)===id); if(i>=0) t.splice(i,1); }
    };
    return fn(tx);
  },
};
const tokenMap = { 'tok-admin':'u-admin','tok-teacher':'u-teacher','tok-student':'u-student','tok-parent':'u-parent' };
const auth = { async verifyIdToken(token){ const uid=tokenMap[token]; if(!uid) throw new Error('bad token'); return { uid }; }, async updateUser(){}, async deleteUser(){} };
const apiHandler = createEnrollmentHandler({ service: async () => ({ status:'enrolled', school_username:'test', school_name:'Test School' }), store, auth, rateLimit: { windowMs: 60000, max: 120 }, corsOrigin: `http://127.0.0.1:${PORT}` });

const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript', '.mjs':'text/javascript', '.svg':'image/svg+xml', '.json':'application/json', '.png':'image/png' };
const server = http.createServer(async (req,res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  if (url.pathname.startsWith('/v1/')) return apiHandler(req,res);
  let p = url.pathname === '/' ? '/index.html' : url.pathname;
  const file = join(WEB, p);
  try {
    const data = await readFile(file);
    res.writeHead(200, {'content-type': mime[extname(file)] || 'application/octet-stream', 'x-content-type-options':'nosniff'});
    res.end(data);
  } catch { res.writeHead(404, {'content-type':'text/plain'}); res.end('not found'); }
});
server.listen(PORT, '127.0.0.1', () => console.log(`staging-dast-server http://127.0.0.1:${PORT}`));
