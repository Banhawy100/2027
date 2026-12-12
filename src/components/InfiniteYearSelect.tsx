import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { MAX_SUPPORTED_YEAR, MIN_SUPPORTED_YEAR, isValidYear } from '../types/attendance';

interface InfiniteYearSelectProps {
  id?: string;
  value: number;
  onChange: (year: number) => void;
  minYear?: number;
  maxYear?: number;
}

const INITIAL_RADIUS = 25;
const LOAD_BATCH = 30;
const SCROLL_THRESHOLD_PX = 56;

export const InfiniteYearSelect: React.FC<InfiniteYearSelectProps> = ({
  id = 'year-selector',
  value,
  onChange,
  minYear = MIN_SUPPORTED_YEAR,
  maxYear = MAX_SUPPORTED_YEAR,
}) => {
  const [open, setOpen] = useState(false);
  const [rangeStart, setRangeStart] = useState(() =>
    Math.max(minYear, value - INITIAL_RADIUS)
  );
  const [rangeEnd, setRangeEnd] = useState(() =>
    Math.min(maxYear, value + INITIAL_RADIUS)
  );
  const [jumpInput, setJumpInput] = useState('');

  const containerRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const pendingPrependRef = useRef<{
    prevHeight: number;
    prevTop: number;
  } | null>(null);
  const shouldCenterOnOpenRef = useRef(false);

  const years = useMemo(() => {
    const arr: number[] = [];
    for (let y = rangeStart; y <= rangeEnd; y++) {
      arr.push(y);
    }
    return arr;
  }, [rangeStart, rangeEnd]);

  const openDropdown = () => {
    const start = Math.max(minYear, value - INITIAL_RADIUS);
    const end = Math.min(maxYear, value + INITIAL_RADIUS);
    setRangeStart(start);
    setRangeEnd(end);
    setJumpInput('');
    shouldCenterOnOpenRef.current = true;
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  // Center the selected year when the menu first opens
  useLayoutEffect(() => {
    if (!open || !shouldCenterOnOpenRef.current) return;
    shouldCenterOnOpenRef.current = false;

    const listEl = listRef.current;
    if (!listEl) return;
    const activeEl = listEl.querySelector<HTMLElement>(
      `[data-year="${value}"]`
    );
    if (activeEl) {
      listEl.scrollTop =
        activeEl.offsetTop - listEl.clientHeight / 2 + activeEl.clientHeight / 2;
    }
  }, [open, value, rangeStart, rangeEnd]);

  // Preserve visual scroll position after prepending earlier years at the top
  useLayoutEffect(() => {
    const pending = pendingPrependRef.current;
    const listEl = listRef.current;
    if (!pending || !listEl) return;
    pendingPrependRef.current = null;
    const delta = listEl.scrollHeight - pending.prevHeight;
    listEl.scrollTop = pending.prevTop + delta;
  }, [rangeStart]);

  const handleScroll = useCallback(() => {
    const el = listRef.current;
    if (!el) return;

    if (el.scrollTop < SCROLL_THRESHOLD_PX && rangeStart > minYear) {
      if (!pendingPrependRef.current) {
        pendingPrependRef.current = {
          prevHeight: el.scrollHeight,
          prevTop: el.scrollTop,
        };
        setRangeStart((prev) => Math.max(minYear, prev - LOAD_BATCH));
      }
    }

    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceToBottom < SCROLL_THRESHOLD_PX && rangeEnd < maxYear) {
      setRangeEnd((prev) => Math.min(maxYear, prev + LOAD_BATCH));
    }
  }, [rangeStart, rangeEnd, minYear, maxYear]);

  const handleSelectYear = (year: number) => {
    onChange(year);
    setOpen(false);
  };

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(jumpInput.trim());
    if (isValidYear(parsed) && parsed >= minYear && parsed <= maxYear) {
      handleSelectYear(parsed);
    }
  };

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openDropdown())}
        className="inline-flex items-center justify-between gap-2 px-3 py-2.5 sm:py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 font-mono-num text-sm font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 cursor-pointer min-w-[92px] transition-colors"
      >
        <span>{value}</span>
        <ChevronDown
          className={`w-4 h-4 text-slate-500 dark:text-slate-400 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute top-full mt-1.5 right-0 z-50 w-44 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
          <form
            onSubmit={handleJumpSubmit}
            className="p-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-1.5 bg-slate-50/70 dark:bg-slate-950/60"
          >
            <input
              type="number"
              inputMode="numeric"
              min={minYear}
              max={maxYear}
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              placeholder="اكتب السنة..."
              aria-label="الانتقال إلى سنة محددة"
              className="w-full min-w-0 px-2 py-1 text-xs font-mono-num rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-sans focus:outline-none focus:border-blue-600 dark:focus:border-blue-500"
            />
            {isValidYear(Number(jumpInput.trim())) && (
              <button
                type="submit"
                className="px-2 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                انتقال
              </button>
            )}
          </form>

          <div
            ref={listRef}
            role="listbox"
            aria-label="قائمة الأعوام"
            onScroll={handleScroll}
            className="max-h-64 overflow-y-auto py-1 ledger-scroll"
          >
            {years.map((yr) => {
              const isSelected = yr === value;
              return (
                <button
                  key={yr}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-year={yr}
                  onClick={() => handleSelectYear(yr)}
                  className={`w-full px-3 py-2 flex items-center justify-between text-right font-mono-num text-sm transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 font-extrabold'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold'
                  }`}
                >
                  <span>{yr}</span>
                  {isSelected && <Check className="w-4 h-4 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
