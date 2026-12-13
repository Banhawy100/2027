import React, { useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  Download,
  ImageOff,
  Printer,
  Search,
  Trash2,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  ARABIC_MONTHS,
  EmployeeRecord,
  MONTHLY_LEAVE_ALERT_LIMIT,
  StatusCounts,
  YearAttendanceData,
  countStatuses,
  emptyCounts,
  getDaysInMonth,
  normalizeDayString,
  sumCounts,
} from '../types/attendance';

function compressImageToAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const hasImageMime = file.type.startsWith('image/');
    const hasImageExt = /\.(jpe?g|png|gif|webp|bmp|svg|avif|heic|heif)$/i.test(
      file.name
    );
    if (file.type && !hasImageMime && !hasImageExt) {
      reject(new Error('يرجى اختيار ملف صورة صالح فقط.'));
      return;
    }

    const reader = new FileReader();

    reader.onerror = () => {
      reject(new Error('تعذر قراءة ملف الصورة من الجهاز.'));
    };

    reader.onload = () => {
      const rawDataUrl =
        typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        reject(new Error('ملف الصورة فارغ أو غير صالح.'));
        return;
      }

      const normalizedDataUrl = rawDataUrl.startsWith('data:image/')
        ? rawDataUrl
        : hasImageExt
        ? rawDataUrl.replace(/^data:[^;]*;/, 'data:image/jpeg;')
        : rawDataUrl;

      const img = new Image();

      img.onload = () => {
        try {
          const size = 256;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            if (
              normalizedDataUrl.startsWith('data:image/') &&
              normalizedDataUrl.length < 1_500_000
            ) {
              resolve(normalizedDataUrl);
              return;
            }
            reject(new Error('تعذر معالجة الصورة.'));
            return;
          }

          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, size, size);

          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;

          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
          resolve(dataUrl);
        } catch {
          if (
            normalizedDataUrl.startsWith('data:image/') &&
            normalizedDataUrl.length < 1_500_000
          ) {
            resolve(normalizedDataUrl);
            return;
          }
          reject(new Error('تعذر حفظ الصورة.'));
        }
      };

      img.onerror = () => {
        reject(
          new Error('تعذر فتح الصورة. يرجى اختيار صورة بصيغة JPG أو PNG أو WebP.')
        );
      };

      img.src = normalizedDataUrl;
    };

    reader.readAsDataURL(file);
  });
}

interface EmployeeProfileViewProps {
  selectedYear: number;
  employees: EmployeeRecord[];
  yearData: YearAttendanceData;
  employeePhotos: Record<string, string>;
  selectedEmployeeCode: string | null;
  isReadOnly?: boolean;
  onSelectEmployee: (code: string) => void;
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
  onSetEmployeePhoto: (empCode: string, dataUrl: string) => void;
  onRemoveEmployeePhoto: (empCode: string) => void;
  onJumpToMonth: (month: number) => void;
}

export const EmployeeProfileView: React.FC<EmployeeProfileViewProps> = ({
  selectedYear,
  employees,
  yearData,
  employeePhotos,
  selectedEmployeeCode,
  isReadOnly = false,
  onSelectEmployee,
  onUpdateEmployee,
  onAddEmployee,
  onRemoveEmployee,
  onSetEmployeePhoto,
  onRemoveEmployeePhoto,
  onJumpToMonth,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newAnnual, setNewAnnual] = useState('21');
  const [newCasual, setNewCasual] = useState('7');
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(
    null
  );
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoSuccess, setPhotoSuccess] = useState<string | null>(null);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const rawReactId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const photoInputId = `employee-photo-input-${rawReactId || 'main'}`;

  const filteredEmployees = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((e) => e.name.toLowerCase().includes(q));
  }, [employees, searchTerm]);

  const activeEmployee = useMemo(() => {
    if (employees.length === 0) return null;
    return (
      employees.find((e) => e.code === selectedEmployeeCode) || employees[0]
    );
  }, [employees, selectedEmployeeCode]);

  const monthlyBreakdown = useMemo(() => {
    if (!activeEmployee) return [];
    let cumulative = emptyCounts();
    return ARABIC_MONTHS.map((m) => {
      const days = getDaysInMonth(selectedYear, m.month);
      const raw = normalizeDayString(
        yearData[m.month]?.[activeEmployee.code],
        days
      );
      const counts = countStatuses(raw);
      cumulative = sumCounts(cumulative, counts);
      const monthLeaves = counts.A + counts.E;
      return {
        month: m.month,
        monthName: m.name,
        daysInMonth: days,
        counts,
        cumulative: { ...cumulative },
        monthLeaves,
        reachedAlert: monthLeaves >= MONTHLY_LEAVE_ALERT_LIMIT,
      };
    });
  }, [activeEmployee, yearData, selectedYear]);

  const totalYearCounts: StatusCounts = useMemo(() => {
    if (monthlyBreakdown.length === 0) return emptyCounts();
    return monthlyBreakdown[monthlyBreakdown.length - 1].cumulative;
  }, [monthlyBreakdown]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    const trimmed = newName.trim();
    if (!trimmed) return;
    const created = await onAddEmployee(
      trimmed,
      Number(newAnnual) || 0,
      Number(newCasual) || 0
    );
    if (created) {
      onSelectEmployee(created.code);
      setNewName('');
      setNewAnnual('21');
      setNewCasual('7');
      setShowAddForm(false);
    }
  };

  const processPhotoFile = async (file: File, targetCode: string) => {
    if (isReadOnly) return;
    setPhotoError(null);
    setPhotoSuccess(null);
    setIsProcessingPhoto(true);
    try {
      const dataUrl = await compressImageToAvatar(file);
      onSetEmployeePhoto(targetCode, dataUrl);
      setPhotoSuccess('تم إرفاق وحفظ صورة الموظف بنجاح.');
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'تعذر إرفاق الصورة.'
      );
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const handlePhotoFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    const targetCode = activeEmployee?.code;
    if (isReadOnly || !file || !targetCode) {
      inputEl.value = '';
      return;
    }

    try {
      await processPhotoFile(file, targetCode);
    } finally {
      inputEl.value = '';
    }
  };

  const handlePhotoDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingPhoto(false);
    if (isReadOnly) return;
    const file = e.dataTransfer.files?.[0];
    const targetCode = activeEmployee?.code;
    if (!file || !targetCode) return;
    await processPhotoFile(file, targetCode);
  };

  const handleExportEmployeeCsv = () => {
    if (!activeEmployee) return;
    const headers = [
      'الشهر',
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
      'تراكمي اعتيادي',
      'تراكمي عارضة',
    ];
    const lines = [
      `الموظف,${activeEmployee.name}`,
      `الرصيد الكلي اعتيادي,${activeEmployee.annualBalance}`,
      `المتبقي اعتيادي,${activeEmployee.annualBalance - totalYearCounts.A}`,
      `الرصيد الكلي عارضة,${activeEmployee.casualBalance}`,
      `المتبقي عارضة,${activeEmployee.casualBalance - totalYearCounts.E}`,
      `إجمالي إجازة رسمية (ر),${totalYearCounts.R}`,
      `إجمالي إجازة مجمعة (PG),${totalYearCounts.P}`,
      `إجمالي إصابة عمل (ص),${totalYearCounts.I}`,
      `إجمالي بدل (ب),${totalYearCounts.B}`,
      `إجمالي نص يوم (ن),${totalYearCounts.N}`,
      '',
      headers.join(','),
      ...monthlyBreakdown.map((row) =>
        [
          row.monthName,
          row.counts.H,
          row.counts.A,
          row.counts.E,
          row.counts.G,
          row.counts.M,
          row.counts.F,
          row.counts.R,
          row.counts.P,
          row.counts.I,
          row.counts.B,
          row.counts.N,
          row.cumulative.A,
          row.cumulative.E,
        ].join(',')
      ),
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeEmployee.name.replace(/\s+/g, '_')}_${selectedYear}_Balances.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const remainingAnnual = activeEmployee
    ? activeEmployee.annualBalance - totalYearCounts.A
    : 0;
  const remainingCasual = activeEmployee
    ? activeEmployee.casualBalance - totalYearCounts.E
    : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Right Column (RTL): Individual Employee Selector List + Add Employee */}
      <aside className="lg:col-span-4 xl:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden no-print">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              <Users className="w-4 h-4 text-slate-600 dark:text-slate-400" />
              <span>قائمة الموظفين ({employees.length})</span>
            </div>

            {!isReadOnly && (
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>إضافة موظف</span>
              </button>
            )}
          </div>

          {!isReadOnly && showAddForm && (
            <form
              onSubmit={(e) => void handleAddSubmit(e)}
              className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2.5"
            >
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  اسم الموظف الجديد
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="مثال: A.MOHAMED"
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    رصيد اعتيادي
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={newAnnual}
                    onChange={(e) => setNewAnnual(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    رصيد عارضة
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={newCasual}
                    onChange={(e) => setNewCasual(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 py-1.5 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  حفظ وإضافة للجدول
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          )}

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="بحث باسم الموظف..."
              className="w-full pr-9 pl-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
            />
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[220px] lg:max-h-[560px] overflow-y-auto ledger-scroll">
          {filteredEmployees.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              لا توجد نتائج مطابقة للبحث.
            </div>
          ) : (
            filteredEmployees.map((emp, idx) => {
              const isSelected = activeEmployee?.code === emp.code;
              const thumb = employeePhotos[emp.code];
              return (
                <button
                  key={emp.code}
                  type="button"
                  onClick={() => {
                    onSelectEmployee(emp.code);
                    setConfirmDeleteCode(null);
                    setPhotoError(null);
                    setPhotoSuccess(null);
                  }}
                  className={`w-full px-4 py-3 text-right flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 dark:bg-blue-600 text-white'
                      : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={emp.name}
                        className="w-6 h-6 rounded-md object-cover shrink-0 border border-slate-300/60 dark:border-slate-700"
                      />
                    ) : (
                      <span
                        className={`font-mono-num text-[11px] w-6 text-center shrink-0 ${
                          isSelected
                            ? 'text-slate-300 dark:text-blue-100'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {idx + 1}
                      </span>
                    )}
                    <span
                      dir="ltr"
                      className="font-mono-num text-xs font-bold truncate"
                    >
                      {emp.name}
                    </span>
                  </div>
                  <span
                    className={`text-[11px] font-mono-num shrink-0 ${
                      isSelected
                        ? 'text-slate-300 dark:text-blue-100'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {emp.annualBalance} / {emp.casualBalance}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Content: Selected Individual Employee View + Separate Balances List */}
      <div className="lg:col-span-8 xl:col-span-9 space-y-5">
        {!activeEmployee ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              لا يوجد موظفون مسجلون حالياً.
            </p>
            {!isReadOnly && (
              <button
                type="button"
                onClick={() => setShowAddForm(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>إضافة أول موظف</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Individual Employee Header, Photo Attachment & Actions */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0 flex-1">
                {/* Employee Photo Slot */}
                <div className="flex flex-col items-center gap-1.5 shrink-0">
                  {isReadOnly ? (
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden flex items-center justify-center">
                      {employeePhotos[activeEmployee.code] ? (
                        <img
                          src={employeePhotos[activeEmployee.code]}
                          alt={`صورة ${activeEmployee.name}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-slate-400 dark:text-slate-500">
                          <User className="w-7 h-7" />
                          <span className="text-[10px] font-medium">
                            بدون صورة
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDraggingPhoto(true);
                        }}
                        onDragLeave={() => setIsDraggingPhoto(false)}
                        onDrop={(e) => void handlePhotoDrop(e)}
                        title="اضغط أو اسحب صورة هنا لرفع صورة الموظف"
                        className={`group relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl border-2 overflow-hidden flex items-center justify-center transition-colors ${
                          isDraggingPhoto
                            ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 border-dashed'
                            : employeePhotos[activeEmployee.code]
                            ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-blue-500 dark:hover:border-blue-400'
                            : 'border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 hover:border-blue-500 dark:hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-blue-950/30'
                        }`}
                      >
                        <input
                          id={photoInputId}
                          type="file"
                          accept="image/png,image/jpeg,image/jpg,image/webp,image/gif,image/*"
                          onChange={(e) => void handlePhotoFileChange(e)}
                          aria-label="رفع صورة الموظف"
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                        />

                        {employeePhotos[activeEmployee.code] ? (
                          <>
                            <img
                              src={employeePhotos[activeEmployee.code]}
                              alt={`صورة ${activeEmployee.name}`}
                              className="w-full h-full object-cover"
                            />
                            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-slate-900/65 text-white text-[10px] font-semibold py-0.5 text-center opacity-0 group-hover:opacity-100 transition-opacity">
                              تغيير
                            </div>
                          </>
                        ) : (
                          <div className="pointer-events-none flex flex-col items-center gap-1 px-1 text-center text-slate-500 dark:text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                            <Camera className="w-6 h-6" />
                            <span className="text-[10px] font-semibold leading-tight">
                              {isProcessingPhoto ? 'جاري الرفع...' : 'رفع صورة'}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1 no-print">
                        <label
                          htmlFor={photoInputId}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap cursor-pointer ${
                            isProcessingPhoto ? 'opacity-60 pointer-events-none' : ''
                          }`}
                        >
                          <Camera className="w-3 h-3 text-slate-600 dark:text-slate-300" />
                          <span>
                            {isProcessingPhoto
                              ? 'جاري المعالجة...'
                              : employeePhotos[activeEmployee.code]
                              ? 'تغيير الصورة'
                              : 'إرفاق صورة'}
                          </span>
                        </label>

                        {employeePhotos[activeEmployee.code] && (
                          <button
                            type="button"
                            aria-label="حذف صورة الموظف"
                            title="حذف الصورة"
                            onClick={() => {
                              onRemoveEmployeePhoto(activeEmployee.code);
                              setPhotoSuccess(null);
                              setPhotoError(null);
                            }}
                            className="p-1 rounded-md border border-rose-200 dark:border-rose-800/80 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 transition-colors cursor-pointer"
                          >
                            <ImageOff className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>

                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    الملف الشخصي وأرصدة الموظف لعام {selectedYear}
                  </div>
                  {isReadOnly ? (
                    <h2
                      dir="ltr"
                      className="font-mono-num text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100 px-1 py-1 text-right"
                    >
                      {activeEmployee.name}
                    </h2>
                  ) : (
                    <input
                      key={activeEmployee.code}
                      type="text"
                      dir="ltr"
                      maxLength={60}
                      defaultValue={activeEmployee.name}
                      onBlur={(e) => {
                        const val = e.target.value.trim();
                        if (val && val !== activeEmployee.name) {
                          void onUpdateEmployee(activeEmployee.code, {
                            name: val,
                          });
                        }
                      }}
                      aria-label="تعديل اسم الموظف"
                      className="font-mono-num text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100 bg-transparent border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-blue-600 dark:focus:border-blue-500 focus:bg-slate-50 dark:focus:bg-slate-800 rounded-lg px-2 py-1 focus:outline-none w-full max-w-xs"
                    />
                  )}
                  {photoError && (
                    <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                      {photoError}
                    </p>
                  )}
                  {photoSuccess && !photoError && (
                    <p className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{photoSuccess}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={handleExportEmployeeCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تصدير كشف الموظف</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة</span>
                </button>

                {!isReadOnly &&
                  (confirmDeleteCode === activeEmployee.code ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          void onRemoveEmployee(activeEmployee.code);
                          setConfirmDeleteCode(null);
                        }}
                        className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        تأكيد حذف الموظف
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCode(null)}
                        className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteCode(activeEmployee.code)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-800/80 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold text-rose-700 dark:text-rose-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف الموظف</span>
                    </button>
                  ))}
              </div>
            </div>

            {/* Separate Detailed Balances List for This Employee */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  قائمة الأرصدة التفصيلية للموظف ({activeEmployee.name}) — {selectedYear}
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {isReadOnly
                    ? 'استعراض الأرصدة والتفاصيل السنوية (للعرض فقط)'
                    : 'يمكنك تعديل الرصيد الكلي للاعتيادي والعارضة مباشرة'}
                </span>
              </div>

              <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                <div className="px-5 py-3.5 flex items-center justify-between gap-4 bg-sky-50/30 dark:bg-sky-950/25">
                  <dt className="font-semibold text-slate-800 dark:text-slate-200">
                    الرصيد الكلي للإجازات الاعتيادية ({selectedYear})
                  </dt>
                  <dd className="flex items-center gap-2">
                    {isReadOnly ? (
                      <span className="font-mono-num font-bold text-sky-900 dark:text-sky-300">
                        {activeEmployee.annualBalance} يوم
                      </span>
                    ) : (
                      <>
                        <input
                          type="number"
                          min={0}
                          max={365}
                          value={activeEmployee.annualBalance}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val) && val >= 0 && val <= 365) {
                              void onUpdateEmployee(activeEmployee.code, {
                                annualBalance: val,
                              });
                            }
                          }}
                          className="w-24 text-center px-2.5 py-1.5 text-sm font-mono-num font-bold bg-white dark:bg-slate-800 border border-sky-200 dark:border-sky-800 rounded-lg text-sky-900 dark:text-sky-300 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
                        />
                        <span className="text-xs text-slate-500 dark:text-slate-400">يوم</span>
                      </>
                    )}
                  </dd>
                </div>

                <div className="px-5 py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-600 dark:text-slate-400 font-medium">
                    المستخدم من الإجازات الاعتيادية (أ)
                  </dt>
                  <dd className="font-mono-num font-bold text-slate-900 dark:text-slate-100">
                    {totalYearCounts.A} يوم
                  </dd>
                </div>

                <div className="px-5 py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-800 dark:text-slate-200 font-semibold">
                    الرصيد المتبقي من الاعتيادي
                  </dt>
                  <dd
                    className={`font-mono-num font-extrabold ${
                      remainingAnnual <= 0
                        ? 'text-rose-700 dark:text-rose-400'
                        : remainingAnnual <= 3
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {remainingAnnual} يوم
                  </dd>
                </div>

                <div className="px-5 py-3.5 flex items-center justify-between gap-4 bg-amber-50/30 dark:bg-amber-950/25">
                  <dt className="font-semibold text-slate-800 dark:text-slate-200">
                    الرصيد الكلي للإجازات العارضة ({selectedYear})
                  </dt>
                  <dd className="flex items-center gap-2">
                    {isReadOnly ? (
                      <span className="font-mono-num font-bold text-amber-900 dark:text-amber-300">
                        {activeEmployee.casualBalance} يوم
                      </span>
                    ) : (
                      <>
                        <input
                          type="number"
                          min={0}
                          max={365}
                          value={activeEmployee.casualBalance}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val) && val >= 0 && val <= 365) {
                              void onUpdateEmployee(activeEmployee.code, {
                                casualBalance: val,
                              });
                            }
                          }}
                          className="w-24 text-center px-2.5 py-1.5 text-sm font-mono-num font-bold bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800 rounded-lg text-amber-900 dark:text-amber-300 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
                        />
                        <span className="text-xs text-slate-500 dark:text-slate-400">يوم</span>
                      </>
                    )}
                  </dd>
                </div>

                <div className="px-5 py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-600 dark:text-slate-400 font-medium">
                    المستخدم من الإجازات العارضة (ع)
                  </dt>
                  <dd className="font-mono-num font-bold text-slate-900 dark:text-slate-100">
                    {totalYearCounts.E} يوم
                  </dd>
                </div>

                <div className="px-5 py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-800 dark:text-slate-200 font-semibold">
                    الرصيد المتبقي من العارضة
                  </dt>
                  <dd
                    className={`font-mono-num font-extrabold ${
                      remainingCasual <= 0
                        ? 'text-rose-700 dark:text-rose-400'
                        : remainingCasual <= 1
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {remainingCasual} يوم
                  </dd>
                </div>

                <div className="px-5 py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-600 dark:text-slate-400 font-medium">
                    إجمالي أيام الحضور المسجلة (ح)
                  </dt>
                  <dd className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                    {totalYearCounts.H} يوم
                  </dd>
                </div>

                <div className="px-5 py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-600 dark:text-slate-400 font-medium">
                    إجمالي أيام الغياب (غ)
                  </dt>
                  <dd className="font-mono-num font-bold text-rose-700 dark:text-rose-400">
                    {totalYearCounts.G} يوم
                  </dd>
                </div>

                <div className="px-5 py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-600 dark:text-slate-400 font-medium">
                    إجمالي أيام المأموريات (م)
                  </dt>
                  <dd className="font-mono-num font-bold text-indigo-700 dark:text-indigo-400">
                    {totalYearCounts.M} يوم
                  </dd>
                </div>

                <div className="px-5 py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-600 dark:text-slate-400 font-medium">
                    إجمالي أيام الجمعة (ج)
                  </dt>
                  <dd className="font-mono-num font-bold text-slate-700 dark:text-slate-300">
                    {totalYearCounts.F} يوم
                  </dd>
                </div>

                <div className="px-5 py-3 flex items-center justify-between gap-4 bg-teal-50/30 dark:bg-teal-950/25">
                  <dt className="text-teal-900 dark:text-teal-300 font-medium">
                    إجمالي الإجازات الرسمية من الدولة (ر)
                  </dt>
                  <dd className="font-mono-num font-bold text-teal-800 dark:text-teal-300">
                    {totalYearCounts.R} يوم
                  </dd>
                </div>

                <div className="px-5 py-3 flex items-center justify-between gap-4 bg-violet-50/30 dark:bg-violet-950/25">
                  <dt className="text-violet-900 dark:text-violet-300 font-medium">
                    إجمالي الإجازات المجمعة من الشركة (PG)
                  </dt>
                  <dd className="font-mono-num font-bold text-violet-800 dark:text-violet-300">
                    {totalYearCounts.P} يوم
                  </dd>
                </div>

                <div className="px-5 py-3 flex items-center justify-between gap-4 bg-orange-50/30 dark:bg-orange-950/25">
                  <dt className="text-orange-900 dark:text-orange-300 font-medium">
                    إجمالي أيام إصابة العمل (ص)
                  </dt>
                  <dd className="font-mono-num font-bold text-orange-800 dark:text-orange-300">
                    {totalYearCounts.I} يوم
                  </dd>
                </div>

                <div className="px-5 py-3 flex items-center justify-between gap-4 bg-cyan-50/30 dark:bg-cyan-950/25">
                  <dt className="text-cyan-900 dark:text-cyan-300 font-medium">
                    إجمالي أيام البدل (ب)
                  </dt>
                  <dd className="font-mono-num font-bold text-cyan-800 dark:text-cyan-300">
                    {totalYearCounts.B} يوم
                  </dd>
                </div>

                <div className="px-5 py-3 flex items-center justify-between gap-4 bg-fuchsia-50/30 dark:bg-fuchsia-950/25">
                  <dt className="text-fuchsia-900 dark:text-fuchsia-300 font-medium">
                    إجمالي أيام نص اليوم (ن)
                  </dt>
                  <dd className="font-mono-num font-bold text-fuchsia-800 dark:text-fuchsia-300">
                    {totalYearCounts.N} يوم
                  </dd>
                </div>
              </dl>
            </div>

            {/* Month-by-Month Breakdown for This Employee */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  سجل شهور سنة {selectedYear} للموظف ({activeEmployee.name})
                </h3>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-900 dark:bg-slate-950 text-white">
                      <th className="px-3 py-2.5 text-right font-semibold">
                        الشهر
                      </th>
                      <th className="px-2.5 py-2.5 text-center font-semibold">
                        حضور (ح)
                      </th>
                      <th className="px-2.5 py-2.5 text-center font-semibold">
                        اعتيادي (أ)
                      </th>
                      <th className="px-2.5 py-2.5 text-center font-semibold">
                        عارضة (ع)
                      </th>
                      <th className="px-2.5 py-2.5 text-center font-semibold">
                        غياب (غ)
                      </th>
                      <th className="px-2.5 py-2.5 text-center font-semibold">
                        مأمورية (م)
                      </th>
                      <th className="px-2.5 py-2.5 text-center font-semibold">
                        جمعة (ج)
                      </th>
                      <th className="px-2.5 py-2.5 text-center font-semibold">
                        رسمية (ر)
                      </th>
                      <th className="px-2.5 py-2.5 text-center font-semibold">
                        مجمعة (PG)
                      </th>
                      <th className="px-2.5 py-2.5 text-center font-semibold">
                        إصابة (ص)
                      </th>
                      <th className="px-2.5 py-2.5 text-center font-semibold">
                        بدل (ب)
                      </th>
                      <th className="px-2.5 py-2.5 text-center font-semibold">
                        نص يوم (ن)
                      </th>
                      <th className="px-2.5 py-2.5 text-center font-semibold bg-slate-800">
                        تراكمي الإجازات
                      </th>
                      <th className="px-2.5 py-2.5 text-center font-semibold no-print">
                        {isReadOnly ? 'عرض الشهر' : 'تعديل الأيام'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {monthlyBreakdown.map((row, idx) => (
                      <tr
                        key={row.month}
                        className={
                          row.reachedAlert
                            ? 'bg-amber-50/50 dark:bg-amber-950/30'
                            : idx % 2 === 0
                            ? 'bg-white dark:bg-slate-900'
                            : 'bg-slate-50/40 dark:bg-slate-900/60'
                        }
                      >
                        <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                          <span>{row.monthName}</span>
                          {row.reachedAlert && (
                            <span
                              title="وصل للحد الأقصى خلال الشهر (3+ أيام)"
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 dark:text-amber-300"
                            >
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                              <span>حد أقصى</span>
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono-num text-emerald-700 dark:text-emerald-400 font-semibold">
                          {row.counts.H}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono-num text-sky-800 dark:text-sky-300 font-semibold">
                          {row.counts.A}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono-num text-amber-800 dark:text-amber-300 font-semibold">
                          {row.counts.E}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono-num text-rose-700 dark:text-rose-400 font-semibold">
                          {row.counts.G}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono-num text-indigo-700 dark:text-indigo-400 font-semibold">
                          {row.counts.M}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono-num text-slate-600 dark:text-slate-400">
                          {row.counts.F}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono-num text-teal-800 dark:text-teal-300 font-semibold">
                          {row.counts.R}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono-num text-violet-800 dark:text-violet-300 font-semibold">
                          {row.counts.P}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono-num text-orange-800 dark:text-orange-300 font-semibold">
                          {row.counts.I}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono-num text-cyan-800 dark:text-cyan-300 font-semibold">
                          {row.counts.B}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono-num text-fuchsia-800 dark:text-fuchsia-300 font-semibold">
                          {row.counts.N}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-mono-num font-bold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/70">
                          {row.cumulative.A + row.cumulative.E}
                        </td>
                        <td className="px-2.5 py-2.5 text-center no-print">
                          <button
                            type="button"
                            onClick={() => onJumpToMonth(row.month)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-300 cursor-pointer"
                          >
                            <span>فتح الشهر</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
