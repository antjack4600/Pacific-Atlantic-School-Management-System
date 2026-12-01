// Preload: expose a minimal, safe API. No node integration; no raw ipcRenderer.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('sms', {
 appName: 'Pacific Atlantic School Management System',
 snapshot: () => ipcRenderer.invoke('sms:snapshot'),
 createClass: (data) => ipcRenderer.invoke('sms:createClass', data),
 createStudent: (data) => ipcRenderer.invoke('sms:createStudent', data),
 createTeacher: (data) => ipcRenderer.invoke('sms:createTeacher', data),
 updateRoster: (data) => ipcRenderer.invoke('sms:updateRoster', data),
 submitGrade: (data) => ipcRenderer.invoke('sms:submitGrade', data),
 getGrades: (filters) => ipcRenderer.invoke('sms:getGrades', filters || {}),
 createAttendance: (data) => ipcRenderer.invoke('sms:createAttendance', data),
 getAttendance: (filters) => ipcRenderer.invoke('sms:getAttendance', filters || {}),
 exportGradebook: (format) => ipcRenderer.invoke('sms:exportGradebook', format || 'csv'),
 createParent: (data) => ipcRenderer.invoke('sms:createParent', data),
 getPortal: (args) => ipcRenderer.invoke('sms:getPortal', args || {}),
  importSpreadsheet: (args) => ipcRenderer.invoke('sms:importSpreadsheet', args || {}),
  exportData: (args) => ipcRenderer.invoke('sms:exportData', args || {}),
  exportBackup: () => ipcRenderer.invoke('sms:exportBackup'),
  generateReportCard: (args) => ipcRenderer.invoke('sms:generateReportCard', args || {}),
 sendMessage: (data) => ipcRenderer.invoke('sms:sendMessage', data),
 getMessages: (args) => ipcRenderer.invoke('sms:getMessages', args || {}),
 createFinance: (data) => ipcRenderer.invoke('sms:createFinance', data),
 getFinance: (args) => ipcRenderer.invoke('sms:getFinance', args || {}),
 onError: (cb) => { ipcRenderer.on('sms:error', (_e, err) => cb(err)); },
});
