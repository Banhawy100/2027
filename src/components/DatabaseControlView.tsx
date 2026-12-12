import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Upload,
  AlertTriangle,
} from 'lucide-react';
import {
  INDEXED_DB_NAME,
  INDEXED_DB_QUOTA_BYTES,
  IndexedDbStorageStats,
  getIndexedDbStorageStats,
  requestPersistentStorageNow,
} from '../db/indexedDb';
import {
  EmployeeRecord,
  MultiYearAttendanceData,
  SUPPORTED_YEARS,
} from '../types/attendance';

interface DatabaseControlViewProps {
  employees: EmployeeRecord[];
  multiYearData: MultiYearAttendanceData;
  employeePhotos: Record<string, string>;
  isReadOnly?: boolean;
  onSyncLocalDatabase: () => Promise<void>;
  onRestoreBackup: (payload: {
    employees: unknown;
    multiYearData?: unknown;
    yearData?: unknown;
    employeePhotos?: unknown;
  }) => Promise<boolean>;
  onResetLocalDatabase: () => Promise<void>;
}

interface PendingRestorePreview {
  fileName: string;
  employeeCount: number;
  photoCount: number;
  exportedAt?: string;
  payload: {
    employees: unknown;
    multiYearData?: unknown;
    yearData?: unknown;
    employeePhotos?: unknown;
  };
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export const DatabaseControlView: React.FC<DatabaseControlViewProps> = ({
  employees,
  multiYearData,
  employeePhotos,
  isReadOnly = false,
  onSyncLocalDatabase,
  onRestoreBackup,
  onResetLocalDatabase,
}) => {
  const [stats, setStats] = useState<IndexedDbStorageStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [pendingRestore, setPendingRestore] =
    useState<PendingRestorePreview | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const next = await getIndexedDbStorageStats();
      setStats(next);
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    void refreshStats();
  }, [refreshStats, employees, multiYearData, employeePhotos]);

  const usedBytes = stats?.usedBytes ?? 0;
  const quotaBytes = stats?.quotaBytes ?? INDEXED_DB_QUOTA_BYTES;
  const usedPercent = Math.min(100, (usedBytes / quotaBytes) * 100);
  const remainingBytes = Math.max(0, quotaBytes - usedBytes);
  const photoCount = Object.keys(employeePhotos).length;

  const handleRequestPersist = async () => {
    setBusyAction('persist');
    setFeedback(null);
    try {
      const granted = await requestPersistentStorageNow();
      await refreshStats();
      setFeedback({
        type: granted ? 'success' : 'error',
        text: granted
          ? 'تم تفعيل الحماية الدائمة للتخزين المحلي بنجاح.'
          : 'المتصفح يدير التخزين تلقائياً حسب المساحة المتاحة على الجهاز.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleForceSync = async () => {
    if (isReadOnly) return;
    setBusyAction('sync');
    setFeedback(null);
    try {
      await onSyncLocalDatabase();
      await refreshStats();
      setFeedback({
        type: 'success',
        text: 'تم تحديث ومزامنة جميع السجلات والصور داخل قاعدة بيانات IndexedDB بنجاح.',
      });
    } catch {
      setFeedback({
        type: 'error',
        text: 'تعذر تحديث قاعدة البيانات المحلية.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportBackup = () => {
    setFeedback(null);
    const exportedYears = Object.keys(multiYearData)
      .map(Number)
      .filter((n) => Number.isInteger(n))
      .sort((a, b) => a - b);
    const payload = {
      app: 'Quality_Attendance_MultiYear',
      version: 2,
      years: exportedYears.length > 0 ? exportedYears : [...SUPPORTED_YEARS],
      exportedAt: new Date().toISOString(),
      employees,
      multiYearData,
      yearData: multiYearData[2027] || {},
      employeePhotos,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateTag = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `Quality_IndexedDB_Backup_${dateTag}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setFeedback({
      type: 'success',
      text: 'تم تصدير النسخة الاحتياطية الكاملة لجميع الأعوام المسجلة شاملة الموظفين وسجل الحضور والصور.',
    });
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFeedback(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const hasMultiYear =
          parsed.multiYearData && typeof parsed.multiYearData === 'object';
        const hasSingleYear =
          parsed.yearData && typeof parsed.yearData === 'object';

        if (
          !parsed ||
          typeof parsed !== 'object' ||
          !Array.isArray(parsed.employees) ||
          parsed.employees.length === 0 ||
          (!hasMultiYear && !hasSingleYear)
        ) {
          setFeedback({
            type: 'error',
            text: 'الملف المختار لا يطابق صيغة النسخة الاحتياطية لبرنامج الحضور.',
          });
          setPendingRestore(null);
          return;
        }

        const photosObj =
          parsed.employeePhotos && typeof parsed.employeePhotos === 'object'
            ? parsed.employeePhotos
            : {};

        setPendingRestore({
          fileName: file.name,
          employeeCount: parsed.employees.length,
          photoCount: Object.keys(photosObj).length,
          exportedAt:
            typeof parsed.exportedAt === 'string'
              ? parsed.exportedAt
              : undefined,
          payload: {
            employees: parsed.employees,
            multiYearData: hasMultiYear ? parsed.multiYearData : undefined,
            yearData: hasSingleYear ? parsed.yearData : undefined,
            employeePhotos: photosObj,
          },
        });
      } catch {
        setFeedback({
          type: 'error',
          text: 'تعذر قراءة ملف النسخة الاحتياطية. تأكد أنه ملف JSON صالح.',
        });
        setPendingRestore(null);
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || isReadOnly) return;
    setBusyAction('restore');
    setFeedback(null);
    try {
      const ok = await onRestoreBackup(pendingRestore.payload);
      await refreshStats();
      if (ok) {
        setFeedback({
          type: 'success',
          text: 'تمت استعادة النسخة الاحتياطية وحفظها في قاعدة البيانات المحلية بنجاح.',
        });
        setPendingRestore(null);
      } else {
        setFeedback({
          type: 'error',
          text: 'فشلت عملية استعادة البيانات. تأكد من سلامة الملف.',
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmReset = async () => {
    if (isReadOnly) return;
    setBusyAction('reset');
    setFeedback(null);
    try {
      await onResetLocalDatabase();
      await refreshStats();
      setConfirmReset(false);
      setFeedback({
        type: 'success',
        text: 'تم تصفير قاعدة البيانات المحلية وإعادتها للوضع الافتراضي.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top 4 KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            سعة التخزين المحلية (IndexedDB)
          </div>
          <div className="mt-1.5 font-mono-num text-xl sm:text-2xl font-extrabold text-blue-700 dark:text-blue-400">
            1.00 GB
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
            1,024 MB مخصصة محلياً
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            المساحة المستخدمة حالياً
          </div>
          <div className="mt-1.5 font-mono-num text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100">
            {loadingStats && !stats ? '...' : formatBytes(usedBytes)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
            متبقي {formatBytes(remainingBytes)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            سجلات الموظفين والحضور
          </div>
          <div className="mt-1.5 font-mono-num text-xl sm:text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
            {employees.length} موظف
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
            حجم السجلات {formatBytes(stats?.recordsBytes ?? 0)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            صور الموظفين المحفوظة
          </div>
          <div className="mt-1.5 font-mono-num text-xl sm:text-2xl font-extrabold text-violet-700 dark:text-violet-400">
            {photoCount} صورة
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
            حجم الصور {formatBytes(stats?.photosBytes ?? 0)}
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Storage Capacity & IndexedDB Engine Panel */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                حالة قاعدة البيانات المحلية (IndexedDB)
              </h2>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono-num">{INDEXED_DB_NAME}</span>
              <span aria-hidden="true">·</span>
              <span>
                {stats?.available === false
                  ? 'غير متاحة في هذا المتصفح'
                  : 'نشطة وجاهزة'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {stats?.persisted
                  ? 'تخزين دائم محمي من الحذف'
                  : 'تخزين متصفح قياسي'}
              </span>
              {stats?.browserQuotaBytes ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">
                    الحد الفعلي بالمتصفح: {formatBytes(stats.browserQuotaBytes)}
                  </span>
                </>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshStats()}
              disabled={loadingStats}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingStats ? 'animate-spin' : ''}`}
              />
              <span>تحديث القراءة</span>
            </button>

            <button
              type="button"
              onClick={() => void handleRequestPersist()}
              disabled={busyAction === 'persist' || stats?.persisted}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-xs font-semibold text-emerald-800 dark:text-emerald-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-default"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                {stats?.persisted
                  ? 'الحماية الدائمة مفعّلة'
                  : 'تفعيل الحماية الدائمة'}
              </span>
            </button>

            {!isReadOnly && (
              <button
                type="button"
                onClick={() => void handleForceSync()}
                disabled={busyAction === 'sync'}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <HardDrive className="w-3.5 h-3.5" />
                <span>
                  {busyAction === 'sync'
                    ? 'جاري الحفظ...'
                    : 'حفظ ومزامنة القاعدة الآن'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* 1 GB Usage Progress Bar */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
            <span>نسبة الاستهلاك من مساحة 1 جيجابايت</span>
            <span className="font-mono-num">
              {formatBytes(usedBytes)} / 1.00 GB ({usedPercent.toFixed(3)}%)
            </span>
          </div>
          <div
            className="w-full h-3 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-hidden border border-slate-200 dark:border-slate-700"
            role="progressbar"
            aria-valuenow={Number(usedPercent.toFixed(2))}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-300"
              style={{ width: `${Math.max(usedBytes > 0 ? 1 : 0, usedPercent)}%` }}
            />
          </div>
        </div>

        {/* Structured Details Table */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs sm:text-sm">
            <div className="space-y-1">
              <dt className="text-slate-500 dark:text-slate-400">
                مخزن السجلات (records)
              </dt>
              <dd className="font-semibold text-slate-900 dark:text-slate-100 font-mono-num">
                {employees.length} موظف · {Object.keys(multiYearData).length || SUPPORTED_YEARS.length} سنوات × 12 شهر ({formatBytes(stats?.recordsBytes ?? 0)})
              </dd>
            </div>
            <div className="space-y-1">
              <dt className="text-slate-500 dark:text-slate-400">
                مخزن الصور (photos)
              </dt>
              <dd className="font-semibold text-slate-900 dark:text-slate-100 font-mono-num">
                {stats?.photoCount ?? photoCount} صورة مرفقة ({formatBytes(stats?.photosBytes ?? 0)})
              </dd>
            </div>
            <div className="space-y-1">
              <dt className="text-slate-500 dark:text-slate-400">
                حالة النسخ والمزامنة
              </dt>
              <dd className="font-semibold text-slate-900 dark:text-slate-100">
                حفظ تلقائي فوري في المتصفح
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Backup, Restore & Reset Controls */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-5">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            النسخ الاحتياطي والتحكم في البيانات
          </h3>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            يمكنك تحميل نسخة احتياطية كاملة على جهازك تشمل جداول جميع الأعوام المسجلة وأرصدة الموظفين والصور، أو استعادتها لاحقاً.
          </p>
        </div>

        {isReadOnly && (
          <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-300">
            أنت في وضع العرض فقط (2027): يمكنك فحص القاعدة وتصدير النسخة الاحتياطية، بينما يتطلب الاستعادة أو التصفير الدخول بكلمة المرور الكاملة.
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>تصدير نسخة احتياطية كاملة (JSON)</span>
          </button>

          {!isReadOnly && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileSelected}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>استعادة من ملف نسخة احتياطية</span>
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>تصفير القاعدة المحلية</span>
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-2">
                  <span className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                    تأكيد مسح جميع البيانات المحلية والعودة للوضع الافتراضي؟
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleConfirmReset()}
                    disabled={busyAction === 'reset'}
                    className="px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === 'reset' ? 'جاري المسح...' : 'نعم، مسح الكل'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Inline Restore Preview & Confirmation */}
        {pendingRestore && !isReadOnly && (
          <div className="border-t border-slate-200 dark:border-slate-800 pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-1 text-xs sm:text-sm">
              <div className="font-bold text-slate-900 dark:text-slate-100">
                معاينة النسخة الاحتياطية: {pendingRestore.fileName}
              </div>
              <div className="text-slate-600 dark:text-slate-300 font-mono-num">
                {pendingRestore.employeeCount} موظف · {pendingRestore.photoCount} صورة
                {pendingRestore.exportedAt
                  ? ` · تاريخ التصدير: ${pendingRestore.exportedAt.slice(0, 10)}`
                  : ''}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleConfirmRestore()}
                disabled={busyAction === 'restore'}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {busyAction === 'restore'
                  ? 'جاري الاستعادة...'
                  : 'تأكيد الاستعادة واستبدال البيانات'}
              </button>
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
