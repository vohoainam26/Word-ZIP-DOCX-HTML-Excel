/**
 * TMĐT Exam Studio — Versioned Browser Persistence (IndexedDB + localStorage sync fallback)
 */

const DB_NAME = 'tmdt_exam_studio_db';
const DB_VERSION = 1;
const STORE_NAME = 'user_store';
const STATE_KEY = 'primary_state';
const LS_KEY = 'tmdt_exam_studio_state_v1';
export const DATA_SCHEMA_VERSION = 1;

export function createDefaultState() {
  return {
    schemaVersion: DATA_SCHEMA_VERSION,
    theme: 'system', // 'light' | 'dark' | 'system'
    navCollapsed: false,
    studyDates: [],
    totalStudySeconds: 0,
    bookmarks: [],
    questionStats: {}, // { [qid]: { attempts, verifiedAttempts, correctCount, wrongCount, lastResult, lastAnsweredAt } }
    activeSessions: {}, // { [sessionKey]: { id, kind, examId, title, questionIds, answers, currentIndex, startedAt, updatedAt, elapsedSeconds } }
    attempts: [], // [{ id, kind, examId, title, questionIds, answers, startedAt, finishedAt, durationSec, summary }]
  };
}

function migrateState(raw) {
  const base = createDefaultState();
  if (!raw || typeof raw !== 'object') return base;

  const merged = {
    ...base,
    ...raw,
    schemaVersion: DATA_SCHEMA_VERSION,
    studyDates: Array.isArray(raw.studyDates) ? raw.studyDates : [],
    bookmarks: Array.isArray(raw.bookmarks) ? raw.bookmarks : [],
    questionStats: raw.questionStats && typeof raw.questionStats === 'object' ? raw.questionStats : {},
    activeSessions: raw.activeSessions && typeof raw.activeSessions === 'object' ? raw.activeSessions : {},
    attempts: Array.isArray(raw.attempts) ? raw.attempts : [],
  };
  return merged;
}

function openDb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      return reject(new Error('IndexedDB unavailable'));
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

async function idbRead() {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(STATE_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbWrite(state) {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(state, STATE_KEY);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return false;
  }
}

function lsRead() {
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function lsWrite(state) {
  try {
    window.localStorage.setItem(LS_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

let cachedState = createDefaultState();

export async function initStorage() {
  const fromIdb = await idbRead();
  const fromLs = lsRead();

  // Prefer whichever exists and has newer activity/more attempts
  let chosen = fromIdb || fromLs;
  if (fromIdb && fromLs) {
    const idbLen = (fromIdb.attempts?.length || 0) + Object.keys(fromIdb.questionStats || {}).length;
    const lsLen = (fromLs.attempts?.length || 0) + Object.keys(fromLs.questionStats || {}).length;
    chosen = lsLen > idbLen ? fromLs : fromIdb;
  }

  cachedState = migrateState(chosen);
  lsWrite(cachedState);
  await idbWrite(cachedState);
  return cachedState;
}

export function getState() {
  return cachedState;
}

export function saveState(nextState) {
  cachedState = migrateState(nextState);
  // Sync backup immediately so sudden page reload never loses state
  lsWrite(cachedState);
  // Persist to IndexedDB asynchronously
  idbWrite(cachedState);
  return cachedState;
}

export function touchStudyToday(state = cachedState) {
  const d = new Date();
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (!state.studyDates.includes(key)) {
    state.studyDates = [...state.studyDates, key];
  }
}

export function recordQuestionAnswer(question, selectedLetter) {
  const st = cachedState;
  touchStudyToday(st);

  const prev = st.questionStats[question.id] || {
    attempts: 0,
    verifiedAttempts: 0,
    correctCount: 0,
    wrongCount: 0,
    lastResult: null,
    lastAnsweredAt: null,
  };

  const next = {
    ...prev,
    attempts: prev.attempts + 1,
    lastAnsweredAt: new Date().toISOString(),
  };

  if (question.unverified || !question.answer) {
    next.lastResult = 'unverified';
  } else {
    next.verifiedAttempts = (prev.verifiedAttempts || 0) + 1;
    if (selectedLetter === question.answer) {
      next.correctCount = (prev.correctCount || 0) + 1;
      next.lastResult = 'correct';
    } else {
      next.wrongCount = (prev.wrongCount || 0) + 1;
      next.lastResult = 'wrong';
    }
  }

  st.questionStats = {
    ...st.questionStats,
    [question.id]: next,
  };
  saveState(st);
  return next;
}

export function toggleBookmark(questionId) {
  const st = cachedState;
  const set = new Set(st.bookmarks || []);
  const added = !set.has(questionId);
  if (added) {
    set.add(questionId);
  } else {
    set.delete(questionId);
  }
  st.bookmarks = Array.from(set);
  saveState(st);
  return added;
}

export function saveActiveSession(session) {
  const st = cachedState;
  st.activeSessions = {
    ...st.activeSessions,
    [session.id]: {
      ...session,
      updatedAt: new Date().toISOString(),
    },
  };
  saveState(st);
}

export function removeActiveSession(sessionId) {
  const st = cachedState;
  if (st.activeSessions && st.activeSessions[sessionId]) {
    const copy = { ...st.activeSessions };
    delete copy[sessionId];
    st.activeSessions = copy;
    saveState(st);
  }
}

export function addCompletedAttempt(attemptRecord) {
  const st = cachedState;
  touchStudyToday(st);
  st.attempts = [attemptRecord, ...(st.attempts || [])];
  st.totalStudySeconds = (st.totalStudySeconds || 0) + (attemptRecord.durationSec || 0);
  if (attemptRecord.sessionId) {
    const copy = { ...st.activeSessions };
    delete copy[attemptRecord.sessionId];
    st.activeSessions = copy;
  }
  saveState(st);
  return attemptRecord;
}

export function getExamAttemptStats(examId) {
  const list = (cachedState.attempts || []).filter((a) => a.examId === examId);
  if (!list.length) return { count: 0, latest: null, best: null, list: [] };

  const latest = list[0];
  let best = latest;
  for (const item of list) {
    const curAcc = item.summary?.accuracyPercent ?? -1;
    const bestAcc = best.summary?.accuracyPercent ?? -1;
    if (curAcc > bestAcc) best = item;
  }
  return { count: list.length, latest, best, list };
}

export function setThemePreference(theme) {
  const st = cachedState;
  st.theme = theme;
  saveState(st);
  applyTheme(theme);
}

export function applyTheme(theme = cachedState.theme) {
  let effective = theme;
  if (theme === 'system') {
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    effective = prefersDark ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', effective);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', effective === 'dark' ? '#0B1120' : '#3454D1');
  }
}

export function exportProgressJson() {
  return JSON.stringify(
    {
      app: 'TMĐT Exam Studio',
      exportedAt: new Date().toISOString(),
      data: cachedState,
    },
    null,
    2
  );
}

export function importProgressJson(jsonText) {
  const parsed = JSON.parse(jsonText);
  const candidate = parsed && parsed.data ? parsed.data : parsed;
  if (!candidate || typeof candidate !== 'object' || !('questionStats' in candidate)) {
    throw new Error('Tệp sao lưu không đúng định dạng TMĐT Exam Studio.');
  }
  const migrated = migrateState(candidate);
  saveState(migrated);
  applyTheme(migrated.theme);
  return migrated;
}

export function resetAllProgress() {
  const theme = cachedState.theme;
  const fresh = createDefaultState();
  fresh.theme = theme;
  saveState(fresh);
  return fresh;
}
