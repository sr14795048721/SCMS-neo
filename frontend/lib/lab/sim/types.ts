export type SimEvent =
  | { at: number; kind: "pin"; pin: string; value: number }
  | { at: number; kind: "analog"; pin: string; value: number }
  | { at: number; kind: "serial"; text: string }
  | { at: number; kind: "rgb"; r: number; g: number; b: number }
  | { at: number; kind: "buzzer"; on: boolean; frequency?: number }
  | { at: number; kind: "info"; text: string }
  | { at: number; kind: "warn"; code: string };

export type SimInputs = Record<string, number>;

export interface SimError {
  line: number;
  code: string;
  detail: string;
}

export interface SimRunResult {
  events: SimEvent[];
  error?: SimError;
  virtualMs: number;
  fallback?: boolean;
}

export interface SimRunOptions {
  inputs?: SimInputs;
  maxVirtualMs?: number;
  maxSteps?: number;
  board?: string;
}

export interface CheckContext {
  events: SimEvent[];
  code: string;
  hasRun: boolean;
  /** Stage input changes made by the learner (button clicks, knob drags). */
  inputEvents?: SimEvent[];
}

export type PinResolver = (pin: number | string) => string;
