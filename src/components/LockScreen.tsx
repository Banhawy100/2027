import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  Cloud,
  CloudCheck,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';

export type AccessMode = 'admin' | 'viewer';

interface LockScreenProps {
  onUnlock: (mode: AccessMode) => void;
  user: User | null;
  authError: string | null;
  onSignInGoogle: () => Promise<void>;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const ADMIN_PASSCODE = '000000';
const VIEWER_PASSCODE = '2027';

export const LockScreen: React.FC<LockScreenProps> = ({
  onUnlock,
  user,
  authError,
  onSignInGoogle,
  theme,
  onToggleTheme,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = password.trim();
    if (trimmed === ADMIN_PASSCODE) {
      setErrorMsg(null);
      onUnlock('admin');
    } else if (trimmed === VIEWER_PASSCODE) {
      setErrorMsg(null);
      onUnlock('viewer');
    } else {
      setErrorMsg('كلمة المرور غير صحيحة. يرجى إدخال الرقم الصحيح للمتابعة.');
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-between px-4 py-6 sm:py-10 sm:px-6 transition-colors"
    >
      <div className="w-full max-w-xl mx-auto flex justify-end pb-4">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'تفعيل الوضع النهاري' : 'تفعيل الوضع الليلي'}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-4 h-4 text-amber-400" />
              <span>الوضع النهاري</span>
            </>
          ) : (
            <>
              <Moon className="w-4 h-4 text-slate-600" />
              <span>الوضع الليلي</span>
            </>
          )}
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center">
        <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-11">
          <div className="text-center space-y-3.5 sm:space-y-4 pb-6 sm:pb-8 border-b border-slate-100 dark:border-slate-800">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center mx-auto">
              <ShieldCheck className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-slate-100 leading-tight text-balance">
              حضور وانصراف فريق الجودة (2024 – 2027)
            </h1>

            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              منظومة متابعة الحضور اليومي والإجازات الاعتيادية والعارضة والأرصدة
              السنوية لفريق الجودة للأعوام 2024 حتى 2027
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div className="space-y-2">
              <label
                htmlFor="program-password"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
              >
                كلمة مرور الدخول
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 dark:text-slate-500">
                  <KeyRound className="w-5 h-5" />
                </div>
                <input
                  id="program-password"
                  type={showPassword ? 'text' : 'password'}
                  inputMode="numeric"
                  autoFocus
                  autoComplete="off"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="أدخل كلمة المرور..."
                  className={`w-full pr-11 pl-12 py-3.5 text-base font-mono-num tracking-widest bg-slate-50 dark:bg-slate-950 border rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:tracking-normal placeholder:font-sans focus:outline-none focus:ring-2 transition-colors ${
                    errorMsg
                      ? 'border-rose-400 dark:border-rose-500 focus:ring-rose-200 dark:focus:ring-rose-900/50 bg-rose-50/40 dark:bg-rose-950/30'
                      : 'border-slate-200 dark:border-slate-700 focus:border-blue-600 dark:focus:border-blue-500 focus:ring-blue-100 dark:focus:ring-blue-900/40'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={
                    showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'
                  }
                  className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-5 h-5" />
                  ) : (
                    <Eye className="w-5 h-5" />
                  )}
                </button>
              </div>
              {errorMsg && (
                <p
                  role="alert"
                  className="text-sm font-medium text-rose-600 dark:text-rose-400 pt-1"
                >
                  {errorMsg}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full flex items-center justify-center gap-2.5 py-3.5 px-6 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white font-semibold text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 dark:focus-visible:outline-blue-500 cursor-pointer"
            >
              <LogIn className="w-5 h-5" />
              <span>دخول إلى صفحة تسجيل البيانات</span>
            </button>
          </form>

          <div className="mt-7 pt-6 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
            {user ? (
              <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                <CloudCheck className="w-4 h-4 shrink-0" />
                <span className="truncate max-w-[260px]">
                  متصل بالمزامنة السحابية: {user.email}
                </span>
              </div>
            ) : (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                يمكنك ربط حساب Google لحفظ البيانات سحابياً عبر الأجهزة
              </span>
            )}

            {!user && (
              <button
                type="button"
                onClick={() => void onSignInGoogle()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Cloud className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>ربط حساب Google</span>
              </button>
            )}
          </div>

          {authError && (
            <p className="mt-3 text-xs text-rose-600 dark:text-rose-400 text-center">
              {authError}
            </p>
          )}
        </div>
      </div>

      <footer className="text-center text-xs text-slate-400 dark:text-slate-500 pt-6">
        <span>إدارة الجودة</span>
        <span aria-hidden="true" className="mx-2">
          ·
        </span>
        <span>سجل الحضور السنوي 2024 – 2027</span>
      </footer>
    </div>
  );
};
