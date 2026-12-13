import React from 'react';
import { AlertTriangle, Bell, CheckCircle2, ShieldAlert } from 'lucide-react';
import {
  ARABIC_MONTHS,
  EmployeeRecord,
  MONTHLY_LEAVE_ALERT_LIMIT,
  YearAttendanceData,
  countStatuses,
  getDaysInMonth,
  normalizeDayString,
} from '../types/attendance';
import { AlertRuleMode, getAlertMetricCount } from './AttendanceGrid';

interface NotificationsPanelProps {
  selectedYear: number;
  selectedMonth: number;
  employees: EmployeeRecord[];
  yearData: YearAttendanceData;
  alertRule: AlertRuleMode;
  onChangeAlertRule: (rule: AlertRuleMode) => void;
}

export const NotificationsPanel: React.FC<NotificationsPanelProps> = ({
  selectedYear,
  selectedMonth,
  employees,
  yearData,
  alertRule,
  onChangeAlertRule,
}) => {
  const monthName =
    ARABIC_MONTHS.find((m) => m.month === selectedMonth)?.name || '';
  const days = getDaysInMonth(selectedYear, selectedMonth);

  const monthlyAlerts = employees
    .map((emp) => {
      const str = normalizeDayString(yearData[selectedMonth]?.[emp.code], days);
      const counts = countStatuses(str);
      const metricCount = getAlertMetricCount(counts, alertRule);
      return {
        emp,
        counts,
        metricCount,
      };
    })
    .filter((item) => item.metricCount >= MONTHLY_LEAVE_ALERT_LIMIT)
    .sort((a, b) => b.metricCount - a.metricCount);

  const balanceAlerts = employees
    .map((emp) => {
      let usedA = 0;
      let usedE = 0;
      for (let m = 1; m <= 12; m++) {
        const d = getDaysInMonth(selectedYear, m);
        const c = countStatuses(normalizeDayString(yearData[m]?.[emp.code], d));
        usedA += c.A;
        usedE += c.E;
      }
      const remA = emp.annualBalance - usedA;
      const remE = emp.casualBalance - usedE;
      return { emp, usedA, usedE, remA, remE };
    })
    .filter((item) => item.remA <= 0 || item.remE <= 0);

  return (
    <section
      aria-label="إشعارات الحد الأقصى خلال الشهر"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center ${
              monthlyAlerts.length > 0
                ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              إشعارات الحد الأقصى الشهري ({monthName} {selectedYear})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              تنبيه تلقائي عند وصول الموظف إلى 3 أيام إجازة أو أكثر خلال الشهر
            </p>
          </div>
        </div>

        {/* Rule Selector */}
        <div className="flex items-center gap-2">
          <label
            htmlFor="alert-rule-select"
            className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
          >
            احتساب الحد الأقصى على:
          </label>
          <select
            id="alert-rule-select"
            value={alertRule}
            onChange={(e) => onChangeAlertRule(e.target.value as AlertRuleMode)}
            className="text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 cursor-pointer"
          >
            <option value="annual_casual">الاعتيادي + العارضة</option>
            <option value="all_leaves_absence">
              الاعتيادي + العارضة + الغياب
            </option>
            <option value="annual_only">الاعتيادي فقط</option>
          </select>
        </div>
      </div>

      {monthlyAlerts.length === 0 ? (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div className="text-sm">
            <span className="font-semibold">
              لا توجد تنبيهات حد أقصى في شهر {monthName}.
            </span>{' '}
            <span className="text-emerald-800 dark:text-emerald-300">
              جميع الموظفين ({employees.length}) أقل من 3 أيام حتى الآن.
            </span>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {monthlyAlerts.map(({ emp, counts, metricCount }) => {
            const exceeded = metricCount > MONTHLY_LEAVE_ALERT_LIMIT;
            return (
              <div
                key={emp.code}
                className={`p-3.5 rounded-lg border flex items-start justify-between gap-3 ${
                  exceeded
                    ? 'bg-rose-50/80 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/80'
                    : 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/80'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 ${
                        exceeded
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    />
                    <span
                      dir="ltr"
                      className="font-mono-num text-sm font-bold text-slate-900 dark:text-slate-100 truncate"
                    >
                      {emp.name}
                    </span>
                  </div>
                  <p
                    className={`text-xs font-semibold ${
                      exceeded
                        ? 'text-rose-800 dark:text-rose-300'
                        : 'text-amber-900 dark:text-amber-300'
                    }`}
                  >
                    {exceeded
                      ? `تجاوز الحد الأقصى الشهري (${metricCount} أيام)`
                      : `وصل للحد الأقصى خلال الشهر (${metricCount} أيام)`}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                    اعتيادي: {counts.A} · عارضة: {counts.E} · غياب: {counts.G}
                    {counts.I > 0 ? ` · إصابة عمل: ${counts.I}` : ''}
                    {counts.B > 0 ? ` · بدل: ${counts.B}` : ''}
                    {counts.N > 0 ? ` · نص يوم: ${counts.N}` : ''}
                  </p>
                </div>

                <span
                  className={`font-mono-num text-base font-extrabold px-2 py-0.5 rounded ${
                    exceeded
                      ? 'bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200'
                      : 'bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  {metricCount}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Annual Balance Depletion Alerts */}
      {balanceAlerts.length > 0 && (
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-rose-800 dark:text-rose-400">
            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            <span>تنبيهات استنفاد الرصيد السنوي لعام {selectedYear}:</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {balanceAlerts.map(({ emp, remA, remE }) => (
              <div
                key={emp.code}
                className="text-xs bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/80 rounded-lg px-3 py-1.5 text-rose-900 dark:text-rose-200 flex items-center gap-2"
              >
                <span dir="ltr" className="font-mono-num font-bold">
                  {emp.name}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {remA <= 0 ? `الاعتيادي: متبقي ${remA}` : ''}
                  {remA <= 0 && remE <= 0 ? ' / ' : ''}
                  {remE <= 0 ? `العارضة: متبقي ${remE}` : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
