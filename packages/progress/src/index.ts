const DB_NAME = "fls-progress";
const DB_VERSION = 1;
const STORE = "campaign";

export interface LessonResult {
  lessonId: string;
  status: "passed" | "failed";
  score: number;
  completedAt: string;
  holdSeconds?: number;
}

export interface ProgressState {
  schemaVersion: 1;
  disclaimerAcceptedVersion: string | null;
  lessons: Record<string, LessonResult>;
  settings: {
    graphicsQuality: "low" | "medium" | "high";
    mouseSensitivity: number;
  };
  updatedAt: string;
}

export function defaultProgress(): ProgressState {
  return {
    schemaVersion: 1,
    disclaimerAcceptedVersion: null,
    lessons: {},
    settings: {
      graphicsQuality: "medium",
      mouseSensitivity: 1,
    },
    updatedAt: new Date().toISOString(),
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
}

export async function loadProgress(): Promise<ProgressState> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get("main");
      req.onsuccess = () => {
        resolve((req.result as ProgressState | undefined) ?? defaultProgress());
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Private mode / no IDB
    return defaultProgress();
  }
}

export async function saveProgress(state: ProgressState): Promise<void> {
  const next = { ...state, updatedAt: new Date().toISOString() };
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(next, "main");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore — caller may use export
  }
}

export function exportProgressJson(state: ProgressState): string {
  return JSON.stringify(state, null, 2);
}

export function importProgressJson(raw: string): ProgressState {
  const parsed = JSON.parse(raw) as ProgressState;
  if (parsed.schemaVersion !== 1) {
    throw new Error("Unsupported progress schema");
  }
  return parsed;
}

export async function recordLessonResult(
  state: ProgressState,
  result: LessonResult,
): Promise<ProgressState> {
  const next: ProgressState = {
    ...state,
    lessons: {
      ...state.lessons,
      [result.lessonId]: result,
    },
    updatedAt: new Date().toISOString(),
  };
  await saveProgress(next);
  return next;
}
