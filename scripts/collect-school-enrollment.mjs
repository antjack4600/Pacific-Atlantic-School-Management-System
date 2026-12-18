#!/usr/bin/env node
// Collect a downloaded school folder (Stardom-style per-student workbooks) into
// the enrollment review model. READ-ONLY: never modifies the source folder.
//
//   node scripts/collect-school-enrollment.mjs <folder> [--out review.json]
//
// Layout expected (any depth):
//   <Grade>/<Section>/Grading System/<Student>.xlsx
//   <Grade>/<Section>/Progress Report/<Student>.xlsx
//   .../Tr. Teacher Name - Subject/...        (teacher folders, optional)
//
// The review model is shown for correction before any import; nothing is enrolled.
import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { collectSchoolEnrollment, configureWorkbookLibrary } from '../app/school-enrollment-import.mjs';

configureWorkbookLibrary(ExcelJS);

// Some real school workbooks break exceljs on dangling drawing parts. Enrollment
// only needs the cell data, so strip drawings and retry (never touches the source).
export async function stripDrawings(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  for (const name of Object.keys(zip.files)) {
    if (name.startsWith('xl/drawings/')) { zip.remove(name); continue; }
    if (/^xl\/worksheets\/_rels\//.test(name)) {
      const xml = await zip.file(name).async('string');
      zip.file(name, xml.replace(/<Relationship [^>]*Type="[^"]*\/drawing"[^>]*\/>/g, ''));
    } else if (/^xl\/worksheets\/sheet\d+\.xml$/.test(name)) {
      const xml = await zip.file(name).async('string');
      const cleaned = xml.replace(/<drawing [^>]*\/>/g, '');
      if (cleaned !== xml) zip.file(name, cleaned);
    }
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

async function walk(dir, base, out) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(base, full);
    if (entry.isDirectory()) await walk(full, base, out);
    else if (entry.isFile()) out.push(rel);
  }
  return out;
}

const args = process.argv.slice(2);
const folder = args.find((a) => !a.startsWith('--'));
const outIdx = args.indexOf('--out');
const outPath = outIdx >= 0 ? args[outIdx + 1] : '';
if (!folder) {
  console.error('usage: node scripts/collect-school-enrollment.mjs <folder> [--out review.json]');
  process.exit(2);
}
const info = await stat(folder);
if (!info.isDirectory()) {
  console.error(`not a directory: ${folder}`);
  process.exit(2);
}

const files = await walk(folder, folder, []);
const isTemplate = (p) => /template/i.test(path.basename(p));
const gradebookFiles = [];
const progressFiles = [];
const other = { zips: [], html: [], documents: [] };
for (const rel of files) {
  const lower = rel.toLowerCase();
  if (lower.endsWith('.zip')) { other.zips.push(rel); continue; }
  if (lower.endsWith('.html')) { other.html.push(rel); continue; }
  if (!/\.(xlsx|xlsm|xls|xlsx_)$/.test(lower)) { other.documents.push(rel); continue; }
  if (isTemplate(rel)) continue;
  const buffer = await readFile(path.join(folder, rel));
  if (/\/grading system\//i.test('/' + rel.replace(/\\/g, '/') + '/')) gradebookFiles.push({ path: rel, buffer });
  else if (/\/progress report\//i.test('/' + rel.replace(/\\/g, '/') + '/')) progressFiles.push({ path: rel, buffer });
  else other.documents.push(rel);
}
const teacherFolderNames = [...new Set(files
  .map((f) => path.dirname(f).split(path.sep).find((seg) => /^(tr|teacher|sayar|saya)\.?\s/i.test(seg)))
  .filter(Boolean))];

const started = Date.now();
const model = await collectSchoolEnrollment({ gradebookFiles, progressFiles, teacherFolderNames, repairWorkbook: stripDrawings });
const seconds = ((Date.now() - started) / 1000).toFixed(1);

const issuesByType = {};
for (const i of model.issues) issuesByType[i.type] = (issuesByType[i.type] || 0) + 1;

const summary = {
  folder,
  scanned: { files: files.length, gradebookFiles: gradebookFiles.length, progressFiles: progressFiles.length, teacherFolderNames: teacherFolderNames.length, zips: other.zips.length, otherDocuments: other.documents.length },
  school: model.school,
  totals: model.totals,
  subjects: model.subjects,
  classes: model.classes.map((c) => ({ class_id: c.class_id, name: c.name, grade_level: c.grade_level, students: c.student_ids.length, homeroom_teacher: c.homeroom_teacher })),
  issuesByType,
  issueSamples: Object.fromEntries(Object.keys(issuesByType).map((t) => [t, model.issues.filter((i) => i.type === t).slice(0, 3)])),
  seconds: Number(seconds),
};

console.log(JSON.stringify(summary, null, 2));
if (outPath) {
  await writeFile(outPath, JSON.stringify(model, null, 2), { mode: 0o600 });
  console.log(`\nfull review model written to ${outPath} (mode 600)`);
}
