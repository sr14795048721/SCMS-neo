import { LessonStep, SimTier } from "../types";
import { runL0 } from "./l0";
import { runL1 } from "./l1";
import { CheckContext, SimRunOptions, SimRunResult } from "./types";

export * from "./types";
export { runL0 } from "./l0";
export { runL1 } from "./l1";

/**
 * Tier selection with automatic degradation: L2/L3 are not available in the
 * browser-only MVP, so they fall back to the interpreter (L1).
 */
export function runSimulation(
  code: string,
  tier: SimTier,
  circuit: string,
  options: SimRunOptions = {}
): SimRunResult {
  if (tier === 0) {
    return runL0(circuit, options);
  }
  if (tier === 1) {
    return runL1(code, options);
  }
  const result = runL1(code, options);
  return { ...result, fallback: true };
}

export function matchesExpectation(expect: string, context: CheckContext): boolean {
  if (!expect || expect === "manual") {
    return false;
  }

  if (expect.startsWith("code_edit:")) {
    const snippet = expect.slice("code_edit:".length);
    return snippet.length > 0 && context.code.includes(snippet);
  }

  if (expect.startsWith("serial:")) {
    const needle = expect.slice("serial:".length);
    return context.events.some(
      (event) => event.kind === "serial" && (needle ? event.text.includes(needle) : event.text.length > 0)
    );
  }

  if (expect.startsWith("pin:")) {
    const parts = expect.split(":");
    const pin = parts[1];
    const value = Number(parts[2]);
    return context.events.some(
      (event) => event.kind === "pin" && event.pin === pin && event.value === value
    );
  }

  if (expect.startsWith("analog:")) {
    const pin = expect.slice("analog:".length);
    return context.events.some((event) => event.kind === "analog" && event.pin === pin && event.value > 0);
  }

  switch (expect) {
    case "led_blink":
      return context.events.filter((event) => event.kind === "pin").length >= 2;
    case "led_on":
      return context.events.some((event) => event.kind === "pin" && event.value > 0);
    case "button_led":
      return context.events.some(
        (event) => event.kind === "pin" && (event.pin === "D2" || event.pin === "GPIO39")
      );
    case "pwm_change":
      return context.events.some((event) => event.kind === "analog" && event.value > 0);
    case "rgb_color":
      return context.events.some((event) => event.kind === "rgb");
    case "buzzer_on":
      return context.events.some((event) => event.kind === "buzzer" && event.on);
    default:
      return false;
  }
}

export function evaluateSteps(steps: LessonStep[], context: CheckContext): number[] {
  return steps
    .map((step, index) => (step.auto_check && matchesExpectation(step.expect, context) ? index : -1))
    .filter((index) => index >= 0);
}
