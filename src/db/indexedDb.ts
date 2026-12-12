import {
  EmployeeRecord,
  MultiYearAttendanceData,
  YearAttendanceData,
} from '../types/attendance';

export const INDEXED_DB_NAME = 'quality_attendance_2027_db';
export const INDEXED_DB_VERSION = 1;
export const INDEXED_DB_QUOTA_BYTES = 1024 * 1024 * 1024; // 1 GB (1,073,741,824 bytes)

const STORE_RECORDS = 'records';
const STORE_PHOTOS = 'photos';

const RECORD_KEY_EMPLOYEES = 'employees';
const RECORD_KEY_YEAR_DATA = 'yearData';
const RECORD_KEY_MULTI_YEAR_DATA = 'multiYearData';
const RECORD_KEY_CONFIG = 'config';

interface StoredRecord<T = unknown> {
  key: string;
  value: T;
  updatedAt: number;
  sizeBytes: number;
}

interface StoredPhoto {
  code: string;
  dataUrl: string;
  updatedAt: number;
  sizeBytes: number;
}

export interface IndexedDbHydrationResult {
  employees: EmployeeRecord[] | null;
  yearData: YearAttendanceData | null;
  multiYearData: MultiYearAttendanceData | null;
  photos: Record<string, string> | null;
}

export interface IndexedDbStorageStats {
  available: boolean;
  usedBytes: number;
  recordsBytes: number;
  photosBytes: number;
  photoCount: number;
  quotaBytes: number;
  browserQuotaBytes: number | null;
  persisted: boolean;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;
let persistenceRequested = false;

function estimateByteSize(value: unknown): number {
  try {
    const json = typeof value === 'string' ? value : JSON.stringify(value);
    return new TextEncoder().encode(json).length;
  } catch {
    return 0;
  }
}

async function requestDurableStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    const alreadyPersisted = await navigator.storage.persisted?.();
    if (alreadyPersisted) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export function openAttendanceIndexedDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }

  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(
        INDEXED_DB_NAME,
        INDEXED_DB_VERSION
      );

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_RECORDS)) {
          db.createObjectStore(STORE_RECORDS, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
          db.createObjectStore(STORE_PHOTOS, { keyPath: 'code' });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        if (!persistenceRequested) {
          persistenceRequested = true;
          void requestDurableStorage();
        }
        resolve(db);
      };

      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };

      request.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

function runTransaction<T>(
  db: IDBDatabase,
  storeNames: string[],
  mode: IDBTransactionMode,
  executor: (tx: IDBTransaction) => Promise<T> | T
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, mode);
    let result: T;

    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));

    Promise.resolve(executor(tx))
      .then((val) => {
        result = val;
      })
      .catch((err) => {
        try {
          tx.abort();
        } catch {
          // ignore abort errors
        }
        reject(err);
      });
  });
}

function idbRequestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB request failed'));
  });
}

async function getUsageBreakdown(db: IDBDatabase): Promise<{
  recordsByKey: Record<string, number>;
  totalRecordsBytes: number;
  totalPhotosBytes: number;
  photoCount: number;
}> {
  try {
    return await runTransaction(
      db,
      [STORE_RECORDS, STORE_PHOTOS],
      'readonly',
      async (tx) => {
        const records = await idbRequestToPromise<StoredRecord[]>(
          tx.objectStore(STORE_RECORDS).getAll()
        );
        const photos = await idbRequestToPromise<StoredPhoto[]>(
          tx.objectStore(STORE_PHOTOS).getAll()
        );
        const recordsByKey: Record<string, number> = {};
        let totalRecordsBytes = 0;
        for (const item of records) {
          const size = item?.sizeBytes || 0;
          if (item?.key) recordsByKey[item.key] = size;
          totalRecordsBytes += size;
        }
        const totalPhotosBytes = photos.reduce(
          (sum, item) => sum + (item?.sizeBytes || 0),
          0
        );
        return {
          recordsByKey,
          totalRecordsBytes,
          totalPhotosBytes,
          photoCount: photos.length,
        };
      }
    );
  } catch {
    return {
      recordsByKey: {},
      totalRecordsBytes: 0,
      totalPhotosBytes: 0,
      photoCount: 0,
    };
  }
}

export async function loadAllFromIndexedDB(): Promise<IndexedDbHydrationResult> {
  const db = await openAttendanceIndexedDB();
  if (!db) {
    return {
      employees: null,
      yearData: null,
      multiYearData: null,
      photos: null,
    };
  }

  try {
    return await runTransaction(
      db,
      [STORE_RECORDS, STORE_PHOTOS],
      'readonly',
      async (tx) => {
        const recordsStore = tx.objectStore(STORE_RECORDS);
        const photosStore = tx.objectStore(STORE_PHOTOS);

        const [empRec, yearRec, multiYearRec, photoItems] = await Promise.all([
          idbRequestToPromise<StoredRecord<EmployeeRecord[]> | undefined>(
            recordsStore.get(RECORD_KEY_EMPLOYEES)
          ),
          idbRequestToPromise<StoredRecord<YearAttendanceData> | undefined>(
            recordsStore.get(RECORD_KEY_YEAR_DATA)
          ),
          idbRequestToPromise<StoredRecord<MultiYearAttendanceData> | undefined>(
            recordsStore.get(RECORD_KEY_MULTI_YEAR_DATA)
          ),
          idbRequestToPromise<StoredPhoto[]>(photosStore.getAll()),
        ]);

        let photos: Record<string, string> | null = null;
        if (Array.isArray(photoItems) && photoItems.length > 0) {
          photos = {};
          for (const item of photoItems) {
            if (
              item &&
              typeof item.code === 'string' &&
              typeof item.dataUrl === 'string' &&
              item.dataUrl.startsWith('data:image/')
            ) {
              photos[item.code] = item.dataUrl;
            }
          }
        }

        return {
          employees: Array.isArray(empRec?.value) ? empRec.value : null,
          yearData:
            yearRec?.value && typeof yearRec.value === 'object'
              ? yearRec.value
              : null,
          multiYearData:
            multiYearRec?.value && typeof multiYearRec.value === 'object'
              ? multiYearRec.value
              : null,
          photos,
        };
      }
    );
  } catch {
    return {
      employees: null,
      yearData: null,
      multiYearData: null,
      photos: null,
    };
  }
}

export async function ensureIndexedDbConfig(): Promise<void> {
  const db = await openAttendanceIndexedDB();
  if (!db) return;

  try {
    await runTransaction(db, [STORE_RECORDS], 'readwrite', async (tx) => {
      const store = tx.objectStore(STORE_RECORDS);
      const existing = await idbRequestToPromise<StoredRecord | undefined>(
        store.get(RECORD_KEY_CONFIG)
      );
      if (!existing) {
        const configValue = {
          quotaBytes: INDEXED_DB_QUOTA_BYTES,
          quotaLabel: '1 GB',
          createdAt: Date.now(),
        };
        const record: StoredRecord = {
          key: RECORD_KEY_CONFIG,
          value: configValue,
          updatedAt: Date.now(),
          sizeBytes: estimateByteSize(configValue),
        };
        await idbRequestToPromise(store.put(record));
      }
    });
  } catch {
    // ignore non-critical config write errors
  }
}

export async function saveEmployeesToIndexedDB(
  employees: EmployeeRecord[]
): Promise<boolean> {
  const db = await openAttendanceIndexedDB();
  if (!db) return false;

  const nextBytes = estimateByteSize(employees);
  const usage = await getUsageBreakdown(db);
  const previousKeyBytes = usage.recordsByKey[RECORD_KEY_EMPLOYEES] || 0;
  const projectedTotal =
    usage.totalRecordsBytes - previousKeyBytes + usage.totalPhotosBytes + nextBytes;

  if (projectedTotal > INDEXED_DB_QUOTA_BYTES) {
    return false;
  }

  try {
    await runTransaction(db, [STORE_RECORDS], 'readwrite', async (tx) => {
      const record: StoredRecord<EmployeeRecord[]> = {
        key: RECORD_KEY_EMPLOYEES,
        value: employees,
        updatedAt: Date.now(),
        sizeBytes: nextBytes,
      };
      await idbRequestToPromise(tx.objectStore(STORE_RECORDS).put(record));
    });
    return true;
  } catch {
    return false;
  }
}

export async function saveYearDataToIndexedDB(
  yearData: YearAttendanceData
): Promise<boolean> {
  const db = await openAttendanceIndexedDB();
  if (!db) return false;

  const nextBytes = estimateByteSize(yearData);
  const usage = await getUsageBreakdown(db);
  const previousKeyBytes = usage.recordsByKey[RECORD_KEY_YEAR_DATA] || 0;
  const projectedTotal =
    usage.totalRecordsBytes - previousKeyBytes + usage.totalPhotosBytes + nextBytes;

  if (projectedTotal > INDEXED_DB_QUOTA_BYTES) {
    return false;
  }

  try {
    await runTransaction(db, [STORE_RECORDS], 'readwrite', async (tx) => {
      const record: StoredRecord<YearAttendanceData> = {
        key: RECORD_KEY_YEAR_DATA,
        value: yearData,
        updatedAt: Date.now(),
        sizeBytes: nextBytes,
      };
      await idbRequestToPromise(tx.objectStore(STORE_RECORDS).put(record));
    });
    return true;
  } catch {
    return false;
  }
}

export async function saveMultiYearDataToIndexedDB(
  multiYearData: MultiYearAttendanceData
): Promise<boolean> {
  const db = await openAttendanceIndexedDB();
  if (!db) return false;

  const nextBytes = estimateByteSize(multiYearData);
  const usage = await getUsageBreakdown(db);
  const previousKeyBytes =
    (usage.recordsByKey[RECORD_KEY_MULTI_YEAR_DATA] || 0) +
    (usage.recordsByKey[RECORD_KEY_YEAR_DATA] || 0);
  const projectedTotal =
    usage.totalRecordsBytes - previousKeyBytes + usage.totalPhotosBytes + nextBytes;

  if (projectedTotal > INDEXED_DB_QUOTA_BYTES) {
    return false;
  }

  try {
    await runTransaction(db, [STORE_RECORDS], 'readwrite', async (tx) => {
      const store = tx.objectStore(STORE_RECORDS);
      const record: StoredRecord<MultiYearAttendanceData> = {
        key: RECORD_KEY_MULTI_YEAR_DATA,
        value: multiYearData,
        updatedAt: Date.now(),
        sizeBytes: nextBytes,
      };
      await idbRequestToPromise(store.put(record));
      await idbRequestToPromise(store.delete(RECORD_KEY_YEAR_DATA));
    });
    return true;
  } catch {
    return false;
  }
}

export async function saveAllPhotosToIndexedDB(
  photos: Record<string, string>
): Promise<boolean> {
  const db = await openAttendanceIndexedDB();
  if (!db) return false;

  const nextBytes = estimateByteSize(photos);
  const usage = await getUsageBreakdown(db);
  if (usage.totalRecordsBytes + nextBytes > INDEXED_DB_QUOTA_BYTES) {
    return false;
  }

  try {
    await runTransaction(db, [STORE_PHOTOS], 'readwrite', async (tx) => {
      const store = tx.objectStore(STORE_PHOTOS);
      await idbRequestToPromise(store.clear());
      const now = Date.now();
      const putPromises: Promise<unknown>[] = [];
      for (const [code, dataUrl] of Object.entries(photos)) {
        if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
          const item: StoredPhoto = {
            code,
            dataUrl,
            updatedAt: now,
            sizeBytes: estimateByteSize(dataUrl),
          };
          putPromises.push(idbRequestToPromise(store.put(item)));
        }
      }
      if (putPromises.length > 0) {
        await Promise.all(putPromises);
      }
    });
    return true;
  } catch {
    return false;
  }
}

export async function requestPersistentStorageNow(): Promise<boolean> {
  return requestDurableStorage();
}

export async function clearAttendanceIndexedDB(): Promise<void> {
  const db = await openAttendanceIndexedDB();
  if (!db) return;

  try {
    await runTransaction(
      db,
      [STORE_RECORDS, STORE_PHOTOS],
      'readwrite',
      async (tx) => {
        await Promise.all([
          idbRequestToPromise(tx.objectStore(STORE_RECORDS).clear()),
          idbRequestToPromise(tx.objectStore(STORE_PHOTOS).clear()),
        ]);
      }
    );
  } catch {
    // ignore clear errors
  }
}

export async function getIndexedDbStorageStats(): Promise<IndexedDbStorageStats> {
  const db = await openAttendanceIndexedDB();
  const usage = db
    ? await getUsageBreakdown(db)
    : {
        recordsByKey: {},
        totalRecordsBytes: 0,
        totalPhotosBytes: 0,
        photoCount: 0,
      };
  const usedBytes = usage.totalRecordsBytes + usage.totalPhotosBytes;

  let browserQuotaBytes: number | null = null;
  let persisted = false;

  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      persisted = (await navigator.storage.persisted?.()) ?? false;
    } catch {
      persisted = false;
    }
    try {
      const estimate = await navigator.storage.estimate?.();
      if (typeof estimate?.quota === 'number') {
        browserQuotaBytes = estimate.quota;
      }
    } catch {
      browserQuotaBytes = null;
    }
  }

  return {
    available: Boolean(db),
    usedBytes,
    recordsBytes: usage.totalRecordsBytes,
    photosBytes: usage.totalPhotosBytes,
    photoCount: usage.photoCount,
    quotaBytes: INDEXED_DB_QUOTA_BYTES,
    browserQuotaBytes,
    persisted,
  };
}
