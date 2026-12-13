import type { CoachFocus } from "./coach";

export type SimTier = 0 | 1 | 2 | 3;

export type PinType = "digital" | "pwm" | "analog" | "power";

export interface BoardPin {
  id: string;
  label: string;
  type: PinType;
  note: string;
}

export interface BoardPart {
  id: string;
  mesh: string;
  label: string;
  desc: string;
  pins: string[];
  interactive?: "press" | "turn";
  lessons: string[];
}

export interface Board {
  id: string;
  name: string;
  tagline: string;
  accent: string;
  pins: BoardPin[];
  parts: BoardPart[];
}

export type SimPartType =
  | "led"
  | "button"
  | "slider"
  | "buzzer"
  | "rgb"
  | "screen"
  | "resistor";

export interface SimPart {
  type: SimPartType;
  pin?: string;
  label: string;
}

export interface SimConfig {
  tier: SimTier;
  circuit: string;
  parts: SimPart[];
}

export interface LessonStep {
  say: string;
  expect: string;
  auto_check: boolean;
  hint?: string;
  focus?: CoachFocus;
}

export interface LessonQuiz {
  q: string;
  options: string[];
  answer: number;
}

export interface CodeExplain {
  lines: number[];
  title: string;
  text: string;
}

export interface LessonPreview {
  desc: string;
  serial: string[];
}

export interface CoursePrinciple {
  kind: "pullup" | "adcpwm" | "resistor" | "buzzer";
  facts: string[][];
}

export interface CourseTranslation {
  title?: string;
  summary?: string;
}

export interface CourseSchema {
  id: string;
  board: string;
  title: string;
  summary: string;
  level: string;
  minutes: number;
  components: string[];
  sim: SimConfig;
  steps: LessonStep[];
  wiring: string[][];
  code_starter: string;
  quiz: LessonQuiz[];
  teaching_notes: string;
  code_explain?: CodeExplain[];
  preview?: LessonPreview;
  principle?: CoursePrinciple;
  avoid_pins?: string[];
  i18n?: Record<string, CourseTranslation>;
}

export interface LessonProgress {
  doneSteps: number[];
  total: number;
  done: number;
  percent: number;
}
