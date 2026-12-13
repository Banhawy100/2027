import { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudCheck,
  Download,
  Eye,
  Lock,
  Moon,
  Printer,
  Sun,
} from 'lucide-react';
import { AnnualSummaryView } from './components/AnnualSummaryView';
import {
  AlertRuleMode,
  AttendanceGrid,
  getAlertMetricCount,
} from './components/AttendanceGrid';
import { BalancesView } from './components/BalancesView';
import { DatabaseControlView } from './components/DatabaseControlView';
import { EmployeeProfileView } from './components/EmployeeProfileView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InfiniteYearSelect } from './components/InfiniteYearSelect';
import { AccessMode, LockScreen } from './components/LockScreen';
import { NotificationsPanel } from './components/NotificationsPanel';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { useAttendanceStore } from './hooks/useAttendanceStore';
import {
  ARABIC_MONTHS,
  AttendanceChar,
  DEFAULT_YEAR,
  MONTHLY_LEAVE_ALERT_LIMIT,
  SupportedYear,
  countStatuses,
  createInitialYearData,
  getDaysInMonth,
  isValidYear,
  normalizeDayString,
} from './types/attendance';

type ActiveTab = 'monthly' | 'balances' | 'profile' | 'annual' | 'database';
type ThemeMode = 'light' | 'dark';
const THEME_STORAGE_KEY = 'quality_2027_theme_v1';
const YEAR_STORAGE_KEY = 'quality_2027_selected_year_v1';

function DashboardApp() {
  const {
    employees,
    multiYearData,
    employeePhotos,
    user,
    cloudLoading,
    cloudSyncing,
    authError,
    signInWithGoogle,
    signOutGoogle,
    updateAttendanceCell,
    batchUpdateMonth,
    updateEmployee,
    addEmployee,
    removeEmployee,
    setEmployeePhoto,
    removeEmployeePhoto,
    applyDefaultBalancesToAll,
    syncLocalDatabase,
    restoreLocalBackup,
    resetLocalDatabase,
  } = useAttendanceStore();

  const [accessMode, setAccessMode] = useState<AccessMode | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('monthly');
  const [selectedYear, setSelectedYear] = useState<SupportedYear>(() => {
    try {
      const raw = Number(localStorage.getItem(YEAR_STORAGE_KEY));
      if (isValidYear(raw)) {
        return raw;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_YEAR;
  });
  const [selectedMonth, setSelectedMonth] = useState<number>(1);
  const [selectedEmployeeCode, setSelectedEmployeeCode] = useState<string | null>(
    null
  );
  const [alertRule, setAlertRule] = useState<AlertRuleMode>('annual_casual');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage quota errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(YEAR_STORAGE_KEY, String(selectedYear));
    } catch {
      // ignore storage quota errors
    }
  }, [selectedYear]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const yearData = useMemo(
    () => multiYearData[selectedYear] || createInitialYearData(employees, selectedYear),
    [multiYearData, selectedYear, employees]
  );

  const isReadOnly = accessMode === 'viewer';

  const guardedUpdateCell = async (
    month: number,
    empCode: string,
    day: number,
    char: AttendanceChar
  ) => {
    if (isReadOnly) return;
    await updateAttendanceCell(selectedYear, month, empCode, day, char);
  };

  const guardedBatchUpdateMonth = async (
    month: number,
    mode: 'fill_fridays' | 'fill_present_empty' | 'clear_month'
  ) => {
    if (isReadOnly) return;
    await batchUpdateMonth(selectedYear, month, mode);
  };

  const guardedUpdateEmployee = async (
    empCode: string,
    patch: { name?: string; annualBalance?: number; casualBalance?: number }
  ) => {
    if (isReadOnly) return;
    await updateEmployee(empCode, patch);
  };

  const guardedAddEmployee = async (
    name: string,
    annualBalance: number,
    casualBalance: number
  ) => {
    if (isReadOnly) return null;
    return addEmployee(name, annualBalance, casualBalance);
  };

  const guardedRemoveEmployee = async (empCode: string) => {
    if (isReadOnly) return;
    await removeEmployee(empCode);
  };

  const guardedSetEmployeePhoto = (empCode: string, dataUrl: string) => {
    if (isReadOnly) return;
    setEmployeePhoto(empCode, dataUrl);
  };

  const guardedRemoveEmployeePhoto = (empCode: string) => {
    if (isReadOnly) return;
    removeEmployeePhoto(empCode);
  };

  const guardedApplyDefaults = async (
    annualBalance: number,
    casualBalance: number
  ) => {
    if (isReadOnly) return;
    await applyDefaultBalancesToAll(annualBalance, casualBalance);
  };

  const guardedSyncLocalDatabase = async () => {
    if (isReadOnly) return;
    await syncLocalDatabase();
  };

  const guardedRestoreLocalBackup = async (payload: {
    employees: unknown;
    multiYearData?: unknown;
    yearData?: unknown;
    employeePhotos?: unknown;
  }) => {
    if (isReadOnly) return false;
    return restoreLocalBackup(payload);
  };

  const guardedResetLocalDatabase = async () => {
    if (isReadOnly) return;
    await resetLocalDatabase();
  };

  const selectedMonthName =
    ARABIC_MONTHS.find((m) => m.month === selectedMonth)?.name || '';
  const daysInSelectedMonth = getDaysInMonth(selectedYear, selectedMonth);

  const monthKpis = useMemo(() => {
    let totalPresent = 0;
    let totalAnnual = 0;
    let totalCasual = 0;
    let totalAbsence = 0;
    let totalMissions = 0;
    let totalOfficial = 0;
    let totalCompanyPg = 0;
    let totalInjury = 0;
    let totalBadal = 0;
    let totalHalfDay = 0;
    let alertEmployees = 0;

    for (const emp of employees) {
      const str = normalizeDayString(
        yearData[selectedMonth]?.[emp.code],
        daysInSelectedMonth
      );
      const c = countStatuses(str);
      totalPresent += c.H;
      totalAnnual += c.A;
      totalCasual += c.E;
      totalAbsence += c.G;
      totalMissions += c.M;
      totalOfficial += c.R;
      totalCompanyPg += c.P;
      totalInjury += c.I;
      totalBadal += c.B;
      totalHalfDay += c.N;
      if (getAlertMetricCount(c, alertRule) >= MONTHLY_LEAVE_ALERT_LIMIT) {
        alertEmployees++;
      }
    }

    return {
      totalPresent,
      totalAnnual,
      totalCasual,
      totalAbsence,
      totalMissions,
      totalOfficial,
      totalCompanyPg,
      totalInjury,
      totalBadal,
      totalHalfDay,
      alertEmployees,
    };
  }, [employees, yearData, selectedMonth, daysInSelectedMonth, alertRule]);

  const handleOpenEmployeeProfile = (code: string) => {
    setSelectedEmployeeCode(code);
    setActiveTab('profile');
  };

  const handleExportMonthCsv = () => {
    const dayHeaders = Array.from(
      { length: daysInSelectedMonth },
      (_, i) => String(i + 1)
    );
    const headers = [
      '#',
      'الموظف',
      ...dayHeaders,
      'حضور (ح)',
      'اعتيادي (أ)',
      'عارضة (ع)',
      'غياب (غ)',
      'مأمورية (م)',
      'جمعة (ج)',
      'إجازة رسمية (ر)',
      'إجازة مجمعة (PG)',
      'إصابة عمل (ص)',
      'بدل (ب)',
      'نص يوم (ن)',
    ];

    const charToArabic = (ch: string) => {
      switch (ch) {
        case 'H':
          return 'ح';
        case 'A':
          return 'أ';
        case 'E':
          return 'ع';
        case 'G':
          return 'غ';
        case 'M':
          return 'م';
        case 'F':
          return 'ج';
        case 'R':
          return 'ر';
        case 'P':
          return 'PG';
        case 'I':
          return 'ص';
        case 'B':
          return 'ب';
        case 'N':
          return 'ن';
        default:
          return '';
      }
    };

    const lines = [
      headers.join(','),
      ...employees.map((emp, idx) => {
        const str = normalizeDayString(
          yearData[selectedMonth]?.[emp.code],
          daysInSelectedMonth
        );
        const c = countStatuses(str);
        const dayCells = str.split('').map((ch) => charToArabic(ch));
        return [
          idx + 1,
          `"${emp.name.replace(/"/g, '""')}"`,
          ...dayCells,
          c.H,
          c.A,
          c.E,
          c.G,
          c.M,
          c.F,
          c.R,
          c.P,
          c.I,
          c.B,
          c.N,
        ].join(',');
      }),
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Quality_Attendance_${selectedYear}_Month_${selectedMonth}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (accessMode === null) {
    return (
      <LockScreen
        onUnlock={(mode) => setAccessMode(mode)}
        user={user}
        authError={authError}
        onSignInGoogle={signInWithGoogle}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col overflow-x-hidden transition-colors"
    >
      {/* Responsive Top Bar: 3 zones on desktop, compact touch-friendly layout on Samsung A52 */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 lg:px-8 py-3 no-print">
        <div className="max-w-[1440px] mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-3 md:gap-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
                حضور وانصراف فريق الجودة
              </span>
              {isReadOnly && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                  <Eye className="w-3.5 h-3.5" />
                  <span>للعرض فقط</span>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setAccessMode(null)}
              className="md:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>قفل</span>
            </button>
          </div>

          <nav
            aria-label="الأقسام الرئيسية"
            className="flex items-center gap-5 sm:gap-6 text-xs sm:text-sm font-semibold overflow-x-auto pb-1 md:pb-0"
          >
            <button
              type="button"
              onClick={() => setActiveTab('monthly')}
              className={`py-2 md:py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'monthly'
                  ? 'border-slate-900 dark:border-slate-100 text-slate-900 dark:text-slate-100'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              سجل الحضور الشهري
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('balances')}
              className={`py-2 md:py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'balances'
                  ? 'border-slate-900 dark:border-slate-100 text-slate-900 dark:text-slate-100'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              إدارة الفريق والأرصدة
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`py-2 md:py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'profile'
                  ? 'border-slate-900 dark:border-slate-100 text-slate-900 dark:text-slate-100'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              ملف الموظف المنفصل
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('annual')}
              className={`py-2 md:py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'annual'
                  ? 'border-slate-900 dark:border-slate-100 text-slate-900 dark:text-slate-100'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              التقرير التراكمي
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('database')}
              className={`py-2 md:py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'database'
                  ? 'border-slate-900 dark:border-slate-100 text-slate-900 dark:text-slate-100'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              قاعدة البيانات
            </button>
          </nav>

          <div className="hidden md:block shrink-0">
            <button
              type="button"
              onClick={() => setAccessMode(null)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>تسجيل الخروج وقفل البرنامج</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 sm:gap-4 no-print">
          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            {activeTab !== 'database' && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="year-selector"
                  className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap"
                >
                  السنة:
                </label>
                <InfiniteYearSelect
                  id="year-selector"
                  value={selectedYear}
                  onChange={setSelectedYear}
                />
              </div>
            )}

            {activeTab === 'monthly' ? (
              <div className="flex items-center gap-2 flex-1 sm:flex-initial">
                <label
                  htmlFor="month-selector"
                  className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap"
                >
                  الشهر:
                </label>

                <div className="flex items-center gap-1 flex-1 sm:flex-initial">
                  <button
                    type="button"
                    aria-label="الشهر السابق"
                    disabled={selectedMonth <= 1}
                    onClick={() => setSelectedMonth((m) => Math.max(1, m - 1))}
                    className="p-2.5 sm:p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <select
                    id="month-selector"
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(Number(e.target.value))}
                    className="flex-1 sm:flex-initial px-3 py-2.5 sm:py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 cursor-pointer"
                  >
                    {ARABIC_MONTHS.map((m) => (
                      <option key={m.month} value={m.month}>
                        {m.name} {selectedYear} ({getDaysInMonth(selectedYear, m.month)} يوم)
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    aria-label="الشهر التالي"
                    disabled={selectedMonth >= 12}
                    onClick={() => setSelectedMonth((m) => Math.min(12, m + 1))}
                    className="p-2.5 sm:p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                {activeTab === 'balances' &&
                  (isReadOnly
                    ? `استعراض أعضاء الفريق والأرصدة الكلية لعام ${selectedYear} (للعرض فقط)`
                    : `إضافة وحذف الموظفين وإدارة الأرصدة الكلية لعام ${selectedYear}`)}
                {activeTab === 'profile' &&
                  `عرض ملف وأرصدة كل موظف في قائمة منفصلة لعام ${selectedYear}`}
                {activeTab === 'annual' &&
                  `الملخص التراكمي السنوي لفريق الجودة ${selectedYear}`}
                {activeTab === 'database' &&
                  'التحكم في قاعدة البيانات المحلية (IndexedDB · 1 GB)'}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-start sm:justify-end">
            <PWAInstallButton />

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'تفعيل الوضع النهاري' : 'تفعيل الوضع الليلي'}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span>نهاري</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-slate-600" />
                  <span>ليلي</span>
                </>
              )}
            </button>

            {activeTab === 'monthly' && (
              <>
                <button
                  type="button"
                  onClick={handleExportMonthCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تصدير {selectedMonthName}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة</span>
                </button>
              </>
            )}

            {user ? (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
                <CloudCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="font-medium truncate max-w-[140px] sm:max-w-[180px]">
                  {cloudLoading || cloudSyncing
                    ? 'جاري المزامنة...'
                    : user.email}
                </span>
                <button
                  type="button"
                  onClick={() => void signOutGoogle()}
                  className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 underline hover:no-underline mr-1 cursor-pointer"
                >
                  فصل
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-xs font-semibold text-blue-800 dark:text-blue-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>مزامنة Google</span>
              </button>
            )}
          </div>
        </div>

        {activeTab === 'monthly' && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 no-print">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4">
                <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
                  الحضور المسجل ({selectedMonthName})
                </div>
                <div className="mt-1.5 font-mono-num text-xl sm:text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
                  {monthKpis.totalPresent}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4">
                <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
                  اعتيادي / عارضة
                </div>
                <div className="mt-1.5 font-mono-num text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                  <span>{monthKpis.totalAnnual}</span>
                  <span className="text-slate-300 dark:text-slate-600 mx-1 text-base">/</span>
                  <span className="text-amber-700 dark:text-amber-400">{monthKpis.totalCasual}</span>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4">
                <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
                  غياب · رسمية · مجمعة · إصابة · بدل · نص
                </div>
                <div className="mt-1.5 font-mono-num text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100 flex flex-wrap items-center">
                  <span className="text-rose-700 dark:text-rose-400">{monthKpis.totalAbsence}</span>
                  <span className="text-slate-300 dark:text-slate-600 mx-1 text-sm">·</span>
                  <span className="text-teal-700 dark:text-teal-400">{monthKpis.totalOfficial}</span>
                  <span className="text-slate-300 dark:text-slate-600 mx-1 text-sm">·</span>
                  <span className="text-violet-700 dark:text-violet-400">
                    {monthKpis.totalCompanyPg}
                  </span>
                  <span className="text-slate-300 dark:text-slate-600 mx-1 text-sm">·</span>
                  <span className="text-orange-700 dark:text-orange-400">
                    {monthKpis.totalInjury}
                  </span>
                  <span className="text-slate-300 dark:text-slate-600 mx-1 text-sm">·</span>
                  <span className="text-cyan-700 dark:text-cyan-400">
                    {monthKpis.totalBadal}
                  </span>
                  <span className="text-slate-300 dark:text-slate-600 mx-1 text-sm">·</span>
                  <span className="text-fuchsia-700 dark:text-fuchsia-400">
                    {monthKpis.totalHalfDay}
                  </span>
                </div>
              </div>

              <div
                className={`border rounded-xl p-3.5 sm:p-4 ${
                  monthKpis.alertEmployees > 0
                    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300">
                    تنبيهات الحد الأقصى (3+)
                  </span>
                  <BellRing
                    className={`w-4 h-4 shrink-0 ${
                      monthKpis.alertEmployees > 0
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                </div>
                <div
                  className={`mt-1.5 font-mono-num text-xl sm:text-2xl font-extrabold ${
                    monthKpis.alertEmployees > 0
                      ? 'text-amber-900 dark:text-amber-300'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {monthKpis.alertEmployees}
                </div>
              </div>
            </div>

            <AttendanceGrid
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              employees={employees}
              yearData={yearData}
              alertRule={alertRule}
              isReadOnly={isReadOnly}
              onUpdateCell={guardedUpdateCell}
              onBatchUpdateMonth={guardedBatchUpdateMonth}
              onAddEmployee={guardedAddEmployee}
              onSelectEmployee={handleOpenEmployeeProfile}
            />

            <NotificationsPanel
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              employees={employees}
              yearData={yearData}
              alertRule={alertRule}
              onChangeAlertRule={setAlertRule}
            />
          </>
        )}

        {activeTab === 'balances' && (
          <BalancesView
            selectedYear={selectedYear}
            employees={employees}
            yearData={yearData}
            isReadOnly={isReadOnly}
            onUpdateEmployee={guardedUpdateEmployee}
            onAddEmployee={guardedAddEmployee}
            onRemoveEmployee={guardedRemoveEmployee}
            onSelectEmployee={handleOpenEmployeeProfile}
            onApplyDefaultToAll={guardedApplyDefaults}
          />
        )}

        {activeTab === 'profile' && (
          <EmployeeProfileView
            selectedYear={selectedYear}
            employees={employees}
            yearData={yearData}
            employeePhotos={employeePhotos}
            selectedEmployeeCode={selectedEmployeeCode}
            isReadOnly={isReadOnly}
            onSelectEmployee={setSelectedEmployeeCode}
            onUpdateEmployee={guardedUpdateEmployee}
            onAddEmployee={guardedAddEmployee}
            onRemoveEmployee={guardedRemoveEmployee}
            onSetEmployeePhoto={guardedSetEmployeePhoto}
            onRemoveEmployeePhoto={guardedRemoveEmployeePhoto}
            onJumpToMonth={(m) => {
              setSelectedMonth(m);
              setActiveTab('monthly');
            }}
          />
        )}

        {activeTab === 'annual' && (
          <AnnualSummaryView
            selectedYear={selectedYear}
            employees={employees}
            yearData={yearData}
            initialThroughMonth={selectedMonth}
          />
        )}

        {activeTab === 'database' && (
          <DatabaseControlView
            employees={employees}
            multiYearData={multiYearData}
            employeePhotos={employeePhotos}
            isReadOnly={isReadOnly}
            onSyncLocalDatabase={guardedSyncLocalDatabase}
            onRestoreBackup={guardedRestoreLocalBackup}
            onResetLocalDatabase={guardedResetLocalDatabase}
          />
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DashboardApp />
      <OfflineIndicator />
    </ErrorBoundary>
  );
}
