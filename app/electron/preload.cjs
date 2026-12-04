// Preload: expose a minimal, safe API. No node integration; no raw ipcRenderer.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('sms', {
 appName: 'Pacific Atlantic School Management System',
 snapshot: () => ipcRenderer.invoke('sms:snapshot'),
 createClass: (data) => ipcRenderer.invoke('sms:createClass', data),
 createStudent: (data) => ipcRenderer.invoke('sms:createStudent', data),
 createTeacher: (data) => ipcRenderer.invoke('sms:createTeacher', data),
 // Task 6 staff onboarding UX: createStaff + createSchool; server-side role checked in main; NO client role; NO secrets; NO real-auth claim.
 createStaff: (data) => ipcRenderer.invoke('sms:createStaff', data || {}),
 createSchool: (data) => ipcRenderer.invoke('sms:createSchool', data || {}),
 updateRoster: (data) => ipcRenderer.invoke('sms:updateRoster', data),
 submitGrade: (data) => ipcRenderer.invoke('sms:submitGrade', data),
 getGrades: (filters) => ipcRenderer.invoke('sms:getGrades', filters || {}),
 createAttendance: (data) => ipcRenderer.invoke('sms:createAttendance', data),
 getAttendance: (filters) => ipcRenderer.invoke('sms:getAttendance', filters || {}),
 staffCheckIn: (data) => ipcRenderer.invoke('sms:staffCheckIn', data || {}),
 staffCheckOut: (args) => ipcRenderer.invoke('sms:staffCheckOut', args || {}),
 getStaffAttendance: (filters) => ipcRenderer.invoke('sms:getStaffAttendance', filters || {}),
 exportGradebook: (format) => ipcRenderer.invoke('sms:exportGradebook', format || 'csv'),
 createParent: (data) => ipcRenderer.invoke('sms:createParent', data),
 getPortal: (args) => ipcRenderer.invoke('sms:getPortal', args || {}),
  importSpreadsheet: (args) => ipcRenderer.invoke('sms:importSpreadsheet', args || {}),
  exportData: (args) => ipcRenderer.invoke('sms:exportData', args || {}),
  exportBackup: () => ipcRenderer.invoke('sms:exportBackup'),
  generateReportCard: (args) => ipcRenderer.invoke('sms:generateReportCard', args || {}),
  calculatePay: (data) => ipcRenderer.invoke('sms:calculatePay', data || {}),
  getPayroll: (args) => ipcRenderer.invoke('sms:getPayroll', args || {}),
  exportPayroll: (args) => ipcRenderer.invoke('sms:exportPayroll', args || {}),
  recordTuitionPayment: (args) => ipcRenderer.invoke('sms:recordTuitionPayment', args || {}),
 sendMessage: (data) => ipcRenderer.invoke('sms:sendMessage', data),
 getMessages: (args) => ipcRenderer.invoke('sms:getMessages', args || {}),
 createFinance: (data) => ipcRenderer.invoke('sms:createFinance', data),
 getFinance: (args) => ipcRenderer.invoke('sms:getFinance', args || {}),
 // Task 4 createExpense/createVendor exposed for Task 6 finance tab. Server-side `can`; NO payment; NO tax; NO disbursement;
 // disbursement=not_processed; tax_withholding=not_calculated; round money 2; no negative; flat scalar; NO secrets; NO client role.
 createExpense: (data) => ipcRenderer.invoke('sms:createExpense', data || {}),
 getExpenses: (args) => ipcRenderer.invoke('sms:getExpenses', args || {}),
 createVendor: (data) => ipcRenderer.invoke('sms:createVendor', data || {}),
 getVendors: (args) => ipcRenderer.invoke('sms:getVendors', args || {}),
 // Task 5 reconciliation + server-only finance CSV/XLSX. No client role; no payment; no tax.
 getReconciliation: (args) => ipcRenderer.invoke('sms:getReconciliation', args || {}),
 exportFinance: (args) => ipcRenderer.invoke('sms:exportData', { type: 'finance', ...(args || {}) }),
 onError: (cb) => { ipcRenderer.on('sms:error', (_e, err) => cb(err)); },
});
