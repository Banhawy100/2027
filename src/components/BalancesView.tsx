import React, { useMemo, useState } from 'react';
import {
  Check,
  Eye,
  Save,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  EmployeeRecord,
  StatusCounts,
  YearAttendanceData,
  countStatuses,
  emptyCounts,
  getDaysInMonth,
  normalizeDayString,
  sumCounts,
} from '../types/attendance';

interface BalancesViewProps {
  selectedYear: number;
  employees: EmployeeRecord[];
  yearData: YearAttendanceData;
  isReadOnly?: boolean;
  onUpdateEmployee: (
    empCode: string,
    patch: { name?: string; annualBalance?: number; casualBalance?: number }
  ) => Promise<void>;
  onAddEmployee: (
    name: string,
    annualBalance: number,
    casualBalance: number
  ) => Promise<EmployeeRecord | null>;
  onRemoveEmployee: (empCode: string) => Promise<void>;
  onSelectEmployee: (code: string) => void;
  onApplyDefaultToAll: (
    annualBalance: number,
    casualBalance: number
  ) => Promise<void>;
}

export const BalancesView: React.FC<BalancesViewProps> = ({
  selectedYear,
  employees,
  yearData,
  isReadOnly = false,
  onUpdateEmployee,
  onAddEmployee,
  onRemoveEmployee,
  onSelectEmployee,
  onApplyDefaultToAll,
}) => {
  const [newName, setNewName] = useState('');
  const [newAnnual, setNewAnnual] = useState('21');
  const [newCasual, setNewCasual] = useState('7');
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);

  const [bulkAnnual, setBulkAnnual] = useState('21');
  const [bulkCasual, setBulkCasual] = useState('7');
  const [bulkSaved, setBulkSaved] = useState(false);

  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(
    null
  );

  const annualUsage = useMemo(() => {
    const map: Record<string, StatusCounts> = {};
    for (const emp of employees) {
      let acc = emptyCounts();
      for (let m = 1; m <= 12; m++) {
        const d = getDaysInMonth(selectedYear, m);
        acc = sumCounts(
          acc,
          countStatuses(normalizeDayString(yearData[m]?.[emp.code], d))
        );
      }
      map[emp.code] = acc;
    }
    return map;
  }, [employees, yearData, selectedYear]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    const clean = newName.trim();
    if (!clean) return;
    const created = await onAddEmployee(
      clean,
      Number(newAnnual) || 0,
      Number(newCasual) || 0
    );
    if (created) {
      setAddedFeedback(`تمت إضافة ${created.name} وإدراجه في جدول الحضور تلقائياً.`);
      setNewName('');
      setNewAnnual('21');
      setNewCasual('7');
      setTimeout(() => setAddedFeedback(null), 3500);
    }
  };

  const handleBulkApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    const a = Number(bulkAnnual);
    const c = Number(bulkCasual);
    if (!Number.isFinite(a) || !Number.isFinite(c)) return;
    await onApplyDefaultToAll(a, c);
    setBulkSaved(true);
    setTimeout(() => setBulkSaved(false), 2000);
  };

  return (
    <div className="space-y-5">
      {/* Add New Employee Card (Admin only) */}
      {!isReadOnly && (
        <form
          onSubmit={(e) => void handleAddSubmit(e)}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
              <UserPlus className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              <span>إضافة موظف جديد للجدول</span>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              يُضاف الموظف تلقائياً إلى جدول الحضور الشهري والتقرير التراكمي وقائمة الأرصدة
            </span>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[220px]">
              <label
                htmlFor="add-emp-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                اسم الموظف
              </label>
              <input
                id="add-emp-name"
                type="text"
                required
                maxLength={60}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="اكتب اسم الموظف الجديد..."
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="add-emp-annual"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                رصيد الاعتيادي
              </label>
              <input
                id="add-emp-annual"
                type="number"
                min={0}
                max={365}
                value={newAnnual}
                onChange={(e) => setNewAnnual(e.target.value)}
                className="w-28 px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="add-emp-casual"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                رصيد العارضة
              </label>
              <input
                id="add-emp-casual"
                type="number"
                min={0}
                max={365}
                value={newCasual}
                onChange={(e) => setNewCasual(e.target.value)}
                className="w-28 px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
              />
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>إضافة موظف</span>
            </button>
          </div>

          {addedFeedback && (
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              {addedFeedback}
            </p>
          )}
        </form>
      )}

      {/* Bulk Default Balance Setter (Admin) or Read-Only Header */}
      {isReadOnly ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
              <Users className="w-5 h-5 text-slate-700 dark:text-slate-300" />
              <span>الأرصدة السنوية لجميع الموظفين لعام {selectedYear} ({employees.length})</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              وضع العرض فقط — استعراض الرصيد الكلي والمستخدم والمتبقي لكل موظف أو فتح ملفه المنفصل.
            </p>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => void handleBulkApply(e)}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-end justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
              <Users className="w-5 h-5 text-slate-700 dark:text-slate-300" />
              <span>إدارة الأرصدة السنوية لجميع الموظفين لعام {selectedYear} ({employees.length})</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              عدّل الرصيد الكلي للاعتيادي والعارضة لكل موظف أو احذف أي موظف أو افتح ملفه المنفصل.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label
                htmlFor="bulk-annual"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                الرصيد الكلي اعتيادي
              </label>
              <input
                id="bulk-annual"
                type="number"
                min={0}
                max={365}
                value={bulkAnnual}
                onChange={(e) => setBulkAnnual(e.target.value)}
                className="w-28 px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="bulk-casual"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                الرصيد الكلي عارضة
              </label>
              <input
                id="bulk-casual"
                type="number"
                min={0}
                max={365}
                value={bulkCasual}
                onChange={(e) => setBulkCasual(e.target.value)}
                className="w-28 px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
              />
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {bulkSaved ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>تم التطبيق على الجميع</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>تعيين للجميع</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Per-Employee Balances Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-slate-900 dark:bg-slate-950 text-white text-xs">
                <th className="px-4 py-3 text-right font-semibold w-12">#</th>
                <th className="px-4 py-3 text-right font-semibold min-w-[180px]">
                  اسم الموظف
                </th>
                <th className="px-4 py-3 text-center font-semibold bg-sky-950/60">
                  الرصيد الكلي (اعتيادي)
                </th>
                <th className="px-4 py-3 text-center font-semibold">
                  المستخدم اعتيادي
                </th>
                <th className="px-4 py-3 text-center font-semibold">
                  المتبقي اعتيادي
                </th>
                <th className="px-4 py-3 text-center font-semibold bg-amber-950/60">
                  الرصيد الكلي (عارضة)
                </th>
                <th className="px-4 py-3 text-center font-semibold">
                  المستخدم عارضة
                </th>
                <th className="px-4 py-3 text-center font-semibold">
                  المتبقي عارضة
                </th>
                <th className="px-4 py-3 text-center font-semibold">
                  إجراءات
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {employees.map((emp, idx) => {
                const used = annualUsage[emp.code] || emptyCounts();
                const remAnnual = emp.annualBalance - used.A;
                const remCasual = emp.casualBalance - used.E;

                return (
                  <tr
                    key={emp.code}
                    className={
                      idx % 2 === 0
                        ? 'bg-white dark:bg-slate-900'
                        : 'bg-slate-50/50 dark:bg-slate-900/60'
                    }
                  >
                    <td className="px-4 py-3 font-mono-num text-xs text-slate-500 dark:text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-2.5">
                      {isReadOnly ? (
                        <span
                          dir="ltr"
                          className="block px-2.5 py-1.5 text-xs font-mono-num font-semibold text-slate-900 dark:text-slate-100 text-right"
                        >
                          {emp.name}
                        </span>
                      ) : (
                        <input
                          type="text"
                          dir="ltr"
                          maxLength={60}
                          aria-label={`اسم الموظف رقم ${idx + 1}`}
                          defaultValue={emp.name}
                          onBlur={(e) => {
                            const val = e.target.value.trim();
                            if (val && val !== emp.name) {
                              void onUpdateEmployee(emp.code, { name: val });
                            }
                          }}
                          className="w-full px-2.5 py-1.5 text-xs font-mono-num font-semibold bg-transparent border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-blue-600 dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-800 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none"
                        />
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-center bg-sky-50/40 dark:bg-sky-950/30">
                      {isReadOnly ? (
                        <span className="font-mono-num text-sm font-bold text-sky-900 dark:text-sky-300">
                          {emp.annualBalance}
                        </span>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          max={365}
                          aria-label={`الرصيد الكلي للاعتيادي - ${emp.name}`}
                          value={emp.annualBalance}
                          onChange={(e) => {
                            const num = Number(e.target.value);
                            if (Number.isFinite(num) && num >= 0 && num <= 365) {
                              void onUpdateEmployee(emp.code, {
                                annualBalance: num,
                              });
                            }
                          }}
                          className="w-20 mx-auto text-center px-2 py-1.5 text-sm font-mono-num font-bold bg-white dark:bg-slate-800 border border-sky-200 dark:border-sky-800 rounded-lg text-sky-900 dark:text-sky-300 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
                        />
                      )}
                    </td>
                    <td className="px-4 py-3 text-center font-mono-num text-slate-700 dark:text-slate-300 font-semibold">
                      {used.A}
                    </td>
                    <td
                      className={`px-4 py-3 text-center font-mono-num font-bold ${
                        remAnnual <= 0
                          ? 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60'
                          : remAnnual <= 3
                          ? 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {remAnnual}
                    </td>
                    <td className="px-4 py-2.5 text-center bg-amber-50/40 dark:bg-amber-950/30">
                      {isReadOnly ? (
                        <span className="font-mono-num text-sm font-bold text-amber-900 dark:text-amber-300">
                          {emp.casualBalance}
                        </span>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          max={365}
                          aria-label={`الرصيد الكلي للعارضة - ${emp.name}`}
                          value={emp.casualBalance}
                          onChange={(e) => {
                            const num = Number(e.target.value);
                            if (Number.isFinite(num) && num >= 0 && num <= 365) {
                              void onUpdateEmployee(emp.code, {
                                casualBalance: num,
                              });
                            }
                          }}
                          className="w-20 mx-auto text-center px-2 py-1.5 text-sm font-mono-num font-bold bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800 rounded-lg text-amber-900 dark:text-amber-300 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
                        />
                      )}
                    </td>
                    <td className="px-4 py-3 text-center font-mono-num text-slate-700 dark:text-slate-300 font-semibold">
                      {used.E}
                    </td>
                    <td
                      className={`px-4 py-3 text-center font-mono-num font-bold ${
                        remCasual <= 0
                          ? 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60'
                          : remCasual <= 1
                          ? 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {remCasual}
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectEmployee(emp.code)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>عرض منفرد</span>
                        </button>

                        {!isReadOnly &&
                          (confirmDeleteCode === emp.code ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  void onRemoveEmployee(emp.code);
                                  setConfirmDeleteCode(null);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                              >
                                تأكيد الحذف
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCode(null)}
                                className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                              >
                                إلغاء
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCode(emp.code)}
                              aria-label={`حذف ${emp.name}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/80 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold text-rose-700 dark:text-rose-400 transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>حذف</span>
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
