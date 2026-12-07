// PASMS vanilla i18n for shared Language button. Data + user-entered content are never translated; only known UI strings.
export const LANGS = [
 { id: 'en', label: 'English', flag: '🇺🇸', short: 'EN' },
 { id: 'my', label: 'မြန်မာ', flag: '🇲🇲', short: 'MY' },
 { id: 'zh', label: '中文', flag: '🇨🇳', short: 'ZH' },
 { id: 'vi', label: 'Tiếng Việt', flag: '🇻🇳', short: 'VI' },
 { id: 'th', label: 'ไทย', flag: '🇹🇭', short: 'TH' },
 { id: 'km', label: 'ខ្មែរ', flag: '🇰🇭', short: 'KM' },
 { id: 'id', label: 'Indonesia', flag: '🇮🇩', short: 'ID' },
 { id: 'ja', label: '日本語', flag: '🇯🇵', short: 'JA' },
 { id: 'lo', label: 'ລາວ', flag: '🇱🇦', short: 'LO' },
];

const STORE_KEY = 'pasms-lang';
const base = {
 changeLanguage: 'Change language', changeColors: 'Change colors', language: 'Language', colors: 'Colors',
 switchToLightMode: 'Switch to light mode', switchToDarkMode: 'Switch to dark mode',
 appName: 'Pacific Atlantic School Management System', dashboard: 'Dashboard', roster: 'Roster', classes: 'Classes', students: 'Students', teachers: 'Teachers', grades: 'Grades',
 attendance: 'Attendance', gradebook: 'Gradebook', portal: 'Portal', messages: 'Messages', onboarding: 'Onboarding', finance: 'Finance', analytics: 'Analytics', settings: 'Settings',
 skipToContent: 'Skip to content', sections: 'Sections', addStudent: 'Add student', addParent: 'Add parent', addClass: 'Add class', addTeacher: 'Add teacher',
 name: 'Name', studentName: 'Student name', studentId: 'Student ID', gradeLevel: 'Grade', classId: 'Class ID', subject: 'Subject', teacherId: 'Teacher ID', className: 'Class name',
 markAttendance: 'Mark attendance', status: 'Status', classLabel: 'Class', studentLabel: 'Student', scorePercent: 'Score %', term: 'Term', submitGrade: 'Submit grade',
 openPortal: 'Open portal', role: 'Role', yourId: 'Your ID', present: 'Present', absent: 'Absent', tardy: 'Tardy', leave: 'Leave', notPresent: 'Not present',
 markAllPresent: 'Mark all present', noStudentsYet: 'No students yet.', noClassesYet: 'No classes yet.', noAttendanceYet: 'No attendance yet.', noGradesYet: 'No grades yet.', noRecords: 'No records.',
 dryRunNoWrites: 'Dry-run (no writes)', onError: 'On error', backupBeforeWrite: 'backup before write', noOverwrite: 'no overwrite', noSecrets: 'no secrets',
 rejectOnError: 'reject-on-error (no partial)', partialExplicit: 'partial (explicit)', localOfflineNoSecrets: 'local · offline · no secrets',
};

const strings = {
 en: base,
 my: { ...base,
  changeLanguage:'ဘာသာစကား ပြောင်းရန်', changeColors:'အရောင် ပြောင်းရန်', language:'ဘာသာစကား', colors:'အရောင်များ', switchToLightMode:'Light mode သို့ ပြောင်းရန်', switchToDarkMode:'Dark mode သို့ ပြောင်းရန်',
  dashboard:'ပင်မ', roster:'စာရင်း', classes:'အတန်းများ', students:'ကျောင်းသားများ', teachers:'ဆရာ/ဆရာမများ', grades:'အမှတ်များ', attendance:'တက်ရောက်မှု', gradebook:'အမှတ်စာအုပ်', portal:'ဝင်ရောက်ပေါ်တယ်', messages:'မက်ဆေ့ချ်များ', onboarding:'စတင်လုပ်ဆောင်ခြင်း', finance:'ငွေကြေး', analytics:'စာရင်းအင်း', settings:'ဆက်တင်များ',
  skipToContent:'အကြောင်းအရာသို့ ကျော်ရန်', sections:'အပိုင်းများ', addStudent:'ကျောင်းသား ထည့်ရန်', addParent:'မိဘ ထည့်ရန်', addClass:'အတန်း ထည့်ရန်', name:'အမည်', studentName:'ကျောင်းသားအမည်', studentId:'ကျောင်းသား ID', gradeLevel:'အတန်းအဆင့်', classId:'အတန်း ID', subject:'ဘာသာရပ်', teacherId:'ဆရာ ID', className:'အတန်းအမည်',
  markAttendance:'တက်ရောက်မှု မှတ်ရန်', status:'အခြေအနေ', classLabel:'အတန်း', studentLabel:'ကျောင်းသား', scorePercent:'အမှတ် %', term:'သက်တမ်း', submitGrade:'အမှတ် တင်သွင်းရန်', openPortal:'Portal ဖွင့်ရန်', role:'အခန်းကဏ္ဍ', yourId:'သင့် ID',
  present:'လာရောက်', absent:'မလာရောက်', tardy:'နောက်ကျ', leave:'ခွင့်', notPresent:'မလာရောက်သေး', markAllPresent:'အားလုံး လာရောက်မှတ်ရန်', noStudentsYet:'ကျောင်းသား မရှိသေးပါ။', noClassesYet:'အတန်း မရှိသေးပါ။', noAttendanceYet:'တက်ရောက်မှု မရှိသေးပါ။', noGradesYet:'အမှတ် မရှိသေးပါ။', noRecords:'မှတ်တမ်း မရှိပါ။',
  dryRunNoWrites:'Dry-run (မရေးသားရ)', onError:'အမှားဖြစ်လျှင်', backupBeforeWrite:'မရေးမီ backup', noOverwrite:'မရေးဖြည့်မည်မဟုတ်', noSecrets:'လျှို့ဝှက်ချက်များ မထည့်ပါ',
 },
 zh: { ...base,
  changeLanguage:'更改语言', changeColors:'更改颜色', language:'语言', colors:'颜色', switchToLightMode:'切换到浅色模式', switchToDarkMode:'切换到深色模式', dashboard:'仪表板', roster:'名册', classes:'班级', students:'学生', teachers:'教师', grades:'成绩', attendance:'考勤', gradebook:'成绩簿', portal:'门户', messages:'消息', onboarding:'入职', finance:'财务', analytics:'分析', settings:'设置', skipToContent:'跳到内容', sections:'部分', addStudent:'添加学生', addParent:'添加家长', addClass:'添加班级', name:'姓名', studentName:'学生姓名', studentId:'学生 ID', gradeLevel:'年级', classId:'班级 ID', subject:'科目', teacherId:'教师 ID', className:'班级名称', markAttendance:'记录考勤', status:'状态', classLabel:'班级', studentLabel:'学生', scorePercent:'分数 %', term:'学期', submitGrade:'提交成绩', openPortal:'打开门户', role:'角色', yourId:'你的 ID', present:'出席', absent:'缺席', tardy:'迟到', leave:'请假', notPresent:'未出席', markAllPresent:'全部标记出席', noStudentsYet:'暂无学生。', noClassesYet:'暂无班级。', noAttendanceYet:'暂无考勤。', noGradesYet:'暂无成绩。', noRecords:'无记录。', dryRunNoWrites:'试运行（不写入）', onError:'出错时', backupBeforeWrite:'写入前备份', noOverwrite:'不覆盖', noSecrets:'无密钥', rejectOnError:'出错即拒绝（无部分写入）', partialExplicit:'明确允许部分写入', localOfflineNoSecrets:'本地 · 离线 · 无密钥',
 },
 vi: { ...base, changeLanguage:'Đổi ngôn ngữ', changeColors:'Đổi màu', language:'Ngôn ngữ', colors:'Màu sắc', switchToLightMode:'Chuyển sang chế độ sáng', switchToDarkMode:'Chuyển sang chế độ tối', dashboard:'Bảng điều khiển', roster:'Danh sách', classes:'Lớp học', students:'Học sinh', teachers:'Giáo viên', grades:'Điểm', attendance:'Điểm danh', gradebook:'Sổ điểm', portal:'Cổng thông tin', messages:'Tin nhắn', onboarding:'Khởi tạo', finance:'Tài chính', analytics:'Phân tích', settings:'Cài đặt', addStudent:'Thêm học sinh', addClass:'Thêm lớp', name:'Tên', studentName:'Tên học sinh', studentId:'ID học sinh', gradeLevel:'Cấp', classId:'ID lớp', subject:'Môn học', teacherId:'ID giáo viên', markAttendance:'Ghi điểm danh', status:'Trạng thái', classLabel:'Lớp', studentLabel:'Học sinh', scorePercent:'Điểm %', term:'Kỳ', submitGrade:'Gửi điểm', openPortal:'Mở cổng', role:'Vai trò', yourId:'ID của bạn', present:'Có mặt', absent:'Vắng', tardy:'Muộn', leave:'Nghỉ', notPresent:'Chưa có mặt', markAllPresent:'Đánh dấu tất cả có mặt', noStudentsYet:'Chưa có học sinh.', noClassesYet:'Chưa có lớp.', noAttendanceYet:'Chưa có điểm danh.', noGradesYet:'Chưa có điểm.', noRecords:'Không có bản ghi.' },
 th: { ...base, changeLanguage:'เปลี่ยนภาษา', changeColors:'เปลี่ยนสี', language:'ภาษา', colors:'สี', switchToLightMode:'เปลี่ยนเป็นโหมดสว่าง', switchToDarkMode:'เปลี่ยนเป็นโหมดมืด', dashboard:'แดชบอร์ด', roster:'รายชื่อ', classes:'ห้องเรียน', students:'นักเรียน', teachers:'ครู', grades:'คะแนน', attendance:'การเข้าเรียน', gradebook:'สมุดคะแนน', portal:'พอร์ทัล', messages:'ข้อความ', onboarding:'เริ่มต้นใช้งาน', finance:'การเงิน', analytics:'การวิเคราะห์', settings:'การตั้งค่า', addStudent:'เพิ่มนักเรียน', addClass:'เพิ่มห้องเรียน', name:'ชื่อ', studentName:'ชื่อนักเรียน', studentId:'ID นักเรียน', gradeLevel:'ระดับ', classId:'ID ห้องเรียน', subject:'วิชา', teacherId:'ID ครู', markAttendance:'บันทึกการเข้าเรียน', status:'สถานะ', classLabel:'ห้องเรียน', studentLabel:'นักเรียน', scorePercent:'คะแนน %', term:'ภาค', submitGrade:'ส่งคะแนน', openPortal:'เปิดพอร์ทัล', role:'บทบาท', yourId:'ID ของคุณ', present:'มา', absent:'ขาด', tardy:'สาย', leave:'ลา', notPresent:'ยังไม่มา', markAllPresent:'ทำเครื่องหมายทุกคนว่ามา', noStudentsYet:'ยังไม่มีนักเรียน', noClassesYet:'ยังไม่มีห้องเรียน', noAttendanceYet:'ยังไม่มีการเข้าเรียน', noGradesYet:'ยังไม่มีคะแนน', noRecords:'ไม่มีบันทึก' },
 km: { ...base, changeLanguage:'ប្តូរភាសា', changeColors:'ប្តូរពណ៌', language:'ភាសា', colors:'ពណ៌', switchToLightMode:'ប្តូរទៅរបៀបភ្លឺ', switchToDarkMode:'ប្តូរទៅរបៀបងងឹត', dashboard:'ផ្ទាំងគ្រប់គ្រង', roster:'បញ្ជី', classes:'ថ្នាក់', students:'សិស្ស', teachers:'គ្រូ', grades:'ពិន្ទុ', attendance:'វត្តមាន', gradebook:'សៀវភៅពិន្ទុ', portal:'ផតថល', messages:'សារ', onboarding:'ការចាប់ផ្តើម', finance:'ហិរញ្ញវត្ថុ', analytics:'វិភាគ', settings:'ការកំណត់', addStudent:'បន្ថែមសិស្ស', addClass:'បន្ថែមថ្នាក់', name:'ឈ្មោះ', studentName:'ឈ្មោះសិស្ស', studentId:'ID សិស្ស', gradeLevel:'កម្រិត', classId:'ID ថ្នាក់', subject:'មុខវិជ្ជា', teacherId:'ID គ្រូ', markAttendance:'កត់ត្រាវត្តមាន', status:'ស្ថានភាព', classLabel:'ថ្នាក់', studentLabel:'សិស្ស', scorePercent:'ពិន្ទុ %', term:'រយៈពេល', submitGrade:'ដាក់ពិន្ទុ', openPortal:'បើកផតថល', role:'តួនាទី', yourId:'ID របស់អ្នក', present:'មានវត្តមាន', absent:'អវត្តមាន', tardy:'យឺត', leave:'ច្បាប់', notPresent:'មិនទាន់មាន', markAllPresent:'សម្គាល់ថាអស់អ្នកមានវត្តមាន', noStudentsYet:'មិនទាន់មានសិស្ស។', noClassesYet:'មិនទាន់មានថ្នាក់។', noAttendanceYet:'មិនទាន់មានវត្តមាន។', noGradesYet:'មិនទាន់មានពិន្ទុ។', noRecords:'គ្មានកំណត់ត្រា។' },
 id: { ...base, changeLanguage:'Ubah bahasa', changeColors:'Ubah warna', language:'Bahasa', colors:'Warna', switchToLightMode:'Beralih ke mode terang', switchToDarkMode:'Beralih ke mode gelap', dashboard:'Dasbor', roster:'Daftar', classes:'Kelas', students:'Siswa', teachers:'Guru', grades:'Nilai', attendance:'Kehadiran', gradebook:'Buku nilai', portal:'Portal', messages:'Pesan', onboarding:'Orientasi', finance:'Keuangan', analytics:'Analitik', settings:'Pengaturan', addStudent:'Tambah siswa', addClass:'Tambah kelas', name:'Nama', studentName:'Nama siswa', studentId:'ID siswa', gradeLevel:'Tingkat', classId:'ID kelas', subject:'Mata pelajaran', teacherId:'ID guru', markAttendance:'Catat kehadiran', status:'Status', classLabel:'Kelas', studentLabel:'Siswa', scorePercent:'Nilai %', term:'Periode', submitGrade:'Kirim nilai', openPortal:'Buka portal', role:'Peran', yourId:'ID Anda', present:'Hadir', absent:'Tidak hadir', tardy:'Terlambat', leave:'Izin', notPresent:'Belum hadir', markAllPresent:'Tandai semua hadir', noStudentsYet:'Belum ada siswa.', noClassesYet:'Belum ada kelas.', noAttendanceYet:'Belum ada kehadiran.', noGradesYet:'Belum ada nilai.', noRecords:'Tidak ada catatan.' },
 ja: { ...base, changeLanguage:'言語を変更', changeColors:'色を変更', language:'言語', colors:'色', switchToLightMode:'ライトモードに切り替え', switchToDarkMode:'ダークモードに切り替え', dashboard:'ダッシュボード', roster:'名簿', classes:'クラス', students:'生徒', teachers:'教師', grades:'成績', attendance:'出席', gradebook:'成績簿', portal:'ポータル', messages:'メッセージ', onboarding:'オンボーディング', finance:'財務', analytics:'分析', settings:'設定', addStudent:'生徒を追加', addClass:'クラスを追加', name:'名前', studentName:'生徒名', studentId:'生徒 ID', gradeLevel:'学年', classId:'クラス ID', subject:'教科', teacherId:'教師 ID', markAttendance:'出席を記録', status:'状態', classLabel:'クラス', studentLabel:'生徒', scorePercent:'点数 %', term:'学期', submitGrade:'成績を提出', openPortal:'ポータルを開く', role:'役割', yourId:'あなたの ID', present:'出席', absent:'欠席', tardy:'遅刻', leave:'休暇', notPresent:'未出席', markAllPresent:'全員出席にする', noStudentsYet:'生徒はまだいません。', noClassesYet:'クラスはまだありません。', noAttendanceYet:'出席はまだありません。', noGradesYet:'成績はまだありません。', noRecords:'記録はありません。' },
 lo: { ...base, changeLanguage:'ປ່ຽນພາສາ', changeColors:'ປ່ຽນສີ', language:'ພາສາ', colors:'ສີ', switchToLightMode:'ປ່ຽນເປັນໂໝດສະຫວ່າງ', switchToDarkMode:'ປ່ຽນເປັນໂໝດມືດ', dashboard:'ແດຊ໌ບອດ', roster:'ລາຍຊື່', classes:'ຫ້ອງຮຽນ', students:'ນັກຮຽນ', teachers:'ຄູ', grades:'ຄະແນນ', attendance:'ການເຂົ້າຮຽນ', gradebook:'ປຶ້ມຄະແນນ', portal:'ພອດ', messages:'ຂໍ້ຄວາມ', onboarding:'ເລີ່ມຕົ້ນ', finance:'ການເງິນ', analytics:'ວິເຄາະ', settings:'ການຕັ້ງຄ່າ', addStudent:'ເພີ່ມນັກຮຽນ', addClass:'ເພີ່ມຫ້ອງຮຽນ', name:'ຊື່', studentName:'ຊື່ນັກຮຽນ', studentId:'ID ນັກຮຽນ', gradeLevel:'ລະດັບ', classId:'ID ຫ້ອງຮຽນ', subject:'ວິຊາ', teacherId:'ID ຄູ', markAttendance:'ບັນທຶກການເຂົ້າຮຽນ', status:'ສະຖານະ', classLabel:'ຫ້ອງຮຽນ', studentLabel:'ນັກຮຽນ', scorePercent:'ຄະແນນ %', term:'ບໍລົມ', submitGrade:'ສົ່ງຄະແນນ', openPortal:'ເປີດພອດ', role:'ບົດບາດ', yourId:'ID ຂອງທ່ານ', present:'ມາ', absent:'ຂາດ', tardy:'ຊ້າ', leave:'ລາ', notPresent:'ຍັງບໍ່ມາ', markAllPresent:'ໝາຍວ່າທຸກຄົນມາ', noStudentsYet:'ຍັງບໍ່ມີນັກຮຽນ.', noClassesYet:'ຍັງບໍ່ມີຫ້ອງຮຽນ.', noAttendanceYet:'ຍັງບໍ່ມີການເຂົ້າຮຽນ.', noGradesYet:'ຍັງບໍ່ມີຄະແນນ.', noRecords:'ບໍ່ມີບັນທຶກ.' },
};

let currentLang = 'en';
function langDef() { return LANGS.find((l) => l.id === currentLang) || LANGS[0]; }
export function t(key) { return (strings[currentLang]?.[key]) || base[key] || key; }
export function setLang(lang) {
 currentLang = LANGS.some((l) => l.id === lang) ? lang : 'en';
 rootLang(); writePref(); applyTranslations(); return currentLang;
}
export function restoreLang() {
 let saved = null; try { saved = localStorage.getItem(STORE_KEY); } catch { /* storage unavailable */ }
 currentLang = LANGS.some((l) => l.id === saved) ? saved : 'en'; rootLang(); applyTranslations(); return currentLang;
}
function rootLang() { document.documentElement.lang = currentLang; }
function writePref() { try { localStorage.setItem(STORE_KEY, currentLang); } catch { /* preference remains in-memory */ } }

const originalText = new WeakMap();
const originalAttrs = new WeakMap();
const TRANSLATABLE_ATTRS = ['aria-label', 'title', 'placeholder'];
function phraseTables(lang = currentLang) {
 const table = {}; const source = strings[lang] || base;
 for (const [key, english] of Object.entries(base)) table[english] = source[key] || english;
 return table;
}
function translatePhrase(original, lang = currentLang) { return phraseTables(lang)[original.trim()] || original; }
function preserveWhitespace(original, translated) {
 const leading = original.match(/^\s*/)?.[0] || ''; const trailing = original.match(/\s*$/)?.[0] || '';
 return leading + translated + trailing;
}
function translateTextValue(value, lang = currentLang) { const original = value || ''; return preserveWhitespace(original, translatePhrase(original, lang)); }
function shouldSkip(node) { return node.parentElement?.closest('[data-i18n-skip], script, style, code, pre, .user-data') || false; }

export function applyTranslations(rootNode = document.body, lang = currentLang) {
 if (!rootNode) return;
 const walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT);
 let node; const texts = []; while ((node = walker.nextNode())) texts.push(node);
 for (const textNode of texts) {
  if (shouldSkip(textNode)) continue;
  const current = textNode.nodeValue || ''; if (!current.trim()) continue;
  if (!originalText.has(textNode)) originalText.set(textNode, current);
  const original = originalText.get(textNode); const translated = translateTextValue(original, lang); if (translated !== current) textNode.nodeValue = translated;
 }
 const elements = rootNode.querySelectorAll ? [rootNode, ...rootNode.querySelectorAll('*')] : [rootNode];
 for (const el of elements) {
  if (!el || el.nodeType !== 1) continue; let attrs = originalAttrs.get(el); if (!attrs) { attrs = {}; originalAttrs.set(el, attrs); }
  for (const attr of TRANSLATABLE_ATTRS) {
   if (!el.hasAttribute?.(attr)) continue; if (attrs[attr] == null) attrs[attr] = el.getAttribute(attr) || '';
   const original = attrs[attr]; const translated = translatePhrase(original, lang); if (translated !== original && el.getAttribute(attr) !== translated) el.setAttribute(attr, translated);
  }
 }
}
