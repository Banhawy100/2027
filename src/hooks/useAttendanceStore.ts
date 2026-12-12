import { useCallback, useEffect, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  WriteBatch,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../firebase';
import {
  clearAttendanceIndexedDB,
  ensureIndexedDbConfig,
  loadAllFromIndexedDB,
  saveAllPhotosToIndexedDB,
  saveEmployeesToIndexedDB,
  saveMultiYearDataToIndexedDB,
} from '../db/indexedDb';
import {
  AttendanceChar,
  DEFAULT_EMPLOYEES,
  DEFAULT_YEAR,
  EmployeeRecord,
  MultiYearAttendanceData,
  SUPPORTED_YEARS,
  YearAttendanceData,
  createInitialMultiYearData,
  createInitialYearData,
  generateEmployeeCode,
  getDayInfo,
  getDaysInMonth,
  getEmployeeMonthDocId,
  isValidYear,
  normalizeDayString,
  setCharAt,
} from '../types/attendance';

const LS_EMPLOYEES_KEY = 'quality_2027_employees_v1';
const LS_YEAR_DATA_KEY = 'quality_2027_year_data_v1';
const LS_MULTI_YEAR_DATA_KEY = 'quality_2027_multi_year_data_v1';
const LS_PHOTOS_KEY = 'quality_2027_employee_photos_v1';

async function commitInChunks(
  operations: ((batch: WriteBatch) => void)[],
  chunkSize: number = 400
): Promise<void> {
  for (let i = 0; i < operations.length; i += chunkSize) {
    const batch = writeBatch(db);
    const slice = operations.slice(i, i + chunkSize);
    for (const op of slice) {
      op(batch);
    }
    await batch.commit();
  }
}

function sanitizePhotos(parsed: unknown): Record<string, string> {
  if (!parsed || typeof parsed !== 'object') return {};
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(parsed)) {
    if (typeof v === 'string' && v.startsWith('data:image/')) {
      clean[k] = v;
    }
  }
  return clean;
}

function loadLocalPhotos(): Record<string, string> {
  try {
    const raw = localStorage.getItem(LS_PHOTOS_KEY);
    if (!raw) return {};
    return sanitizePhotos(JSON.parse(raw));
  } catch {
    return {};
  }
}

function sanitizeEmployees(parsed: unknown): EmployeeRecord[] {
  if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_EMPLOYEES;
  return parsed
    .map((item, idx) => ({
      code:
        typeof item?.code === 'string' && /^[a-zA-Z0-9_-]{2,40}$/.test(item.code)
          ? item.code
          : `emp_${idx + 1}`,
      order:
        typeof item?.order === 'number' && Number.isFinite(item.order)
          ? item.order
          : idx + 1,
      name:
        typeof item?.name === 'string' && item.name.trim().length > 0
          ? item.name.trim().slice(0, 60)
          : `Employee ${idx + 1}`,
      annualBalance:
        typeof item?.annualBalance === 'number' &&
        Number.isFinite(item.annualBalance) &&
        item.annualBalance >= 0 &&
        item.annualBalance <= 365
          ? item.annualBalance
          : 21,
      casualBalance:
        typeof item?.casualBalance === 'number' &&
        Number.isFinite(item.casualBalance) &&
        item.casualBalance >= 0 &&
        item.casualBalance <= 365
          ? item.casualBalance
          : 7,
    }))
    .sort((a, b) => a.order - b.order);
}

function loadLocalEmployees(): EmployeeRecord[] {
  try {
    const raw = localStorage.getItem(LS_EMPLOYEES_KEY);
    if (!raw) return DEFAULT_EMPLOYEES;
    return sanitizeEmployees(JSON.parse(raw));
  } catch {
    return DEFAULT_EMPLOYEES;
  }
}

function sanitizeYearData(
  parsed: unknown,
  emps: EmployeeRecord[],
  year: number = DEFAULT_YEAR
): YearAttendanceData {
  const base = createInitialYearData(emps, year);
  if (!parsed || typeof parsed !== 'object') return base;
  const parsedObj = parsed as Record<string, unknown>;
  for (let m = 1; m <= 12; m++) {
    const days = getDaysInMonth(year, m);
    const monthObj = parsedObj[m];
    if (monthObj && typeof monthObj === 'object') {
      const monthRecord = monthObj as Record<string, unknown>;
      for (const emp of emps) {
        const val = monthRecord[emp.code];
        base[m][emp.code] = normalizeDayString(
          typeof val === 'string' ? val : undefined,
          days
        );
      }
    }
  }
  return base;
}

function sanitizeMultiYearData(
  parsed: unknown,
  emps: EmployeeRecord[],
  legacy2027?: unknown
): MultiYearAttendanceData {
  const base = createInitialMultiYearData(emps);
  if (parsed && typeof parsed === 'object') {
    const parsedObj = parsed as Record<string, unknown>;
    for (const [rawKey, rawYearVal] of Object.entries(parsedObj)) {
      const y = Number(rawKey);
      if (isValidYear(y) && rawYearVal && typeof rawYearVal === 'object') {
        base[y] = sanitizeYearData(rawYearVal, emps, y);
      }
    }
  } else if (legacy2027 && typeof legacy2027 === 'object') {
    base[DEFAULT_YEAR] = sanitizeYearData(legacy2027, emps, DEFAULT_YEAR);
  }
  return base;
}

function loadLocalMultiYearData(emps: EmployeeRecord[]): MultiYearAttendanceData {
  try {
    const multiRaw = localStorage.getItem(LS_MULTI_YEAR_DATA_KEY);
    if (multiRaw) {
      return sanitizeMultiYearData(JSON.parse(multiRaw), emps);
    }
    const legacyRaw = localStorage.getItem(LS_YEAR_DATA_KEY);
    if (legacyRaw) {
      return sanitizeMultiYearData(null, emps, JSON.parse(legacyRaw));
    }
    return createInitialMultiYearData(emps);
  } catch {
    return createInitialMultiYearData(emps);
  }
}

export function useAttendanceStore() {
  const [employees, setEmployees] = useState<EmployeeRecord[]>(loadLocalEmployees);
  const [multiYearData, setMultiYearData] = useState<MultiYearAttendanceData>(
    () => loadLocalMultiYearData(loadLocalEmployees())
  );
  const [employeePhotos, setEmployeePhotos] = useState<Record<string, string>>(
    loadLocalPhotos
  );
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const employeesRef = useRef(employees);
  employeesRef.current = employees;
  const multiYearDataRef = useRef(multiYearData);
  multiYearDataRef.current = multiYearData;
  const employeePhotosRef = useRef(employeePhotos);
  employeePhotosRef.current = employeePhotos;

  const idbHydratedRef = useRef(false);
  const localEditedBeforeHydrationRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function hydrateIndexedDB() {
      await ensureIndexedDbConfig();
      const idbData = await loadAllFromIndexedDB();
      if (cancelled) return;

      if (localEditedBeforeHydrationRef.current) {
        idbHydratedRef.current = true;
        await Promise.all([
          saveEmployeesToIndexedDB(employeesRef.current),
          saveMultiYearDataToIndexedDB(multiYearDataRef.current),
          saveAllPhotosToIndexedDB(employeePhotosRef.current),
        ]);
        return;
      }

      const isCloudSession = Boolean(auth.currentUser?.emailVerified);
      const resolvedEmployees =
        !isCloudSession && idbData.employees && idbData.employees.length > 0
          ? sanitizeEmployees(idbData.employees)
          : employeesRef.current;

      if (!isCloudSession) {
        if (idbData.employees && idbData.employees.length > 0) {
          setEmployees(resolvedEmployees);
        } else {
          await saveEmployeesToIndexedDB(resolvedEmployees);
        }

        if (idbData.multiYearData) {
          const cleanMulti = sanitizeMultiYearData(
            idbData.multiYearData,
            resolvedEmployees
          );
          setMultiYearData(cleanMulti);
        } else if (idbData.yearData) {
          const cleanMulti = sanitizeMultiYearData(
            null,
            resolvedEmployees,
            idbData.yearData
          );
          setMultiYearData(cleanMulti);
          await saveMultiYearDataToIndexedDB(cleanMulti);
        } else {
          await saveMultiYearDataToIndexedDB(multiYearDataRef.current);
        }
      }

      if (idbData.photos && Object.keys(idbData.photos).length > 0) {
        setEmployeePhotos(sanitizePhotos(idbData.photos));
      } else if (Object.keys(employeePhotosRef.current).length > 0) {
        await saveAllPhotosToIndexedDB(employeePhotosRef.current);
      }

      idbHydratedRef.current = true;
    }

    void hydrateIndexedDB();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LS_PHOTOS_KEY, JSON.stringify(employeePhotos));
    } catch {
      // ignore localStorage 5MB quota errors; IndexedDB holds up to 1 GB
    }
    if (idbHydratedRef.current) {
      void saveAllPhotosToIndexedDB(employeePhotos);
    }
  }, [employeePhotos]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_EMPLOYEES_KEY, JSON.stringify(employees));
    } catch {
      // ignore storage quota errors
    }
    if (idbHydratedRef.current) {
      void saveEmployeesToIndexedDB(employees);
    }
  }, [employees]);

  useEffect(() => {
    try {
      localStorage.setItem(
        LS_MULTI_YEAR_DATA_KEY,
        JSON.stringify(multiYearData)
      );
      localStorage.setItem(
        LS_YEAR_DATA_KEY,
        JSON.stringify(multiYearData[DEFAULT_YEAR] || {})
      );
    } catch {
      // ignore storage quota errors
    }
    if (idbHydratedRef.current) {
      void saveMultiYearDataToIndexedDB(multiYearData);
    }
  }, [multiYearData]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      return;
    }

    const uid = user.uid;
    let isCancelled = false;
    let unsubEmployees: (() => void) | null = null;
    let unsubMonths: (() => void) | null = null;

    async function initAndSubscribe() {
      setCloudLoading(true);
      const workspacePath = `workspaces/${uid}`;
      try {
        const wsRef = doc(db, 'workspaces', uid);
        const wsSnap = await getDoc(wsRef);

        if (!wsSnap.exists()) {
          const ops: ((batch: WriteBatch) => void)[] = [];
          ops.push((batch) => {
            batch.set(wsRef, {
              ownerId: uid,
              year: DEFAULT_YEAR,
              title: 'حضور وانصراف فريق الجودة (2024 - 2027)',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });

          const currentEmps = employeesRef.current;
          const currentMulti = multiYearDataRef.current;

          for (const emp of currentEmps) {
            const empRef = doc(db, 'workspaces', uid, 'employees', emp.code);
            ops.push((batch) => {
              batch.set(empRef, {
                ownerId: uid,
                code: emp.code,
                order: emp.order,
                name: emp.name.slice(0, 60),
                annualBalance: Math.max(0, Math.min(365, emp.annualBalance)),
                casualBalance: Math.max(0, Math.min(365, emp.casualBalance)),
                updatedAt: serverTimestamp(),
              });
            });

            for (const y of SUPPORTED_YEARS) {
              for (let m = 1; m <= 12; m++) {
                const days = getDaysInMonth(y, m);
                const recId = getEmployeeMonthDocId(emp.code, m, y);
                const recRef = doc(
                  db,
                  'workspaces',
                  uid,
                  'employeeMonths',
                  recId
                );
                ops.push((batch) => {
                  batch.set(recRef, {
                    ownerId: uid,
                    employeeId: emp.code,
                    month: m,
                    year: y,
                    days: normalizeDayString(
                      currentMulti[y]?.[m]?.[emp.code],
                      days
                    ),
                    updatedAt: serverTimestamp(),
                  });
                });
              }
            }
          }

          await commitInChunks(ops);
        } else {
          // Ensure employeeMonths exist if upgrading from an earlier workspace
          const emCheck = await getDocs(
            query(
              collection(db, 'workspaces', uid, 'employeeMonths'),
              where('ownerId', '==', uid),
              limit(1)
            )
          );
          if (emCheck.empty) {
            const ops: ((batch: WriteBatch) => void)[] = [];
            for (const emp of employeesRef.current) {
              for (const y of SUPPORTED_YEARS) {
                for (let m = 1; m <= 12; m++) {
                  const days = getDaysInMonth(y, m);
                  const recId = getEmployeeMonthDocId(emp.code, m, y);
                  ops.push((batch) => {
                    batch.set(
                      doc(db, 'workspaces', uid, 'employeeMonths', recId),
                      {
                        ownerId: uid,
                        employeeId: emp.code,
                        month: m,
                        year: y,
                        days: normalizeDayString(
                          multiYearDataRef.current[y]?.[m]?.[emp.code],
                          days
                        ),
                        updatedAt: serverTimestamp(),
                      }
                    );
                  });
                }
              }
            }
            await commitInChunks(ops);
          }
        }

        if (isCancelled) return;

        const empListPath = `${workspacePath}/employees`;
        const empListQuery = query(
          collection(db, 'workspaces', uid, 'employees'),
          where('ownerId', '==', uid),
          limit(200)
        );
        unsubEmployees = onSnapshot(
          empListQuery,
          (snapshot) => {
            const loaded: EmployeeRecord[] = snapshot.docs
              .map((d) => {
                const data = d.data();
                return {
                  code: String(data.code || d.id),
                  order: Number(data.order || 1),
                  name: String(data.name || ''),
                  annualBalance: Number(data.annualBalance ?? 21),
                  casualBalance: Number(data.casualBalance ?? 7),
                };
              })
              .sort((a, b) => a.order - b.order);

            if (loaded.length > 0) {
              setEmployees(loaded);
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, empListPath);
          }
        );

        const monthListPath = `${workspacePath}/employeeMonths`;
        const monthListQuery = query(
          collection(db, 'workspaces', uid, 'employeeMonths'),
          where('ownerId', '==', uid),
          limit(10000)
        );
        unsubMonths = onSnapshot(
          monthListQuery,
          (snapshot) => {
            if (snapshot.empty) return;
            setMultiYearData((prev) => {
              const next: MultiYearAttendanceData = { ...prev };
              const knownYears = new Set<number>([
                ...SUPPORTED_YEARS,
                ...Object.keys(next).map(Number).filter(isValidYear),
              ]);
              for (const y of knownYears) {
                const yearObj: YearAttendanceData = { ...(next[y] || {}) };
                for (let m = 1; m <= 12; m++) {
                  yearObj[m] = { ...(yearObj[m] || {}) };
                }
                next[y] = yearObj;
              }
              snapshot.docs.forEach((d) => {
                const data = d.data();
                const y = Number(data.year || DEFAULT_YEAR);
                const m = Number(data.month);
                const empId = String(data.employeeId || '');
                if (isValidYear(y) && m >= 1 && m <= 12 && empId) {
                  if (!next[y]) {
                    next[y] = createInitialYearData(employeesRef.current, y);
                  } else if (!next[y][m]) {
                    next[y][m] = {};
                  }
                  const days = getDaysInMonth(y, m);
                  next[y][m][empId] = normalizeDayString(
                    typeof data.days === 'string' ? data.days : undefined,
                    days
                  );
                }
              });
              return next;
            });
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, monthListPath);
          }
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, workspacePath);
      } finally {
        if (!isCancelled) {
          setCloudLoading(false);
        }
      }
    }

    void initAndSubscribe();

    return () => {
      isCancelled = true;
      if (unsubEmployees) unsubEmployees();
      if (unsubMonths) unsubMonths();
    };
  }, [authReady, user]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'تعذر تسجيل الدخول عبر Google';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('تعذر إتمام تسجيل الدخول عبر Google. يرجى المحاولة مجدداً.');
      }
    }
  }, []);

  const signOutGoogle = useCallback(async () => {
    try {
      await signOut(auth);
    } catch {
      // ignore
    }
  }, []);

  const updateAttendanceCell = useCallback(
    async (
      year: number,
      month: number,
      empCode: string,
      day: number,
      char: AttendanceChar
    ) => {
      const days = getDaysInMonth(year, month);
      const currentStr = normalizeDayString(
        multiYearDataRef.current[year]?.[month]?.[empCode],
        days
      );
      const nextStr = setCharAt(currentStr, day - 1, char);
      if (nextStr === currentStr) return;

      localEditedBeforeHydrationRef.current = true;
      setMultiYearData((prev) => ({
        ...prev,
        [year]: {
          ...(prev[year] || {}),
          [month]: {
            ...(prev[year]?.[month] || {}),
            [empCode]: nextStr,
          },
        },
      }));

      const currentUser = auth.currentUser;
      if (currentUser && currentUser.emailVerified) {
        const recId = getEmployeeMonthDocId(empCode, month, year);
        const path = `workspaces/${currentUser.uid}/employeeMonths/${recId}`;
        const docRef = doc(
          db,
          'workspaces',
          currentUser.uid,
          'employeeMonths',
          recId
        );
        setCloudSyncing(true);
        try {
          await updateDoc(docRef, {
            days: nextStr,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          if (msg.includes('No document to update') || msg.includes('not-found')) {
            try {
              await setDoc(docRef, {
                ownerId: currentUser.uid,
                employeeId: empCode,
                month,
                year,
                days: nextStr,
                updatedAt: serverTimestamp(),
              });
            } catch (createErr) {
              handleFirestoreError(createErr, OperationType.CREATE, path);
            }
          } else {
            handleFirestoreError(error, OperationType.UPDATE, path);
          }
        } finally {
          setCloudSyncing(false);
        }
      }
    },
    []
  );

  const batchUpdateMonth = useCallback(
    async (
      year: number,
      month: number,
      mode: 'fill_fridays' | 'fill_present_empty' | 'clear_month'
    ) => {
      const days = getDaysInMonth(year, month);
      const prevMonth = multiYearDataRef.current[year]?.[month] || {};
      const nextMonth: Record<string, string> = { ...prevMonth };
      const currentEmps = employeesRef.current;

      for (const emp of currentEmps) {
        const currentStr = normalizeDayString(prevMonth[emp.code], days);
        let result = '';
        for (let d = 1; d <= days; d++) {
          const existingChar = currentStr[d - 1] as AttendanceChar;
          const { isFriday } = getDayInfo(year, month, d);

          if (mode === 'clear_month') {
            result += '_';
          } else if (mode === 'fill_fridays') {
            result += isFriday ? 'F' : existingChar;
          } else {
            if (existingChar === '_') {
              result += isFriday ? 'F' : 'H';
            } else {
              result += existingChar;
            }
          }
        }
        nextMonth[emp.code] = result;
      }

      localEditedBeforeHydrationRef.current = true;
      setMultiYearData((prev) => ({
        ...prev,
        [year]: {
          ...(prev[year] || {}),
          [month]: nextMonth,
        },
      }));

      const currentUser = auth.currentUser;
      if (currentUser && currentUser.emailVerified) {
        const path = `workspaces/${currentUser.uid}/employeeMonths`;
        setCloudSyncing(true);
        try {
          const ops = currentEmps.map((emp) => (batch: WriteBatch) => {
            const recId = getEmployeeMonthDocId(emp.code, month, year);
            batch.set(
              doc(db, 'workspaces', currentUser.uid, 'employeeMonths', recId),
              {
                ownerId: currentUser.uid,
                employeeId: emp.code,
                month,
                year,
                days: nextMonth[emp.code],
                updatedAt: serverTimestamp(),
              }
            );
          });
          await commitInChunks(ops);
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, path);
        } finally {
          setCloudSyncing(false);
        }
      }
    },
    []
  );

  const updateEmployee = useCallback(
    async (
      empCode: string,
      patch: { name?: string; annualBalance?: number; casualBalance?: number }
    ) => {
      const cleanName =
        patch.name !== undefined ? patch.name.trim().slice(0, 60) : undefined;
      const cleanAnnual =
        patch.annualBalance !== undefined
          ? Math.max(0, Math.min(365, Math.round(patch.annualBalance)))
          : undefined;
      const cleanCasual =
        patch.casualBalance !== undefined
          ? Math.max(0, Math.min(365, Math.round(patch.casualBalance)))
          : undefined;

      localEditedBeforeHydrationRef.current = true;
      setEmployees((prev) =>
        prev.map((emp) => {
          if (emp.code !== empCode) return emp;
          return {
            ...emp,
            name: cleanName && cleanName.length > 0 ? cleanName : emp.name,
            annualBalance:
              cleanAnnual !== undefined ? cleanAnnual : emp.annualBalance,
            casualBalance:
              cleanCasual !== undefined ? cleanCasual : emp.casualBalance,
          };
        })
      );

      const currentUser = auth.currentUser;
      if (currentUser && currentUser.emailVerified) {
        const path = `workspaces/${currentUser.uid}/employees/${empCode}`;
        const firestorePatch: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (cleanName && cleanName.length > 0) firestorePatch.name = cleanName;
        if (cleanAnnual !== undefined)
          firestorePatch.annualBalance = cleanAnnual;
        if (cleanCasual !== undefined)
          firestorePatch.casualBalance = cleanCasual;

        setCloudSyncing(true);
        try {
          await updateDoc(
            doc(db, 'workspaces', currentUser.uid, 'employees', empCode),
            firestorePatch
          );
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        } finally {
          setCloudSyncing(false);
        }
      }
    },
    []
  );

  const addEmployee = useCallback(
    async (
      name: string,
      annualBalance: number = 21,
      casualBalance: number = 7
    ): Promise<EmployeeRecord | null> => {
      const cleanName = name.trim().slice(0, 60);
      if (!cleanName) return null;
      if (employeesRef.current.length >= 200) return null;

      const maxOrder = employeesRef.current.reduce(
        (max, emp) => Math.max(max, emp.order),
        0
      );
      const nextOrder = Math.min(200, maxOrder + 1);
      const code = generateEmployeeCode();
      const safeAnnual = Math.max(0, Math.min(365, Math.round(annualBalance)));
      const safeCasual = Math.max(0, Math.min(365, Math.round(casualBalance)));

      const newEmp: EmployeeRecord = {
        code,
        order: nextOrder,
        name: cleanName,
        annualBalance: safeAnnual,
        casualBalance: safeCasual,
      };

      const knownYears = Array.from(
        new Set<number>([
          ...SUPPORTED_YEARS,
          ...Object.keys(multiYearDataRef.current).map(Number).filter(isValidYear),
        ])
      );

      localEditedBeforeHydrationRef.current = true;
      setEmployees((prev) => [...prev, newEmp]);
      setMultiYearData((prev) => {
        const next: MultiYearAttendanceData = { ...prev };
        for (const y of knownYears) {
          const yearObj: YearAttendanceData = { ...(next[y] || {}) };
          for (let m = 1; m <= 12; m++) {
            const days = getDaysInMonth(y, m);
            yearObj[m] = {
              ...(yearObj[m] || {}),
              [code]: '_'.repeat(days),
            };
          }
          next[y] = yearObj;
        }
        return next;
      });

      const currentUser = auth.currentUser;
      if (currentUser && currentUser.emailVerified) {
        const path = `workspaces/${currentUser.uid}/employees/${code}`;
        setCloudSyncing(true);
        try {
          const ops: ((batch: WriteBatch) => void)[] = [];
          ops.push((batch) => {
            batch.set(
              doc(db, 'workspaces', currentUser.uid, 'employees', code),
              {
                ownerId: currentUser.uid,
                code,
                order: nextOrder,
                name: cleanName,
                annualBalance: safeAnnual,
                casualBalance: safeCasual,
                updatedAt: serverTimestamp(),
              }
            );
          });
          for (const y of knownYears) {
            for (let m = 1; m <= 12; m++) {
              const days = getDaysInMonth(y, m);
              const recId = getEmployeeMonthDocId(code, m, y);
              ops.push((batch) => {
                batch.set(
                  doc(db, 'workspaces', currentUser.uid, 'employeeMonths', recId),
                  {
                    ownerId: currentUser.uid,
                    employeeId: code,
                    month: m,
                    year: y,
                    days: '_'.repeat(days),
                    updatedAt: serverTimestamp(),
                  }
                );
              });
            }
          }
          await commitInChunks(ops);
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        } finally {
          setCloudSyncing(false);
        }
      }

      return newEmp;
    },
    []
  );

  const setEmployeePhoto = useCallback((empCode: string, dataUrl: string) => {
    if (!dataUrl.startsWith('data:image/')) return;
    localEditedBeforeHydrationRef.current = true;
    const nextPhotos = {
      ...employeePhotosRef.current,
      [empCode]: dataUrl,
    };
    employeePhotosRef.current = nextPhotos;
    setEmployeePhotos(nextPhotos);
    void ensureIndexedDbConfig().then(() => saveAllPhotosToIndexedDB(nextPhotos));
  }, []);

  const removeEmployeePhoto = useCallback((empCode: string) => {
    localEditedBeforeHydrationRef.current = true;
    if (!(empCode in employeePhotosRef.current)) return;
    const nextPhotos = { ...employeePhotosRef.current };
    delete nextPhotos[empCode];
    employeePhotosRef.current = nextPhotos;
    setEmployeePhotos(nextPhotos);
    void ensureIndexedDbConfig().then(() => saveAllPhotosToIndexedDB(nextPhotos));
  }, []);

  const removeEmployee = useCallback(async (empCode: string) => {
    const knownYears = Array.from(
      new Set<number>([
        ...SUPPORTED_YEARS,
        ...Object.keys(multiYearDataRef.current).map(Number).filter(isValidYear),
      ])
    );

    localEditedBeforeHydrationRef.current = true;
    setEmployees((prev) => prev.filter((emp) => emp.code !== empCode));
    setEmployeePhotos((prev) => {
      if (!(empCode in prev)) return prev;
      const copy = { ...prev };
      delete copy[empCode];
      return copy;
    });
    setMultiYearData((prev) => {
      const next: MultiYearAttendanceData = { ...prev };
      for (const rawKey of Object.keys(next)) {
        const y = Number(rawKey);
        if (!next[y]) continue;
        const yearObj: YearAttendanceData = { ...next[y] };
        for (let m = 1; m <= 12; m++) {
          if (yearObj[m] && empCode in yearObj[m]) {
            const copy = { ...yearObj[m] };
            delete copy[empCode];
            yearObj[m] = copy;
          }
        }
        next[y] = yearObj;
      }
      return next;
    });

    const currentUser = auth.currentUser;
    if (currentUser && currentUser.emailVerified) {
      const path = `workspaces/${currentUser.uid}/employees/${empCode}`;
      setCloudSyncing(true);
      try {
        const ops: ((batch: WriteBatch) => void)[] = [];
        ops.push((batch) => {
          batch.delete(
            doc(db, 'workspaces', currentUser.uid, 'employees', empCode)
          );
        });
        for (const y of knownYears) {
          for (let m = 1; m <= 12; m++) {
            const recId = getEmployeeMonthDocId(empCode, m, y);
            ops.push((batch) => {
              batch.delete(
                doc(db, 'workspaces', currentUser.uid, 'employeeMonths', recId)
              );
            });
          }
        }
        await commitInChunks(ops);
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      } finally {
        setCloudSyncing(false);
      }
    }
  }, []);

  const applyDefaultBalancesToAll = useCallback(
    async (annualBalance: number, casualBalance: number) => {
      const safeAnnual = Math.max(0, Math.min(365, Math.round(annualBalance)));
      const safeCasual = Math.max(0, Math.min(365, Math.round(casualBalance)));

      localEditedBeforeHydrationRef.current = true;
      setEmployees((prev) =>
        prev.map((emp) => ({
          ...emp,
          annualBalance: safeAnnual,
          casualBalance: safeCasual,
        }))
      );

      const currentUser = auth.currentUser;
      if (currentUser && currentUser.emailVerified) {
        const path = `workspaces/${currentUser.uid}/employees`;
        setCloudSyncing(true);
        try {
          const ops = employeesRef.current.map((emp) => (batch: WriteBatch) => {
            batch.update(
              doc(db, 'workspaces', currentUser.uid, 'employees', emp.code),
              {
                annualBalance: safeAnnual,
                casualBalance: safeCasual,
                updatedAt: serverTimestamp(),
              }
            );
          });
          await commitInChunks(ops);
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        } finally {
          setCloudSyncing(false);
        }
      }
    },
    []
  );

  const syncLocalDatabase = useCallback(async () => {
    await ensureIndexedDbConfig();
    await Promise.all([
      saveEmployeesToIndexedDB(employeesRef.current),
      saveMultiYearDataToIndexedDB(multiYearDataRef.current),
      saveAllPhotosToIndexedDB(employeePhotosRef.current),
    ]);
  }, []);

  const restoreLocalBackup = useCallback(
    async (payload: {
      employees: unknown;
      yearData?: unknown;
      multiYearData?: unknown;
      employeePhotos?: unknown;
    }): Promise<boolean> => {
      if (!Array.isArray(payload.employees) || payload.employees.length === 0) {
        return false;
      }

      const nextEmployees = sanitizeEmployees(payload.employees);
      const nextMultiYearData = sanitizeMultiYearData(
        payload.multiYearData,
        nextEmployees,
        payload.yearData
      );
      const nextPhotos = sanitizePhotos(payload.employeePhotos);

      localEditedBeforeHydrationRef.current = true;
      idbHydratedRef.current = true;

      setEmployees(nextEmployees);
      setMultiYearData(nextMultiYearData);
      setEmployeePhotos(nextPhotos);

      await ensureIndexedDbConfig();
      await Promise.all([
        saveEmployeesToIndexedDB(nextEmployees),
        saveMultiYearDataToIndexedDB(nextMultiYearData),
        saveAllPhotosToIndexedDB(nextPhotos),
      ]);

      return true;
    },
    []
  );

  const resetLocalDatabase = useCallback(async () => {
    const defaultMultiYear = createInitialMultiYearData(DEFAULT_EMPLOYEES);
    localEditedBeforeHydrationRef.current = true;
    idbHydratedRef.current = true;

    try {
      localStorage.removeItem(LS_EMPLOYEES_KEY);
      localStorage.removeItem(LS_YEAR_DATA_KEY);
      localStorage.removeItem(LS_MULTI_YEAR_DATA_KEY);
      localStorage.removeItem(LS_PHOTOS_KEY);
    } catch {
      // ignore storage errors
    }

    await clearAttendanceIndexedDB();
    await ensureIndexedDbConfig();

    setEmployees(DEFAULT_EMPLOYEES);
    setMultiYearData(defaultMultiYear);
    setEmployeePhotos({});

    await Promise.all([
      saveEmployeesToIndexedDB(DEFAULT_EMPLOYEES),
      saveMultiYearDataToIndexedDB(defaultMultiYear),
      saveAllPhotosToIndexedDB({}),
    ]);
  }, []);

  return {
    employees,
    multiYearData,
    employeePhotos,
    user,
    authReady,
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
  };
}
