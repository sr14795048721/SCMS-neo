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

/** Whitespace-insensitive compare: students retype snippets with their own spacing. */
function squeeze(value: string): string {
  return value.replace(/\s+/g, "");
}

export function matchesExpectation(expect: string, context: CheckContext): boolean {
  if (!expect || expect === "manual") {
    return false;
  }

  const inputEvents = context.inputEvents ?? [];

  if (expect.startsWith("code_edit:")) {
    const snippet = squeeze(expect.slice("code_edit:".length));
    return snippet.length > 0 && squeeze(context.code).includes(snippet);
  }

  if (expect.startsWith("code_count:")) {
    // code_count:delay(100)=2 — the snippet must appear at least N times, so
    // "change both delays" cannot be satisfied by editing only one of them.
    const body = expect.slice("code_count:".length);
    const split = body.lastIndexOf("=");
    const snippet = split > 0 ? squeeze(body.slice(0, split)) : "";
    const needed = Number(body.slice(split + 1));
    if (!snippet || !Number.isFinite(needed) || needed <= 0) {
      return false;
    }
    const haystack = squeeze(context.code);
    let found = 0;
    let index = haystack.indexOf(snippet);
    while (index !== -1) {
      found += 1;
      index = haystack.indexOf(snippet, index + snippet.length);
    }
    return found >= needed;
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
    // Any analog write on the pin counts: a knob parked at 0 still drives it.
    return context.events.some((event) => event.kind === "analog" && event.pin === pin);
  }

  if (expect.startsWith("blink:")) {
    // The pin must have been both HIGH and LOW at least once: a real blink.
    const pin = expect.slice("blink:".length);
    const levels = new Set<number>();
    for (const event of context.events) {
      if (event.kind === "pin" && event.pin === pin) {
        levels.add(event.value);
      }
    }
    return levels.has(0) && levels.has(1);
  }

  if (expect.startsWith("rgb:")) {
    // Exact colour, e.g. rgb:0,255,0 — "the lamp turned green".
    const [r, g, b] = expect.slice("rgb:".length).split(",").map(Number);
    return context.events.some(
      (event) => event.kind === "rgb" && event.r === r && event.g === g && event.b === b
    );
  }

  switch (expect) {
    case "led_blink": {
      // Some pin must have gone both HIGH and LOW: two HIGH writes in a row
      // are not a blink.
      const levels = new Map<string, Set<number>>();
      for (const event of context.events) {
        if (event.kind !== "pin") {
          continue;
        }
        const seen = levels.get(event.pin) ?? new Set<number>();
        seen.add(event.value);
        levels.set(event.pin, seen);
      }
      return [...levels.values()].some((seen) => seen.has(0) && seen.has(1));
    }
    case "led_on":
      return context.events.some((event) => event.kind === "pin" && event.value > 0);
    case "button_led":
      // Only a learner-driven input counts: a plain run reads the button pin
      // too, and that must not tick the step on its own.
      return inputEvents.some(
        (event) => event.kind === "pin" && (event.pin === "D2" || event.pin === "GPIO39")
      );
    case "pwm_change":
      // The learner moved an analog input (knob). analogWrite output events must
      // not count here, otherwise a plain run would pass the step untouched.
      return inputEvents.some((event) => event.kind === "analog" && /^A\d+$/.test(event.pin));
    case "rgb_color":
      return context.events.some((event) => event.kind === "rgb");
    case "rgb_cycle": {
      // At least three different colours: a cycle, not a single tint.
      const colors = new Set<string>();
      for (const event of context.events) {
        if (event.kind === "rgb") {
          colors.add(`${event.r},${event.g},${event.b}`);
        }
      }
      return colors.size >= 3;
    }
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
