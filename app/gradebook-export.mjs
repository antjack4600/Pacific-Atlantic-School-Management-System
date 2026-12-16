// Spreadsheet-compatible gradebook export (Excel/XLSX + CSV; LibreOffice-compatible).
import ExcelJS from 'exceljs'
export const GRADEBOOK_COLUMNS = [
 'student_id', 'subject_id', 'term', 'score_percent', 'letter', 'passed', 'level',
 'teacher_id', 'graded_by', 'graded_at',
]
function cell(v) { return v == null ? '' : v; }

// RFC-4180-style CSV cell escaping; flat scalar cells.
export function csvEscape(v) {
 const s0 = String(cell(v))
 const s = /^[=+\-@\t\r]/.test(s0) ? "'" + s0 : s0 // no formula injection in spreadsheet apps
 return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

export function gradesToCsv(grades) {
 const rows = [GRADEBOOK_COLUMNS.join(',')]
 for (const g of grades || []) {
 rows.push(GRADEBOOK_COLUMNS.map((c) => csvEscape(g[c])).join(','))
 }
 return rows.join('\r\n') + '\r\n'
}

export async function gradesToXlsx(grades, sheetName = 'Gradebook') {
 const wb = new ExcelJS.Workbook()
 wb.creator = 'Pacific Atlantic School Management System'
 const ws = wb.addWorksheet(sheetName)
 ws.columns = GRADEBOOK_COLUMNS.map((header) => ({ header, key: header }))
 for (const g of grades || []) {
 ws.addRow(GRADEBOOK_COLUMNS.reduce((o, c) => { o[c] = cell(g[c]); return o; }, {}))
 }
 // sensible defaults; real numbers for score_percent
 for (const row of ws.getRows(2, ws.rowCount - 1) || []) {
 const cellRef = row.getCell('score_percent')
 if (typeof cellRef.value === 'string' && cellRef.value !== '' && !Number.isNaN(Number(cellRef.value))) cellRef.value = Number(cellRef.value)
 }
 const buf = await wb.xlsx.writeBuffer()
 return Buffer.from(buf)
}
