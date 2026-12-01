const DB_NAME = "quiz-pwa";
const DB_VERSION = 1;

const STORES = {
  subjects: { options: { keyPath: "id" } },
  questions: { options: { keyPath: "id" }, indexes: [["subject_id", "subject_id"], ["level", "level"]] },
  attempts: { options: { keyPath: "id" }, indexes: [["user_id", "user_id"], ["question_id", "question_id"], ["created_at", "created_at"]] },
  test_sessions: { options: { keyPath: "id" }, indexes: [["subject_id", "subject_id"], ["completed_at", "completed_at"]] },
  user_question_progress: { options: { keyPath: "id" }, indexes: [["question_id", "question_id"], ["next_review_at", "next_review_at"]] },
  favorites: { options: { keyPath: "id" }, indexes: [["question_id", "question_id"]] }
};

let dbPromise;

export function openDatabase() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const [name, config] of Object.entries(STORES)) {
        if (db.objectStoreNames.contains(name)) continue;
        const store = db.createObjectStore(name, config.options);
        for (const [indexName, keyPath] of config.indexes || []) {
          store.createIndex(indexName, keyPath, { unique: false });
        }
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("IndexedDB upgrade is blocked by another tab."));
  });
  return dbPromise;
}

export async function putRecord(storeName, record) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function getAllRecords(storeName) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, "readonly").objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getCounts() {
  const db = await openDatabase();
  const names = ["subjects", "questions", "attempts"];
  const counts = await Promise.all(names.map(name => new Promise((resolve, reject) => {
    const request = db.transaction(name, "readonly").objectStore(name).count();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  })));
  return { subjects: counts[0], questions: counts[1], attempts: counts[2] };
}

export async function getRecord(storeName, id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, "readonly").objectStore(storeName).get(id);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function clearStore(storeName) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).clear();
    tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
  });
}
