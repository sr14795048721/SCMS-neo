import { SimEvent, SimInputs, SimRunOptions, SimRunResult } from "./types";

function readInput(inputs: SimInputs | undefined, pin: string, fallback: number): number {
  const value = inputs?.[pin];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function blink(events: SimEvent[], pin: string, halfPeriod: number, cycles: number): number {
  let at = 0;
  for (let index = 0; index < cycles; index += 1) {
    events.push({ at, kind: "pin", pin, value: 1 });
    at += halfPeriod;
    events.push({ at, kind: "pin", pin, value: 0 });
    at += halfPeriod;
  }
  return at;
}

function rgbCycle(events: SimEvent[]): number {
  // Red → green → blue, exactly what the k1 starter sketch writes. Yellow is
  // left out on purpose: step 3 asks the learner to predict rgbWrite(255,255,0),
  // so the behaviour sim must not show it first.
  const palette = [
    { r: 255, g: 0, b: 0 },
    { r: 0, g: 255, b: 0 },
    { r: 0, g: 0, b: 255 }
  ];
  let at = 0;
  for (const color of palette) {
    events.push({ at, kind: "rgb", ...color });
    at += 500;
  }
  return at;
}

/**
 * Tier-0 behavior simulator. It produces a deterministic event timeline
 * without interpreting student code, so it also works as a weak-network fallback.
 */
export function runL0(circuit: string, options: SimRunOptions = {}): SimRunResult {
  const inputs = options.inputs;
  const events: SimEvent[] = [];
  let virtualMs = 0;

  switch (circuit) {
    case "led-d13": {
      virtualMs = blink(events, "D13", 500, 6);
      break;
    }
    case "led-d8": {
      virtualMs = blink(events, "D8", 300, 8);
      break;
    }
    case "button-led": {
      const isKzb = inputs && "GPIO39" in inputs;
      const inputPin = isKzb ? "GPIO39" : "D2";
      const outputPin = isKzb ? "P7" : "D13";
      const state = readInput(inputs, inputPin, 0) > 0 ? 1 : 0;
      events.push({ at: 0, kind: "pin", pin: inputPin, value: state });
      events.push({ at: 0, kind: "pin", pin: outputPin, value: state });
      events.push({ at: 200, kind: "pin", pin: inputPin, value: state });
      events.push({ at: 200, kind: "pin", pin: outputPin, value: state });
      virtualMs = 400;
      break;
    }
    case "pwm-led": {
      const value = Math.round(readInput(inputs, "A0", 512));
      events.push({ at: 0, kind: "analog", pin: "A0", value });
      events.push({ at: 0, kind: "analog", pin: "D9", value: Math.round(value / 4) });
      events.push({ at: 0, kind: "serial", text: String(value) });
      events.push({ at: 200, kind: "analog", pin: "D9", value: Math.round(value / 4) });
      virtualMs = 400;
      break;
    }
    case "serial-buzzer": {
      for (let index = 0; index < 3; index += 1) {
        const at = index * 1000;
        events.push({ at, kind: "serial", text: `count=${index}` });
        events.push({ at, kind: "pin", pin: "D13", value: 1 });
        events.push({ at, kind: "buzzer", on: true, frequency: 440 });
        events.push({ at: at + 100, kind: "buzzer", on: false });
        events.push({ at: at + 500, kind: "pin", pin: "D13", value: 0 });
      }
      virtualMs = 3000;
      break;
    }
    case "rgb-cycle": {
      virtualMs = rgbCycle(events);
      break;
    }
    case "button-rgb": {
      const state = readInput(inputs, "GPIO39", 0) > 0 ? 1 : 0;
      events.push({ at: 0, kind: "pin", pin: "GPIO39", value: state });
      events.push(
        state
          ? { at: 0, kind: "rgb", r: 0, g: 255, b: 0 }
          : { at: 0, kind: "rgb", r: 255, g: 0, b: 0 }
      );
      virtualMs = 400;
      break;
    }
    default: {
      virtualMs = blink(events, "D13", 500, 6);
      break;
    }
  }

  events.sort((a, b) => a.at - b.at);
  return { events, virtualMs };
}
