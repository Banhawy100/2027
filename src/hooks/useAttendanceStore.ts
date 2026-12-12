import { useCallback, useEffect, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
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
  saveYearDataToIndexedDB,
} from '../db/indexedDb';
import {
  AttendanceChar,
  DEFAULT_EMPLOYEES,
  EmployeeRecord,
  TARGET_YEAR,
  YearAttendanceData,
  createInitialYearData,
  generateEmployeeCode,
  getDayInfo2027,
  getDaysInMonth2027,
  getEmployeeMonthDocId,
  normalizeDayString,
  setCharAt,
} from '../types/attendance';

const LS_EMPLOYEES_KEY = 'quality_2027_employees_v1';
const LS_YEAR_DATA_KEY = 'quality_2027_year_data_v1';
const LS_PHOTOS_KEY = 'quality_2027_employee_photos_v1';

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
  emps: EmployeeRecord[]
): YearAttendanceData {
  const base = createInitialYearData(emps);
  if (!parsed || typeof parsed !== 'object') return base;
  const parsedObj = parsed as Record<string, unknown>;
  for (let m = 1; m <= 12; m++) {
    const days = getDaysInMonth2027(m);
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

function loadLocalYearData(emps: EmployeeRecord[]): YearAttendanceData {
  try {
    const raw = localStorage.getItem(LS_YEAR_DATA_KEY);
    if (!raw) return createInitialYearData(emps);
    return sanitizeYearData(JSON.parse(raw), emps);
  } catch {
    return createInitialYearData(emps);
  }
}

export function useAttendanceStore() {
  const [employees, setEmployees] = useState<EmployeeRecord[]>(loadLocalEmployees);
  const [yearData, setYearData] = useState<YearAttendanceData>(() =>
    loadLocalYearData(loadLocalEmployees())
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
  const yearDataRef = useRef(yearData);
  yearDataRef.current = yearData;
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
          saveYearDataToIndexedDB(yearDataRef.current),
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

        if (idbData.yearData) {
          const cleanYear = sanitizeYearData(idbData.yearData, resolvedEmployees);
          setYearData(cleanYear);
        } else {
          await saveYearDataToIndexedDB(yearDataRef.current);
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
      localStorage.setItem(LS_YEAR_DATA_KEY, JSON.stringify(yearData));
    } catch {
      // ignore storage quota errors
    }
    if (idbHydratedRef.current) {
      void saveYearDataToIndexedDB(yearData);
    }
  }, [yearData]);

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
          const batch = writeBatch(db);
          batch.set(wsRef, {
            ownerId: uid,
            year: TARGET_YEAR,
            title: 'حضور وانصراف فريق الجودة لعام 2027',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          const currentEmps = employeesRef.current;
          const currentYear = yearDataRef.current;

          for (const emp of currentEmps) {
            const empRef = doc(db, 'workspaces', uid, 'employees', emp.code);
            batch.set(empRef, {
              ownerId: uid,
              code: emp.code,
              order: emp.order,
              name: emp.name.slice(0, 60),
              annualBalance: Math.max(0, Math.min(365, emp.annualBalance)),
              casualBalance: Math.max(0, Math.min(365, emp.casualBalance)),
              updatedAt: serverTimestamp(),
            });

            for (let m = 1; m <= 12; m++) {
              const days = getDaysInMonth2027(m);
              const recId = getEmployeeMonthDocId(emp.code, m);
              const recRef = doc(db, 'workspaces', uid, 'employeeMonths', recId);
              batch.set(recRef, {
                ownerId: uid,
                employeeId: emp.code,
                month: m,
                year: TARGET_YEAR,
                days: normalizeDayString(currentYear[m]?.[emp.code], days),
                updatedAt: serverTimestamp(),
              });
            }
          }

          await batch.commit();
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
            const batch = writeBatch(db);
            for (const emp of employeesRef.current) {
              for (let m = 1; m <= 12; m++) {
                const days = getDaysInMonth2027(m);
                const recId = getEmployeeMonthDocId(emp.code, m);
                batch.set(
                  doc(db, 'workspaces', uid, 'employeeMonths', recId),
                  {
                    ownerId: uid,
                    employeeId: emp.code,
                    month: m,
                    year: TARGET_YEAR,
                    days: normalizeDayString(
                      yearDataRef.current[m]?.[emp.code],
                      days
                    ),
                    updatedAt: serverTimestamp(),
                  }
                );
              }
            }
            await batch.commit();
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
          limit(2500)
        );
        unsubMonths = onSnapshot(
          monthListQuery,
          (snapshot) => {
            if (snapshot.empty) return;
            setYearData((prev) => {
              const next: YearAttendanceData = { ...prev };
              for (let m = 1; m <= 12; m++) {
                next[m] = { ...(next[m] || {}) };
              }
              snapshot.docs.forEach((d) => {
                const data = d.data();
                const m = Number(data.month);
                const empId = String(data.employeeId || '');
                if (m >= 1 && m <= 12 && empId) {
                  const days = getDaysInMonth2027(m);
                  next[m][empId] = normalizeDayString(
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
      month: number,
      empCode: string,
      day: number,
      char: AttendanceChar
    ) => {
      const days = getDaysInMonth2027(month);
      const currentStr = normalizeDayString(
        yearDataRef.current[month]?.[empCode],
        days
      );
      const nextStr = setCharAt(currentStr, day - 1, char);
      if (nextStr === currentStr) return;

      localEditedBeforeHydrationRef.current = true;
      setYearData((prev) => ({
        ...prev,
        [month]: {
          ...(prev[month] || {}),
          [empCode]: nextStr,
        },
      }));

      const currentUser = auth.currentUser;
      if (currentUser && currentUser.emailVerified) {
        const recId = getEmployeeMonthDocId(empCode, month);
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
                year: TARGET_YEAR,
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
      month: number,
      mode: 'fill_fridays' | 'fill_present_empty' | 'clear_month'
    ) => {
      const days = getDaysInMonth2027(month);
      const prevMonth = yearDataRef.current[month] || {};
      const nextMonth: Record<string, string> = { ...prevMonth };
      const currentEmps = employeesRef.current;

      for (const emp of currentEmps) {
        const currentStr = normalizeDayString(prevMonth[emp.code], days);
        let result = '';
        for (let d = 1; d <= days; d++) {
          const existingChar = currentStr[d - 1] as AttendanceChar;
          const { isFriday } = getDayInfo2027(month, d);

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
      setYearData((prev) => ({
        ...prev,
        [month]: nextMonth,
      }));

      const currentUser = auth.currentUser;
      if (currentUser && currentUser.emailVerified) {
        const path = `workspaces/${currentUser.uid}/employeeMonths`;
        setCloudSyncing(true);
        try {
          const batch = writeBatch(db);
          for (const emp of currentEmps) {
            const recId = getEmployeeMonthDocId(emp.code, month);
            batch.set(
              doc(db, 'workspaces', currentUser.uid, 'employeeMonths', recId),
              {
                ownerId: currentUser.uid,
                employeeId: emp.code,
                month,
                year: TARGET_YEAR,
                days: nextMonth[emp.code],
                updatedAt: serverTimestamp(),
              }
            );
          }
          await batch.commit();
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

      localEditedBeforeHydrationRef.current = true;
      setEmployees((prev) => [...prev, newEmp]);
      setYearData((prev) => {
        const next: YearAttendanceData = { ...prev };
        for (let m = 1; m <= 12; m++) {
          const days = getDaysInMonth2027(m);
          next[m] = {
            ...(next[m] || {}),
            [code]: '_'.repeat(days),
          };
        }
        return next;
      });

      const currentUser = auth.currentUser;
      if (currentUser && currentUser.emailVerified) {
        const path = `workspaces/${currentUser.uid}/employees/${code}`;
        setCloudSyncing(true);
        try {
          const batch = writeBatch(db);
          batch.set(doc(db, 'workspaces', currentUser.uid, 'employees', code), {
            ownerId: currentUser.uid,
            code,
            order: nextOrder,
            name: cleanName,
            annualBalance: safeAnnual,
            casualBalance: safeCasual,
            updatedAt: serverTimestamp(),
          });
          for (let m = 1; m <= 12; m++) {
            const days = getDaysInMonth2027(m);
            const recId = getEmployeeMonthDocId(code, m);
            batch.set(
              doc(db, 'workspaces', currentUser.uid, 'employeeMonths', recId),
              {
                ownerId: currentUser.uid,
                employeeId: code,
                month: m,
                year: TARGET_YEAR,
                days: '_'.repeat(days),
                updatedAt: serverTimestamp(),
              }
            );
          }
          await batch.commit();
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
    setEmployeePhotos((prev) => ({
      ...prev,
      [empCode]: dataUrl,
    }));
  }, []);

  const removeEmployeePhoto = useCallback((empCode: string) => {
    localEditedBeforeHydrationRef.current = true;
    setEmployeePhotos((prev) => {
      if (!(empCode in prev)) return prev;
      const copy = { ...prev };
      delete copy[empCode];
      return copy;
    });
  }, []);

  const removeEmployee = useCallback(async (empCode: string) => {
    localEditedBeforeHydrationRef.current = true;
    setEmployees((prev) => prev.filter((emp) => emp.code !== empCode));
    setEmployeePhotos((prev) => {
      if (!(empCode in prev)) return prev;
      const copy = { ...prev };
      delete copy[empCode];
      return copy;
    });
    setYearData((prev) => {
      const next: YearAttendanceData = { ...prev };
      for (let m = 1; m <= 12; m++) {
        if (next[m] && empCode in next[m]) {
          const copy = { ...next[m] };
          delete copy[empCode];
          next[m] = copy;
        }
      }
      return next;
    });

    const currentUser = auth.currentUser;
    if (currentUser && currentUser.emailVerified) {
      const path = `workspaces/${currentUser.uid}/employees/${empCode}`;
      setCloudSyncing(true);
      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'workspaces', currentUser.uid, 'employees', empCode));
        for (let m = 1; m <= 12; m++) {
          const recId = getEmployeeMonthDocId(empCode, m);
          batch.delete(
            doc(db, 'workspaces', currentUser.uid, 'employeeMonths', recId)
          );
        }
        await batch.commit();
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
          const batch = writeBatch(db);
          for (const emp of employeesRef.current) {
            batch.update(
              doc(db, 'workspaces', currentUser.uid, 'employees', emp.code),
              {
                annualBalance: safeAnnual,
                casualBalance: safeCasual,
                updatedAt: serverTimestamp(),
              }
            );
          }
          await batch.commit();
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
      saveYearDataToIndexedDB(yearDataRef.current),
      saveAllPhotosToIndexedDB(employeePhotosRef.current),
    ]);
  }, []);

  const restoreLocalBackup = useCallback(
    async (payload: {
      employees: unknown;
      yearData: unknown;
      employeePhotos?: unknown;
    }): Promise<boolean> => {
      if (!Array.isArray(payload.employees) || payload.employees.length === 0) {
        return false;
      }

      const nextEmployees = sanitizeEmployees(payload.employees);
      const nextYearData = sanitizeYearData(payload.yearData, nextEmployees);
      const nextPhotos = sanitizePhotos(payload.employeePhotos);

      localEditedBeforeHydrationRef.current = true;
      idbHydratedRef.current = true;

      setEmployees(nextEmployees);
      setYearData(nextYearData);
      setEmployeePhotos(nextPhotos);

      await ensureIndexedDbConfig();
      await Promise.all([
        saveEmployeesToIndexedDB(nextEmployees),
        saveYearDataToIndexedDB(nextYearData),
        saveAllPhotosToIndexedDB(nextPhotos),
      ]);

      return true;
    },
    []
  );

  const resetLocalDatabase = useCallback(async () => {
    const defaultYear = createInitialYearData(DEFAULT_EMPLOYEES);
    localEditedBeforeHydrationRef.current = true;
    idbHydratedRef.current = true;

    try {
      localStorage.removeItem(LS_EMPLOYEES_KEY);
      localStorage.removeItem(LS_YEAR_DATA_KEY);
      localStorage.removeItem(LS_PHOTOS_KEY);
    } catch {
      // ignore storage errors
    }

    await clearAttendanceIndexedDB();
    await ensureIndexedDbConfig();

    setEmployees(DEFAULT_EMPLOYEES);
    setYearData(defaultYear);
    setEmployeePhotos({});

    await Promise.all([
      saveEmployeesToIndexedDB(DEFAULT_EMPLOYEES),
      saveYearDataToIndexedDB(defaultYear),
      saveAllPhotosToIndexedDB({}),
    ]);
  }, []);

  return {
    employees,
    yearData,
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
