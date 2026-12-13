import { CourseSchema, LessonProgress } from "./types";

const STORAGE_KEY = "scms.lab.progress.v1";
const QUIZ_KEY = "scms.lab.quiz.v1";
const TELEMETRY_KEY = "scms.lab.telemetry.v1";
const CHANNEL_NAME = "scms.lab";

type ProgressEntry = {
  doneSteps: number[];
  updatedAt: number;
};

type ProgressMap = Record<string, ProgressEntry>;

export interface QuizResult {
  correct: number;
  total: number;
}

type QuizMap = Record<string, QuizResult>;

function readAll(): ProgressMap {
  if (typeof window === "undefined") {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as ProgressMap;
    if (!parsed || typeof parsed !== "object") {
      return {};
    }
    return parsed;
  } catch {
    return {};
  }
}

function writeAll(map: ProgressMap): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Storage can be unavailable in private mode; progress then stays in memory only.
  }
  postLabUpdate();
}

function readQuizzes(): QuizMap {
  if (typeof window === "undefined") {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(QUIZ_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as QuizMap;
    if (!parsed || typeof parsed !== "object") {
      return {};
    }
    return parsed;
  } catch {
    return {};
  }
}

function writeQuizzes(map: QuizMap): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(QUIZ_KEY, JSON.stringify(map));
  } catch {
    // Storage can be unavailable in private mode; quiz results stay in memory only.
  }
  postLabUpdate();
}

export function saveQuizResult(lessonId: string, correct: number, total: number): void {
  if (total <= 0) {
    return;
  }
  const map = readQuizzes();
  const previous = map[lessonId];
  if (previous && previous.correct >= correct) {
    return;
  }
  map[lessonId] = { correct: Math.max(0, Math.min(correct, total)), total };
  writeQuizzes(map);
}

export function getQuizResult(lessonId: string): QuizResult | undefined {
  const result = readQuizzes()[lessonId];
  if (!result || typeof result.correct !== "number" || typeof result.total !== "number") {
    return undefined;
  }
  return result;
}

export interface RunErrorRecord {
  ts: number;
  line: number;
  code: string;
  step: number;
}

export interface LessonTelemetry {
  steps: Record<string, number>;
  errors: RunErrorRecord[];
}

type TelemetryMap = Record<string, LessonTelemetry>;

let channel: BroadcastChannel | null = null;

function postLabUpdate(): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return;
  }
  try {
    if (!channel) {
      channel = new BroadcastChannel(CHANNEL_NAME);
    }
    channel.postMessage({ type: "lab-update", ts: Date.now() });
  } catch {
    // Broadcasting is best-effort; the storage event still notifies other tabs.
  }
}

function readTelemetry(): TelemetryMap {
  if (typeof window === "undefined") {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(TELEMETRY_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as TelemetryMap;
    if (!parsed || typeof parsed !== "object") {
      return {};
    }
    return parsed;
  } catch {
    return {};
  }
}

function writeTelemetry(map: TelemetryMap): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(TELEMETRY_KEY, JSON.stringify(map));
  } catch {
    // Storage can be unavailable in private mode; telemetry stays in memory only.
  }
  postLabUpdate();
}

export function recordStepTime(lessonId: string, stepIndex: number, ms: number): void {
  if (ms < 0 || !Number.isFinite(ms)) {
    return;
  }
  const map = readTelemetry();
  const entry = map[lessonId] ?? { steps: {}, errors: [] };
  const key = String(stepIndex);
  const previous = entry.steps[key];
  if (previous !== undefined && previous <= ms) {
    return;
  }
  entry.steps[key] = Math.round(ms);
  map[lessonId] = entry;
  writeTelemetry(map);
}

export function recordRunError(lessonId: string, line: number, code: string, step: number): void {
  const map = readTelemetry();
  const entry = map[lessonId] ?? { steps: {}, errors: [] };
  entry.errors = [...entry.errors.slice(-49), { ts: Date.now(), line, code, step }];
  map[lessonId] = entry;
  writeTelemetry(map);
}

export function getLessonTelemetry(lessonId: string): LessonTelemetry {
  const entry = readTelemetry()[lessonId];
  return {
    steps: entry && typeof entry.steps === "object" ? entry.steps : {},
    errors: Array.isArray(entry?.errors) ? entry.errors : []
  };
}

export function getLessonProgress(lessonId: string, totalSteps: number): LessonProgress {
  const entry = readAll()[lessonId];
  const doneSteps = Array.isArray(entry?.doneSteps)
    ? entry.doneSteps.filter((value): value is number => Number.isInteger(value) && value >= 0 && value < totalSteps)
    : [];
  const unique = Array.from(new Set(doneSteps)).sort((a, b) => a - b);
  return {
    doneSteps: unique,
    total: totalSteps,
    done: unique.length,
    percent: totalSteps > 0 ? Math.round((unique.length / totalSteps) * 100) : 0
  };
}

export function markStepDone(lessonId: string, stepIndex: number, totalSteps: number): LessonProgress {
  const map = readAll();
  const existing = map[lessonId]?.doneSteps ?? [];
  const next = Array.from(new Set([...existing, stepIndex])).filter(
    (value) => value >= 0 && value < totalSteps
  );
  map[lessonId] = { doneSteps: next, updatedAt: Date.now() };
  writeAll(map);
  return getLessonProgress(lessonId, totalSteps);
}

export function unmarkStepDone(lessonId: string, stepIndex: number, totalSteps: number): LessonProgress {
  const map = readAll();
  const existing = map[lessonId]?.doneSteps ?? [];
  map[lessonId] = {
    doneSteps: existing.filter((value) => value !== stepIndex && value >= 0 && value < totalSteps),
    updatedAt: Date.now()
  };
  writeAll(map);
  return getLessonProgress(lessonId, totalSteps);
}

export function resetLessonProgress(lessonId: string): void {
  const map = readAll();
  delete map[lessonId];
  writeAll(map);
}

export function getOverallProgress(lessonList: CourseSchema[]): { done: number; total: number; percent: number } {
  const map = readAll();
  let done = 0;
  let total = 0;
  for (const lesson of lessonList) {
    const steps = lesson.steps.length;
    total += steps;
    const entry = map[lesson.id];
    if (entry && Array.isArray(entry.doneSteps)) {
      done += new Set(entry.doneSteps.filter((value) => value >= 0 && value < steps)).size;
    }
  }
  return {
    done,
    total,
    percent: total > 0 ? Math.round((done / total) * 100) : 0
  };
}
