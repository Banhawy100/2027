export type AttendanceChar = '_' | 'H' | 'A' | 'E' | 'G' | 'M' | 'F' | 'R' | 'P' | 'I' | 'B' | 'N';

export interface StatusMeta {
  code: AttendanceChar;
  arabicChar: string;
  label: string;
  shortLabel: string;
  cellBg: string;
  cellText: string;
  cellBorder: string;
  btnBg: string;
}

export const SUPPORTED_YEARS = [2024, 2025, 2026, 2027] as const;
export const MIN_SUPPORTED_YEAR = 1000;
export const MAX_SUPPORTED_YEAR = 9999;
export type SupportedYear = number;
export const DEFAULT_YEAR: SupportedYear = 2027;
export const TARGET_YEAR = 2027;
export const MONTHLY_LEAVE_ALERT_LIMIT = 3;

export function isValidYear(year: number): boolean {
  return (
    Number.isInteger(year) &&
    year >= MIN_SUPPORTED_YEAR &&
    year <= MAX_SUPPORTED_YEAR
  );
}

export const STATUS_LIST: StatusMeta[] = [
  {
    code: 'H',
    arabicChar: 'ح',
    label: 'حضور',
    shortLabel: 'حضور',
    cellBg: 'bg-emerald-50 dark:bg-emerald-950/70',
    cellText: 'text-emerald-800 dark:text-emerald-300',
    cellBorder: 'border-emerald-200 dark:border-emerald-800/80',
    btnBg: 'bg-emerald-600 text-white hover:bg-emerald-700',
  },
  {
    code: 'A',
    arabicChar: 'أ',
    label: 'اعتيادى',
    shortLabel: 'اعتيادي',
    cellBg: 'bg-sky-50 dark:bg-sky-950/70',
    cellText: 'text-sky-800 dark:text-sky-300',
    cellBorder: 'border-sky-200 dark:border-sky-800/80',
    btnBg: 'bg-sky-600 text-white hover:bg-sky-700',
  },
  {
    code: 'E',
    arabicChar: 'ع',
    label: 'عارضة',
    shortLabel: 'عارضة',
    cellBg: 'bg-amber-50 dark:bg-amber-950/70',
    cellText: 'text-amber-900 dark:text-amber-300',
    cellBorder: 'border-amber-200 dark:border-amber-800/80',
    btnBg: 'bg-amber-600 text-white hover:bg-amber-700',
  },
  {
    code: 'G',
    arabicChar: 'غ',
    label: 'غياب',
    shortLabel: 'غياب',
    cellBg: 'bg-rose-50 dark:bg-rose-950/70',
    cellText: 'text-rose-800 dark:text-rose-300',
    cellBorder: 'border-rose-200 dark:border-rose-800/80',
    btnBg: 'bg-rose-600 text-white hover:bg-rose-700',
  },
  {
    code: 'M',
    arabicChar: 'م',
    label: 'مأمورية',
    shortLabel: 'مأمورية',
    cellBg: 'bg-indigo-50 dark:bg-indigo-950/70',
    cellText: 'text-indigo-800 dark:text-indigo-300',
    cellBorder: 'border-indigo-200 dark:border-indigo-800/80',
    btnBg: 'bg-indigo-600 text-white hover:bg-indigo-700',
  },
  {
    code: 'F',
    arabicChar: 'ج',
    label: 'جمعه',
    shortLabel: 'جمعة',
    cellBg: 'bg-slate-200/80 dark:bg-slate-800',
    cellText: 'text-slate-700 dark:text-slate-300',
    cellBorder: 'border-slate-300 dark:border-slate-700',
    btnBg: 'bg-slate-600 text-white hover:bg-slate-700',
  },
  {
    code: 'R',
    arabicChar: 'ر',
    label: 'إجازة رسمية',
    shortLabel: 'رسمية',
    cellBg: 'bg-teal-50 dark:bg-teal-950/70',
    cellText: 'text-teal-800 dark:text-teal-300',
    cellBorder: 'border-teal-200 dark:border-teal-800/80',
    btnBg: 'bg-teal-600 text-white hover:bg-teal-700',
  },
  {
    code: 'P',
    arabicChar: 'PG',
    label: 'إجازة مجمعة',
    shortLabel: 'مجمعة',
    cellBg: 'bg-violet-50 dark:bg-violet-950/70',
    cellText: 'text-violet-800 dark:text-violet-300',
    cellBorder: 'border-violet-200 dark:border-violet-800/80',
    btnBg: 'bg-violet-700 text-white hover:bg-violet-800',
  },
  {
    code: 'I',
    arabicChar: 'ص',
    label: 'إصابة عمل',
    shortLabel: 'إصابة',
    cellBg: 'bg-orange-50 dark:bg-orange-950/70',
    cellText: 'text-orange-800 dark:text-orange-300',
    cellBorder: 'border-orange-200 dark:border-orange-800/80',
    btnBg: 'bg-orange-600 text-white hover:bg-orange-700',
  },
  {
    code: 'B',
    arabicChar: 'ب',
    label: 'بدل',
    shortLabel: 'بدل',
    cellBg: 'bg-cyan-50 dark:bg-cyan-950/70',
    cellText: 'text-cyan-800 dark:text-cyan-300',
    cellBorder: 'border-cyan-200 dark:border-cyan-800/80',
    btnBg: 'bg-cyan-600 text-white hover:bg-cyan-700',
  },
  {
    code: 'N',
    arabicChar: 'ن',
    label: 'نص يوم',
    shortLabel: 'نص يوم',
    cellBg: 'bg-fuchsia-50 dark:bg-fuchsia-950/70',
    cellText: 'text-fuchsia-800 dark:text-fuchsia-300',
    cellBorder: 'border-fuchsia-200 dark:border-fuchsia-800/80',
    btnBg: 'bg-fuchsia-600 text-white hover:bg-fuchsia-700',
  },
];

export const STATUS_BY_CODE: Record<AttendanceChar, StatusMeta | null> = {
  _: null,
  H: STATUS_LIST[0],
  A: STATUS_LIST[1],
  E: STATUS_LIST[2],
  G: STATUS_LIST[3],
  M: STATUS_LIST[4],
  F: STATUS_LIST[5],
  R: STATUS_LIST[6],
  P: STATUS_LIST[7],
  I: STATUS_LIST[8],
  B: STATUS_LIST[9],
  N: STATUS_LIST[10],
};

export const ARABIC_MONTHS: { month: number; name: string }[] = [
  { month: 1, name: 'يناير' },
  { month: 2, name: 'فبراير' },
  { month: 3, name: 'مارس' },
  { month: 4, name: 'أبريل' },
  { month: 5, name: 'مايو' },
  { month: 6, name: 'يونيو' },
  { month: 7, name: 'يوليو' },
  { month: 8, name: 'أغسطس' },
  { month: 9, name: 'سبتمبر' },
  { month: 10, name: 'أكتوبر' },
  { month: 11, name: 'نوفمبر' },
  { month: 12, name: 'ديسمبر' },
];

const ARABIC_WEEKDAYS = [
  'أحد',
  'إثنين',
  'ثلاثاء',
  'أربعاء',
  'خميس',
  'جمعة',
  'سبت',
];

export interface EmployeeRecord {
  code: string;
  order: number;
  name: string;
  annualBalance: number; // اعتيادي
  casualBalance: number; // عارضة
}

export const DEFAULT_EMPLOYEES: EmployeeRecord[] = [
  { code: 'emp01', order: 1, name: 'M.FAROUK', annualBalance: 21, casualBalance: 7 },
  { code: 'emp02', order: 2, name: 'A.BAYOUMI', annualBalance: 21, casualBalance: 7 },
  { code: 'emp03', order: 3, name: 'O.ZAYAN', annualBalance: 21, casualBalance: 7 },
  { code: 'emp04', order: 4, name: 'A.BAHGAT', annualBalance: 21, casualBalance: 7 },
  { code: 'emp05', order: 5, name: 'M.MAYHOB', annualBalance: 21, casualBalance: 7 },
  { code: 'emp06', order: 6, name: 'M.ABDELNABY', annualBalance: 21, casualBalance: 7 },
  { code: 'emp07', order: 7, name: 'A.ELKHATEEB', annualBalance: 21, casualBalance: 7 },
  { code: 'emp08', order: 8, name: 'H.ASHRAF', annualBalance: 21, casualBalance: 7 },
  { code: 'emp09', order: 9, name: 'W.SALAH', annualBalance: 21, casualBalance: 7 },
  { code: 'emp10', order: 10, name: 'O.ATYA', annualBalance: 21, casualBalance: 7 },
  { code: 'emp11', order: 11, name: 'M.ABDELFATAH', annualBalance: 21, casualBalance: 7 },
  { code: 'emp12', order: 12, name: 'M.RASHEDY', annualBalance: 21, casualBalance: 7 },
  { code: 'emp13', order: 13, name: 'M.RAGAB', annualBalance: 21, casualBalance: 7 },
  { code: 'emp14', order: 14, name: "B.RABEE'", annualBalance: 21, casualBalance: 7 },
  { code: 'emp15', order: 15, name: 'R.FARAG', annualBalance: 21, casualBalance: 7 },
];

export type MonthAttendanceMap = Record<string, string>;
export type YearAttendanceData = Record<number, MonthAttendanceMap>;
export type MultiYearAttendanceData = Record<number, YearAttendanceData>;

export interface StatusCounts {
  H: number; // حضور
  A: number; // اعتيادي
  E: number; // عارضة
  G: number; // غياب
  M: number; // مأمورية
  F: number; // جمعة
  R: number; // إجازة رسمية من الدولة (ر)
  P: number; // إجازة مجمعة من الشركة (PG)
  I: number; // إصابة عمل (ص)
  B: number; // بدل (ب)
  N: number; // نص يوم (ن)
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function getDaysInMonth2027(month: number): number {
  return getDaysInMonth(DEFAULT_YEAR, month);
}

export function getDayInfo(year: number, month: number, day: number) {
  const date = new Date(year, month - 1, day);
  const weekdayIndex = date.getDay();
  return {
    day,
    weekdayIndex,
    weekdayLabel: ARABIC_WEEKDAYS[weekdayIndex],
    isFriday: weekdayIndex === 5,
  };
}

export function getDayInfo2027(month: number, day: number) {
  return getDayInfo(DEFAULT_YEAR, month, day);
}

export function getEmployeeMonthDocId(
  empCode: string,
  month: number,
  year: number = DEFAULT_YEAR
): string {
  return `${empCode}_${year}_${String(month).padStart(2, '0')}`;
}

export function generateEmployeeCode(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `emp_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
}

export function createEmptyMonthMap(
  month: number,
  employees: EmployeeRecord[] = DEFAULT_EMPLOYEES,
  year: number = DEFAULT_YEAR
): MonthAttendanceMap {
  const days = getDaysInMonth(year, month);
  const blank = '_'.repeat(days);
  const map: MonthAttendanceMap = {};
  for (const emp of employees) {
    map[emp.code] = blank;
  }
  return map;
}

export function createInitialYearData(
  employees: EmployeeRecord[] = DEFAULT_EMPLOYEES,
  year: number = DEFAULT_YEAR
): YearAttendanceData {
  const data: YearAttendanceData = {};
  for (let m = 1; m <= 12; m++) {
    data[m] = createEmptyMonthMap(m, employees, year);
  }
  return data;
}

export function createInitialMultiYearData(
  employees: EmployeeRecord[] = DEFAULT_EMPLOYEES
): MultiYearAttendanceData {
  const data: MultiYearAttendanceData = {};
  for (const y of SUPPORTED_YEARS) {
    data[y] = createInitialYearData(employees, y);
  }
  return data;
}

export function normalizeDayString(raw: string | undefined, days: number): string {
  const clean = (raw ?? '').replace(/[^_HAEGMFRPIBN]/g, '');
  if (clean.length === days) return clean;
  if (clean.length > days) return clean.slice(0, days);
  return clean.padEnd(days, '_');
}

export function setCharAt(str: string, index: number, char: AttendanceChar): string {
  if (index < 0 || index >= str.length) return str;
  return str.slice(0, index) + char + str.slice(index + 1);
}

export function countStatuses(dayStr: string): StatusCounts {
  const counts: StatusCounts = { H: 0, A: 0, E: 0, G: 0, M: 0, F: 0, R: 0, P: 0, I: 0, B: 0, N: 0 };
  for (let i = 0; i < dayStr.length; i++) {
    const ch = dayStr[i] as AttendanceChar;
    if (ch !== '_' && ch in counts) {
      counts[ch]++;
    }
  }
  return counts;
}

export function sumCounts(a: StatusCounts, b: StatusCounts): StatusCounts {
  return {
    H: a.H + b.H,
    A: a.A + b.A,
    E: a.E + b.E,
    G: a.G + b.G,
    M: a.M + b.M,
    F: a.F + b.F,
    R: a.R + b.R,
    P: a.P + b.P,
    I: a.I + b.I,
    B: a.B + b.B,
    N: a.N + b.N,
  };
}

export function emptyCounts(): StatusCounts {
  return { H: 0, A: 0, E: 0, G: 0, M: 0, F: 0, R: 0, P: 0, I: 0, B: 0, N: 0 };
}
