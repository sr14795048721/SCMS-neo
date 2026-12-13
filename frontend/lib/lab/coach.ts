import rulesRaw from "./data/coach-rules.json";
import type { LessonStep } from "./types";

/* Teaching-assistant focus model.
   Each lesson step points the learner at one workbench zone.
   The zone is inferred from the step text via keyword rules stored in
   coach-rules.json (course copy is Chinese, so match patterns live in
   data, not in source). Courses may override with an explicit `focus`. */

export type CoachFocus =
  | "board"
  | "stage"
  | "code"
  | "wiring"
  | "principle"
  | "quiz";

const RULES: Array<[RegExp, CoachFocus]> = rulesRaw.map((rule) => [
  new RegExp(rule.pattern),
  rule.focus as CoachFocus
]);

export function inferFocus(step: LessonStep | undefined): CoachFocus {
  if (!step) {
    return "stage";
  }
  if (step.focus) {
    return step.focus;
  }
  const text = `${step.say} ${step.expect}`;
  for (const [pattern, focus] of RULES) {
    if (pattern.test(text)) {
      return focus;
    }
  }
  return "stage";
}
