import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  ARABIC_MONTHS,
  EmployeeRecord,
  STATUS_LIST,
  StatusCounts,
  YearAttendanceData,
  countStatuses,
  emptyCounts,
  getDaysInMonth,
  normalizeDayString,
  sumCounts,
} from '../types/attendance';

interface AnnualSummaryViewProps {
  selectedYear: number;
  employees: EmployeeRecord[];
  yearData: YearAttendanceData;
  initialThroughMonth: number;
}

export const AnnualSummaryView: React.FC<AnnualSummaryViewProps> = ({
  selectedYear,
  employees,
  yearData,
  initialThroughMonth,
}) => {
  const [throughMonth, setThroughMonth] = useState(initialThroughMonth);

  const summaryRows = useMemo(() => {
    return employees.map((emp) => {
      let cumulative = emptyCounts();
      const monthlyLeaves: number[] = [];

      for (let m = 1; m <= 12; m++) {
        const d = getDaysInMonth(selectedYear, m);
        const c = countStatuses(normalizeDayString(yearData[m]?.[emp.code], d));
        monthlyLeaves.push(c.A + c.E);
        if (m <= throughMonth) {
          cumulative = sumCounts(cumulative, c);
        }
      }

      return {
        emp,
        cumulative,
        monthlyLeaves,
        remAnnual: emp.annualBalance - cumulative.A,
        remCasual: emp.casualBalance - cumulative.E,
      };
    });
  }, [employees, yearData, throughMonth, selectedYear]);

  const throughMonthName =
    ARABIC_MONTHS.find((m) => m.month === throughMonth)?.name || '';

  const handleExportCsv = () => {
    const headers = [
      '#',
      'الموظف',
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
      'رصيد اعتيادي كلي',
      'متبقي اعتيادي',
      'رصيد عارضة كلي',
      'متبقي عارضة',
    ];

    const lines = [
      headers.join(','),
      ...summaryRows.map((row, idx) =>
        [
          idx + 1,
          `"${row.emp.name.replace(/"/g, '""')}"`,
          row.cumulative.H,
          row.cumulative.A,
          row.cumulative.E,
          row.cumulative.G,
          row.cumulative.M,
          row.cumulative.F,
          row.cumulative.R,
          row.cumulative.P,
          row.cumulative.I,
          row.cumulative.B,
          row.cumulative.N,
          row.emp.annualBalance,
          row.remAnnual,
          row.emp.casualBalance,
          row.remCasual,
        ].join(',')
      ),
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Quality_Attendance_${selectedYear}_Jan_to_${throughMonth}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            التقرير التراكمي من يناير حتى {throughMonthName} {selectedYear}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            تجميع تلقائي لكل شهر مع الشهر التالي حتى نهاية عام {selectedYear} مع رصد الإجازات المتبقية
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="through-month-select"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap"
            >
              تجميع حتى شهر:
            </label>
            <select
              id="through-month-select"
              value={throughMonth}
              onChange={(e) => setThroughMonth(Number(e.target.value))}
              className="text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 cursor-pointer"
            >
              {ARABIC_MONTHS.map((m) => (
                <option key={m.month} value={m.month}>
                  {m.name} {selectedYear}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>تصدير Excel / CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة التقرير</span>
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto ledger-scroll print-full">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 dark:bg-slate-950 text-white">
                <th className="px-3 py-3 text-right font-semibold w-10">#</th>
                <th className="px-3 py-3 text-right font-semibold min-w-[150px]">
                  الموظف
                </th>
                {STATUS_LIST.map((st) => (
                  <th
                    key={st.code}
                    className="px-3 py-3 text-center font-semibold"
                  >
                    {st.label} ({st.arabicChar})
                  </th>
                ))}
                <th className="px-3 py-3 text-center font-semibold bg-sky-950/60">
                  اعتيادي (كلي / متبقي)
                </th>
                <th className="px-3 py-3 text-center font-semibold bg-amber-950/60">
                  عارضة (كلي / متبقي)
                </th>
                {ARABIC_MONTHS.slice(0, throughMonth).map((m) => (
                  <th
                    key={m.month}
                    title={`إجازات (اعتيادي + عارضة) شهر ${m.name}`}
                    className="px-2 py-3 text-center font-medium bg-slate-800 border-r border-slate-700/70"
                  >
                    {m.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {summaryRows.map((row, idx) => (
                <tr
                  key={row.emp.code}
                  className={
                    idx % 2 === 0
                      ? 'bg-white dark:bg-slate-900'
                      : 'bg-slate-50/40 dark:bg-slate-900/60'
                  }
                >
                  <td className="px-3 py-2.5 font-mono-num text-slate-400 dark:text-slate-500">
                    {idx + 1}
                  </td>
                  <td
                    dir="ltr"
                    className="px-3 py-2.5 font-mono-num font-semibold text-slate-900 dark:text-slate-100 text-right"
                  >
                    {row.emp.name}
                  </td>
                  {STATUS_LIST.map((st) => (
                    <td
                      key={st.code}
                      className="px-3 py-2.5 text-center font-mono-num font-bold text-slate-800 dark:text-slate-200"
                    >
                      {row.cumulative[st.code as keyof StatusCounts]}
                    </td>
                  ))}
                  <td className="px-3 py-2.5 text-center font-mono-num bg-sky-50/40 dark:bg-sky-950/30">
                    <span className="text-slate-500 dark:text-slate-400">
                      {row.emp.annualBalance} /{' '}
                    </span>
                    <span
                      className={`font-bold ${
                        row.remAnnual <= 0
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-sky-800 dark:text-sky-300'
                      }`}
                    >
                      {row.remAnnual}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-center font-mono-num bg-amber-50/40 dark:bg-amber-950/30">
                    <span className="text-slate-500 dark:text-slate-400">
                      {row.emp.casualBalance} /{' '}
                    </span>
                    <span
                      className={`font-bold ${
                        row.remCasual <= 0
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {row.remCasual}
                    </span>
                  </td>
                  {row.monthlyLeaves.slice(0, throughMonth).map((val, mIdx) => (
                    <td
                      key={mIdx}
                      className={`px-2 py-2.5 text-center font-mono-num border-r border-slate-100 dark:border-slate-800 ${
                        val >= 3
                          ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 font-bold'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {val}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
