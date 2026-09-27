export type OfflineSalePayload = {
  terminalId: number;
  customerId?: number;
  fulfillmentType: "instant" | "delivery";
  driverId?: number;
  paymentLines: Array<{ method: string; amount: number; authRef?: string }>;
  applePayToken?: string;
  discount: number;
  couponCode?: string;
  notes?: string;
  items: Array<{ productId: number; quantity: number }>;
  offlineId: string;
};

export type OfflineQueueRecord = {
  id?: number;
  offlineId: string;
  createdAt: number;
  attempts: number;
  lastError: string | null;
  payload: OfflineSalePayload;
};

type CacheRecord = {
  key: string;
  value: unknown;
  updatedAt: number;
};

const DB_NAME = "masdarpos-offline";
// الإصدار 2 يعالج قواعد أنشأتها نسخة أولية من التطبيق قبل إنشاء المتاجر.
const DB_VERSION = 2;
const CACHE_STORE = "cache";
const QUEUE_STORE = "saleQueue";

function canUseIndexedDb() {
  return typeof window !== "undefined" && "indexedDB" in window;
}

function openDatabase(): Promise<IDBDatabase> {
  if (!canUseIndexedDb()) return Promise.reject(new Error("IndexedDB unavailable"));
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(CACHE_STORE)) {
        database.createObjectStore(CACHE_STORE, { keyPath: "key" });
      }
      if (!database.objectStoreNames.contains(QUEUE_STORE)) {
        const queue = database.createObjectStore(QUEUE_STORE, { keyPath: "offlineId" });
        queue.createIndex("createdAt", "createdAt", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
  });
}

function requestResult<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function transactionComplete(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB transaction failed"));
    transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB transaction aborted"));
  });
}

async function putCache(key: string, value: unknown) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(CACHE_STORE, "readwrite");
    transaction.objectStore(CACHE_STORE).put({ key, value, updatedAt: Date.now() } satisfies CacheRecord);
    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}

async function getCache<T>(key: string): Promise<T | null> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(CACHE_STORE, "readonly");
    const record = await requestResult(transaction.objectStore(CACHE_STORE).get(key) as IDBRequest<CacheRecord | undefined>);
    return (record?.value as T | undefined) ?? null;
  } finally {
    database.close();
  }
}

export async function cacheMposReferenceData(data: {
  products: unknown[];
  customers: unknown[];
  terminals: unknown[];
  taxSettings?: unknown;
}) {
  if (!canUseIndexedDb()) return;
  await Promise.all([
    putCache("products", data.products),
    putCache("customers", data.customers),
    putCache("terminals", data.terminals),
    putCache("taxSettings", data.taxSettings ?? null),
  ]);
}

export async function readMposReferenceData() {
  if (!canUseIndexedDb()) return null;
  const [products, customers, terminals, taxSettings] = await Promise.all([
    getCache<unknown[]>("products"),
    getCache<unknown[]>("customers"),
    getCache<unknown[]>("terminals"),
    getCache<unknown>("taxSettings"),
  ]);
  if (!products && !customers && !terminals) return null;
  return { products: products ?? [], customers: customers ?? [], terminals: terminals ?? [], taxSettings };
}

export async function enqueueOfflineSale(payload: OfflineSalePayload) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(QUEUE_STORE, "readwrite");
    transaction.objectStore(QUEUE_STORE).put({
      offlineId: payload.offlineId,
      createdAt: Date.now(),
      attempts: 0,
      lastError: null,
      payload,
    } satisfies OfflineQueueRecord);
    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}

export async function listOfflineSales() {
  if (!canUseIndexedDb()) return [];
  const database = await openDatabase();
  try {
    const transaction = database.transaction(QUEUE_STORE, "readonly");
    const records = await requestResult(transaction.objectStore(QUEUE_STORE).getAll() as IDBRequest<OfflineQueueRecord[]>);
    return records.sort((a, b) => a.createdAt - b.createdAt);
  } finally {
    database.close();
  }
}

export async function markOfflineSaleAttempt(offlineId: string, error: string) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(QUEUE_STORE, "readwrite");
    const store = transaction.objectStore(QUEUE_STORE);
    const record = await requestResult(store.get(offlineId) as IDBRequest<OfflineQueueRecord | undefined>);
    if (record) store.put({ ...record, attempts: record.attempts + 1, lastError: error.slice(0, 500) });
    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}

/** يعيد الفاتورة إلى حالة قابلة لإعادة الإرسال من شاشة أخطاء المزامنة. */
export async function resetOfflineSaleAttempt(offlineId: string) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(QUEUE_STORE, "readwrite");
    const store = transaction.objectStore(QUEUE_STORE);
    const record = await requestResult(store.get(offlineId) as IDBRequest<OfflineQueueRecord | undefined>);
    if (record) store.put({ ...record, attempts: 0, lastError: null });
    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}

export async function removeOfflineSale(offlineId: string) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(QUEUE_STORE, "readwrite");
    transaction.objectStore(QUEUE_STORE).delete(offlineId);
    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}

export function createOfflineId() {
  const random = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `mpos-${random}`;
}
