import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  Check,
  Eraser,
  Eye,
  Paintbrush,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  ARABIC_MONTHS,
  AttendanceChar,
  EmployeeRecord,
  MONTHLY_LEAVE_ALERT_LIMIT,
  STATUS_BY_CODE,
  STATUS_LIST,
  StatusCounts,
  YearAttendanceData,
  countStatuses,
  emptyCounts,
  getDayInfo,
  getDaysInMonth,
  normalizeDayString,
  sumCounts,
} from '../types/attendance';

export type TotalsDisplayMode = 'both' | 'month' | 'cumulative';
export type AlertRuleMode = 'annual_casual' | 'all_leaves_absence' | 'annual_only';

interface AttendanceGridProps {
  selectedYear: number;
  selectedMonth: number;
  employees: EmployeeRecord[];
  yearData: YearAttendanceData;
  alertRule: AlertRuleMode;
  isReadOnly?: boolean;
  onUpdateCell: (
    month: number,
    empCode: string,
    day: number,
    char: AttendanceChar
  ) => Promise<void>;
  onBatchUpdateMonth: (
    month: number,
    mode: 'fill_fridays' | 'fill_present_empty' | 'clear_month'
  ) => Promise<void>;
  onAddEmployee: (
    name: string,
    annualBalance: number,
    casualBalance: number
  ) => Promise<EmployeeRecord | null>;
  onSelectEmployee: (code: string) => void;
}

interface ActivePopover {
  empCode: string;
  empName: string;
  day: number;
  top: number;
  left: number;
}

export function getAlertMetricCount(
  counts: StatusCounts,
  rule: AlertRuleMode
): number {
  if (rule === 'annual_only') return counts.A;
  if (rule === 'all_leaves_absence') return counts.A + counts.E + counts.G;
  return counts.A + counts.E;
}

export const AttendanceGrid: React.FC<AttendanceGridProps> = ({
  selectedYear,
  selectedMonth,
  employees,
  yearData,
  alertRule,
  isReadOnly = false,
  onUpdateCell,
  onBatchUpdateMonth,
  onAddEmployee,
  onSelectEmployee,
}) => {
  const [activeBrush, setActiveBrush] = useState<AttendanceChar | null>(null);
  const [totalsMode, setTotalsMode] = useState<TotalsDisplayMode>('both');
  const [popover, setPopover] = useState<ActivePopover | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [newEmpName, setNewEmpName] = useState('');
  const [newEmpAnnual, setNewEmpAnnual] = useState('21');
  const [newEmpCasual, setNewEmpCasual] = useState('7');

  const popoverRef = useRef<HTMLDivElement | null>(null);

  const daysInMonth = useMemo(
    () => getDaysInMonth(selectedYear, selectedMonth),
    [selectedYear, selectedMonth]
  );

  const monthName =
    ARABIC_MONTHS.find((m) => m.month === selectedMonth)?.name || '';

  const daysMeta = useMemo(
    () =>
      Array.from({ length: daysInMonth }, (_, i) =>
        getDayInfo(selectedYear, selectedMonth, i + 1)
      ),
    [selectedYear, selectedMonth, daysInMonth]
  );

  useEffect(() => {
    setPopover(null);
    setConfirmClear(false);
  }, [selectedYear, selectedMonth]);

  useEffect(() => {
    if (!popover) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setPopover(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopover(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [popover]);

  const employeeStats = useMemo(() => {
    const result: Record<
      string,
      {
        monthCounts: StatusCounts;
        cumulativeCounts: StatusCounts;
        fullYearCounts: StatusCounts;
      }
    > = {};

    for (const emp of employees) {
      let cumulative = emptyCounts();
      let fullYear = emptyCounts();
      let currentMonth = emptyCounts();

      for (let m = 1; m <= 12; m++) {
        const dCount = getDaysInMonth(selectedYear, m);
        const raw = normalizeDayString(yearData[m]?.[emp.code], dCount);
        const c = countStatuses(raw);
        if (m === selectedMonth) {
          currentMonth = c;
        }
        if (m <= selectedMonth) {
          cumulative = sumCounts(cumulative, c);
        }
        fullYear = sumCounts(fullYear, c);
      }

      result[emp.code] = {
        monthCounts: currentMonth,
        cumulativeCounts: cumulative,
        fullYearCounts: fullYear,
      };
    }

    return result;
  }, [employees, yearData, selectedYear, selectedMonth]);

  const handleCellClick = (
    e: React.MouseEvent<HTMLButtonElement>,
    emp: EmployeeRecord,
    day: number
  ) => {
    if (isReadOnly) return;

    if (activeBrush !== null) {
      void onUpdateCell(selectedMonth, emp.code, day, activeBrush);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const popWidth = Math.min(272, window.innerWidth - 24);
    const popHeight = 310;
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;

    let left = rect.left + rect.width / 2 - popWidth / 2;
    if (left < 12) left = 12;
    if (left + popWidth > viewportW - 12) left = viewportW - popWidth - 12;

    let top = rect.bottom + 6;
    if (top + popHeight > viewportH - 12) {
      top = Math.max(12, rect.top - popHeight - 6);
    }

    setPopover({
      empCode: emp.code,
      empName: emp.name,
      day,
      top,
      left,
    });
  };

  const handleQuickAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    const clean = newEmpName.trim();
    if (!clean) return;
    await onAddEmployee(
      clean,
      Number(newEmpAnnual) || 0,
      Number(newEmpCasual) || 0
    );
    setNewEmpName('');
    setNewEmpAnnual('21');
    setNewEmpCasual('7');
    setShowQuickAdd(false);
  };

  return (
    <div className="space-y-4">
      {/* Grid Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 flex flex-col gap-3.5 sm:gap-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {isReadOnly ? (
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
              <Eye className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>
                وضع العرض فقط — يمكنك تصفح الحضور والأرصدة وفتح ملف كل موظف دون تعديل البيانات.
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 ml-1">
                <Paintbrush className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>أداة التسجيل:</span>
              </span>

              <button
                type="button"
                onClick={() => setActiveBrush(null)}
                className={`px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeBrush === null
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                قائمة اختيار
              </button>

              {STATUS_LIST.map((st) => {
                const isSelected = activeBrush === st.code;
                return (
                  <button
                    key={st.code}
                    type="button"
                    onClick={() =>
                      setActiveBrush(isSelected ? null : st.code)
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? `${st.btnBg} border-transparent`
                        : `${st.cellBg} ${st.cellText} ${st.cellBorder} hover:opacity-90`
                    }`}
                  >
                    <span className="font-bold">{st.arabicChar}</span>
                    <span>{st.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() =>
                  setActiveBrush(activeBrush === '_' ? null : '_')
                }
                className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeBrush === '_'
                    ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 border-slate-800 dark:border-slate-200'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>مسح خانة</span>
              </button>
            </div>
          )}

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setTotalsMode('both')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                totalsMode === 'both'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              الشهر + التراكمي
            </button>
            <button
              type="button"
              onClick={() => setTotalsMode('month')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                totalsMode === 'month'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              الشهر فقط
            </button>
            <button
              type="button"
              onClick={() => setTotalsMode('cumulative')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                totalsMode === 'cumulative'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              التراكمي فقط
            </button>
          </div>
        </div>

        {/* Utility Row + Quick Add Employee Button (Admin only) */}
        {!isReadOnly && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {activeBrush === null ? (
                  <span>
                    انقر على أي يوم لتسجيل الحالة، أو انقر على اسم أي موظف لعرض ملفه وأرصدته منفرداً.
                  </span>
                ) : (
                  <span className="font-semibold text-blue-700 dark:text-blue-400">
                    وضع التسجيل السريع مفعّل:{' '}
                    {activeBrush === '_'
                      ? 'مسح الخانات'
                      : `${STATUS_BY_CODE[activeBrush]?.label} (${STATUS_BY_CODE[activeBrush]?.arabicChar})`}
                    {' — انقر على أي خانة للتطبيق فوراً.'}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowQuickAdd((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>إضافة موظف جديد</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void onBatchUpdateMonth(selectedMonth, 'fill_fridays')
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CalendarCheck2 className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                  <span>تعبئة أيام الجمعة (ج)</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void onBatchUpdateMonth(selectedMonth, 'fill_present_empty')
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-xs font-semibold text-emerald-800 dark:text-emerald-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  <span>تعبئة الفارغ كحضور (ح)</span>
                </button>

                {!confirmClear ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/80 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold text-rose-700 dark:text-rose-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>تفريغ الشهر</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        void onBatchUpdateMonth(selectedMonth, 'clear_month');
                        setConfirmClear(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      تأكيد مسح {monthName}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Inline Quick-Add Employee Panel */}
            {showQuickAdd && (
              <form
                onSubmit={(e) => void handleQuickAddSubmit(e)}
                className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-end gap-3 bg-slate-50/70 dark:bg-slate-950/70 p-3 rounded-lg"
              >
                <div className="flex-1 min-w-[200px]">
                  <label
                    htmlFor="quick-emp-name"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    اسم الموظف الجديد
                  </label>
                  <input
                    id="quick-emp-name"
                    type="text"
                    required
                    maxLength={60}
                    value={newEmpName}
                    onChange={(e) => setNewEmpName(e.target.value)}
                    placeholder="مثال: K.HASSAN"
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="quick-emp-annual"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    رصيد اعتيادي
                  </label>
                  <input
                    id="quick-emp-annual"
                    type="number"
                    min={0}
                    max={365}
                    value={newEmpAnnual}
                    onChange={(e) => setNewEmpAnnual(e.target.value)}
                    className="w-24 px-3 py-2 text-xs font-mono-num bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="quick-emp-casual"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    رصيد عارضة
                  </label>
                  <input
                    id="quick-emp-casual"
                    type="number"
                    min={0}
                    max={365}
                    value={newEmpCasual}
                    onChange={(e) => setNewEmpCasual(e.target.value)}
                    className="w-24 px-3 py-2 text-xs font-mono-num bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    إضافة للجدول تلقائياً
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowQuickAdd(false)}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>

      {/* Main Monthly Spreadsheet Grid */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <span>سجل شهر {monthName} {selectedYear}</span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
              ·
            </span>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 tabular-nums">
              {daysInMonth} يوماً
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
              ·
            </span>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 tabular-nums">
              {employees.length} موظف
            </span>
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400">
            {totalsMode === 'both' &&
              'الأعمدة الختامية تعرض: [الشهر] / [التراكمي من يناير حتى ' +
                monthName +
                ']'}
            {totalsMode === 'month' && `الأعمدة الختامية تعرض إجمالي ${monthName} فقط`}
            {totalsMode === 'cumulative' &&
              `الأعمدة الختامية تعرض الإجمالي التراكمي من يناير حتى ${monthName} ${selectedYear}`}
          </div>
        </div>

        {employees.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              لا يوجد موظفون في الجدول حالياً.
            </p>
            {!isReadOnly && (
              <button
                type="button"
                onClick={() => setShowQuickAdd(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>إضافة موظف جديد</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto ledger-scroll print-full">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 dark:bg-slate-950 text-white">
                  <th
                    scope="col"
                    className="sticky right-0 z-20 bg-slate-900 dark:bg-slate-950 border-l border-slate-700 dark:border-slate-800 px-2 sm:px-3 py-2.5 text-right font-semibold min-w-[116px] max-w-[132px] sm:min-w-[178px] sm:max-w-none"
                  >
                    الموظف
                  </th>

                  {daysMeta.map((d) => (
                    <th
                      key={d.day}
                      scope="col"
                      title={`${d.weekdayLabel} ${d.day} ${monthName} ${selectedYear}`}
                      className={`border-l border-slate-700/80 px-0.5 sm:px-1 py-1.5 text-center min-w-[38px] sm:min-w-[34px] select-none ${
                        d.isFriday ? 'bg-slate-800 text-amber-200' : ''
                      }`}
                    >
                      <div className="font-mono-num text-xs font-semibold leading-tight">
                        {d.day}
                      </div>
                      <div className="text-[10px] font-normal opacity-80 leading-tight mt-0.5">
                        {d.weekdayLabel.slice(0, 3)}
                      </div>
                    </th>
                  ))}

                  {STATUS_LIST.map((st) => (
                    <th
                      key={st.code}
                      scope="col"
                      className="border-l border-slate-700 bg-slate-800 px-2 py-2 text-center font-semibold min-w-[60px]"
                    >
                      <div className="leading-tight">{st.label}</div>
                      <div className="text-[10px] font-normal text-slate-300 mt-0.5">
                        ({st.arabicChar})
                      </div>
                    </th>
                  ))}

                  <th
                    scope="col"
                    className="border-l border-slate-700 bg-slate-950 px-2 py-2 text-center font-semibold min-w-[66px]"
                  >
                    <div className="leading-tight">متبقي</div>
                    <div className="text-[10px] font-normal text-sky-300 mt-0.5">
                      اعتيادي
                    </div>
                  </th>
                  <th
                    scope="col"
                    className="bg-slate-950 px-2 py-2 text-center font-semibold min-w-[66px]"
                  >
                    <div className="leading-tight">متبقي</div>
                    <div className="text-[10px] font-normal text-amber-300 mt-0.5">
                      عارضة
                    </div>
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {employees.map((emp, rowIdx) => {
                  const dayStr = normalizeDayString(
                    yearData[selectedMonth]?.[emp.code],
                    daysInMonth
                  );
                  const stats = employeeStats[emp.code];
                  const mCounts = stats.monthCounts;
                  const cCounts = stats.cumulativeCounts;
                  const yCounts = stats.fullYearCounts;

                  const leaveCountThisMonth = getAlertMetricCount(
                    mCounts,
                    alertRule
                  );
                  const reachedMonthlyLimit =
                    leaveCountThisMonth >= MONTHLY_LEAVE_ALERT_LIMIT;

                  const remainingAnnual = emp.annualBalance - yCounts.A;
                  const remainingCasual = emp.casualBalance - yCounts.E;

                  return (
                    <tr
                      key={emp.code}
                      className={`transition-colors ${
                        reachedMonthlyLimit
                          ? 'bg-amber-50/40 dark:bg-amber-950/25 hover:bg-amber-50/70 dark:hover:bg-amber-950/40'
                          : rowIdx % 2 === 0
                          ? 'bg-white dark:bg-slate-900 hover:bg-slate-50/80 dark:hover:bg-slate-800/60'
                          : 'bg-slate-50/30 dark:bg-slate-900/60 hover:bg-slate-50/80 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      {/* Sticky Clickable Employee Name */}
                      <th
                        scope="row"
                        className={`sticky right-0 z-10 border-l border-slate-200 dark:border-slate-800 px-2 sm:px-3 py-2 text-right font-semibold max-w-[132px] sm:max-w-none ${
                          reachedMonthlyLimit
                            ? 'bg-amber-50 dark:bg-amber-950/70 text-slate-900 dark:text-amber-100'
                            : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectEmployee(emp.code)}
                            title={`عرض ملف وأرصدة ${emp.name} منفرداً`}
                            className="flex items-center gap-2 min-w-0 text-right hover:text-blue-700 dark:hover:text-blue-400 transition-colors cursor-pointer"
                          >
                            <span className="font-mono-num text-[11px] text-slate-400 dark:text-slate-500 w-4 shrink-0">
                              {rowIdx + 1}
                            </span>
                            <span
                              dir="ltr"
                              className="font-mono-num text-xs font-semibold tracking-tight truncate underline decoration-slate-300 dark:decoration-slate-600 underline-offset-4 hover:decoration-blue-600 dark:hover:decoration-blue-400"
                            >
                              {emp.name}
                            </span>
                          </button>
                          {reachedMonthlyLimit && (
                            <span
                              title={`وصل للحد الأقصى (${leaveCountThisMonth} أيام)`}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 dark:text-amber-300 shrink-0"
                            >
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                              <span>{leaveCountThisMonth}</span>
                            </span>
                          )}
                        </div>
                      </th>

                      {daysMeta.map((d) => {
                        const char = dayStr[d.day - 1] as AttendanceChar;
                        const meta = STATUS_BY_CODE[char];
                        const isActiveCell =
                          popover?.empCode === emp.code && popover?.day === d.day;

                        return (
                          <td
                            key={d.day}
                            className={`border-l border-slate-200 dark:border-slate-800 p-0.5 text-center ${
                              d.isFriday && !meta ? 'bg-slate-100/70 dark:bg-slate-800/60' : ''
                            }`}
                          >
                            <button
                              type="button"
                              disabled={isReadOnly}
                              onClick={(e) => handleCellClick(e, emp, d.day)}
                              aria-label={`${emp.name} يوم ${d.day} ${monthName}: ${
                                meta ? meta.label : 'غير مسجل'
                              }`}
                              className={`w-full h-10 sm:h-8 rounded-[5px] flex items-center justify-center text-[11px] sm:text-xs font-bold transition-colors ${
                                isReadOnly ? 'cursor-default' : 'cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400'
                              } ${
                                meta
                                  ? `${meta.cellBg} ${meta.cellText} border ${meta.cellBorder}`
                                  : isReadOnly
                                  ? 'text-slate-300 dark:text-slate-600'
                                  : 'text-slate-300 dark:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-500 dark:hover:text-slate-300'
                              } ${
                                isActiveCell
                                  ? 'ring-2 ring-blue-600 dark:ring-blue-400 ring-offset-1 dark:ring-offset-slate-900'
                                  : ''
                              }`}
                            >
                              {meta ? meta.arabicChar : '·'}
                            </button>
                          </td>
                        );
                      })}

                      {STATUS_LIST.map((st) => {
                        const mVal = mCounts[st.code as keyof StatusCounts];
                        const cVal = cCounts[st.code as keyof StatusCounts];

                        return (
                          <td
                            key={st.code}
                            className="border-l border-slate-200 dark:border-slate-800 px-1.5 py-1.5 text-center font-mono-num"
                          >
                            {totalsMode === 'both' && (
                              <div className="flex flex-col items-center leading-tight">
                                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                                  {mVal}
                                </span>
                                <span
                                  title={`الإجمالي التراكمي من يناير حتى ${monthName}`}
                                  className="text-[10px] text-slate-500 dark:text-slate-400 border-t border-slate-200/80 dark:border-slate-700 pt-0.5 mt-0.5 w-full"
                                >
                                  {cVal}
                                </span>
                              </div>
                            )}
                            {totalsMode === 'month' && (
                              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                                {mVal}
                              </span>
                            )}
                            {totalsMode === 'cumulative' && (
                              <span className="text-xs font-bold text-blue-800 dark:text-blue-400">
                                {cVal}
                              </span>
                            )}
                          </td>
                        );
                      })}

                      <td
                        className={`border-l border-slate-200 dark:border-slate-800 px-2 py-1.5 text-center font-mono-num text-xs font-bold ${
                          remainingAnnual <= 0
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                            : remainingAnnual <= 3
                            ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {remainingAnnual}
                      </td>

                      <td
                        className={`px-2 py-1.5 text-center font-mono-num text-xs font-bold ${
                          remainingCasual <= 0
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                            : remainingCasual <= 1
                            ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {remainingCasual}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="px-4 py-3 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <span className="font-semibold text-slate-700 dark:text-slate-300">دليل الرموز:</span>
            {STATUS_LIST.map((st) => (
              <div key={st.code} className="flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center justify-center min-w-[26px] h-6 px-1 rounded border text-[11px] font-bold ${st.cellBg} ${st.cellText} ${st.cellBorder}`}
                >
                  {st.arabicChar}
                </span>
                <span className="text-slate-700 dark:text-slate-300 font-medium">{st.label}</span>
              </div>
            ))}
          </div>

          <div className="text-slate-500 dark:text-slate-400">
            <span>الحد الأقصى الشهري للتنبيه: </span>
            <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
              {MONTHLY_LEAVE_ALERT_LIMIT} أيام
            </span>
          </div>
        </div>
      </div>

      {/* Floating Status Picker Popover */}
      {popover && !isReadOnly && (
        <div
          ref={popoverRef}
          style={{ top: `${popover.top}px`, left: `${popover.left}px` }}
          className="fixed z-50 w-[min(272px,calc(100vw-24px))] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg p-3 space-y-2.5"
        >
          <div className="flex items-center justify-between text-xs border-b border-slate-100 dark:border-slate-800 pb-2">
            <span dir="ltr" className="font-mono-num font-bold text-slate-900 dark:text-slate-100">
              {popover.empName}
            </span>
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              يوم {popover.day} {monthName}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {STATUS_LIST.map((st) => {
              const currentChar = normalizeDayString(
                yearData[selectedMonth]?.[popover.empCode],
                daysInMonth
              )[popover.day - 1];
              const isCurrent = currentChar === st.code;

              return (
                <button
                  key={st.code}
                  type="button"
                  onClick={() => {
                    void onUpdateCell(
                      selectedMonth,
                      popover.empCode,
                      popover.day,
                      st.code
                    );
                    setPopover(null);
                  }}
                  className={`flex items-center justify-between px-2.5 py-2.5 sm:py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    st.cellBg
                  } ${st.cellText} ${st.cellBorder} ${
                    isCurrent ? 'ring-2 ring-slate-900 dark:ring-slate-100' : 'hover:opacity-90'
                  }`}
                >
                  <span className="truncate">
                    {st.arabicChar} · {st.label}
                  </span>
                  {isCurrent && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              void onUpdateCell(
                selectedMonth,
                popover.empCode,
                popover.day,
                '_'
              );
              setPopover(null);
            }}
            className="w-full flex items-center justify-center gap-1.5 py-2.5 sm:py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>مسح الحالة</span>
          </button>
        </div>
      )}
    </div>
  );
};
