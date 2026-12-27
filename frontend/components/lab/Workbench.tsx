"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useT } from "../../lib/i18n/useT";
import { courses } from "../../lib/lab/catalog";
import { inferFocus, type CoachFocus } from "../../lib/lab/coach";
import {
  getLessonProgress,
  markStepDone,
  recordRunError,
  recordStepTime,
  saveQuizResult,
  unmarkStepDone
} from "../../lib/lab/progress";
import { evaluateSteps, runSimulation, type SimEvent, type SimError } from "../../lib/lab/sim";
import type { Board, CourseSchema } from "../../lib/lab/types";
import dynamic from "next/dynamic";
import { CodeEditor } from "./CodeEditor";
import { CodeReader } from "./CodeReader";
import { CoachWidget } from "./CoachWidget";
import { PrinciplePanel } from "./PrinciplePanel";
import { RealPanel } from "./RealPanel";
import { TourOverlay } from "./TourOverlay";
import { SerialMonitor } from "./SerialMonitor";
import { SimStage } from "./SimStage";
import { StepPanel } from "./StepPanel";

// WebGL board view — loaded lazily so three.js never touches SSR or first paint.
const Board3D = dynamic(() => import("./Board3D").then((module) => module.Board3D), {
  ssr: false,
  loading: () => <div className={styles.board3dLoading} />
});
import { WiringExercise } from "./WiringExercise";
import styles from "../../styles/lab.module.css";

interface WorkbenchProps {
  course: CourseSchema;
  board: Board;
}

const DEFAULT_INPUTS: Record<string, number> = { D2: 0, GPIO39: 0, A0: 512 };

export function Workbench({ course, board }: WorkbenchProps) {
  const t = useT("lab");
  const codeKey = `scms.lab.code.${course.id}`;

  // Pins the learner drives from the stage (button, knob). Their display state
  // follows the inputs; simulation events only report the electrical level.
  const buttonPins = useMemo(
    () =>
      course.sim.parts
        .filter((part) => part.type === "button" && part.pin)
        .map((part) => part.pin as string),
    [course.sim.parts]
  );
  const analogInputPins = useMemo(
    () =>
      course.sim.parts
        .filter((part) => part.type === "slider" && part.pin)
        .map((part) => part.pin as string),
    [course.sim.parts]
  );
  const seedAnalogInputs = useCallback(
    (source: Record<string, number>) =>
      Object.fromEntries(analogInputPins.map((pin) => [pin, source[pin] ?? 512])),
    [analogInputPins]
  );

  const [code, setCode] = useState(course.code_starter);
  const [codeLoaded, setCodeLoaded] = useState(false);
  const [inputs, setInputs] = useState<Record<string, number>>({ ...DEFAULT_INPUTS });
  const [pinStates, setPinStates] = useState<Record<string, number>>({});
  const [analogStates, setAnalogStates] = useState<Record<string, number>>(() =>
    seedAnalogInputs(DEFAULT_INPUTS)
  );
  const [rgb, setRgb] = useState({ r: 0, g: 0, b: 0 });
  const [buzzerOn, setBuzzerOn] = useState(false);
  const [serialLines, setSerialLines] = useState<string[]>([]);
  const [events, setEvents] = useState<SimEvent[]>([]);
  const [inputEvents, setInputEvents] = useState<SimEvent[]>([]);
  const [hasRun, setHasRun] = useState(false);
  const [running, setRunning] = useState(false);
  // 1x replays at wall-clock speed so delay() feels exactly like real hardware.
  const [speed, setSpeed] = useState<1 | 4>(1);
  const [error, setError] = useState<SimError | undefined>();
  const [fallback, setFallback] = useState(false);
  const [doneSteps, setDoneSteps] = useState<number[]>([]);
  const [currentStep, setCurrentStep] = useState(0);
  const [selectedPart, setSelectedPart] = useState<string | null>(null);
  const [mode, setMode] = useState<"sim" | "real">("sim");
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [codeTab, setCodeTab] = useState<"code" | "serial" | "read">("code");
  const [showTour, setShowTour] = useState(false);
  const timerRef = useRef<number | null>(null);
  const restartRef = useRef<number | null>(null);
  const runningRef = useRef(false);
  const speedRef = useRef<1 | 4>(1);
  speedRef.current = speed;
  const stepStartRef = useRef<{ index: number; at: number } | null>(null);
  const currentStepRef = useRef(currentStep);
  currentStepRef.current = currentStep;
  const codeRef = useRef(code);
  codeRef.current = code;
  const inputsRef = useRef(inputs);
  inputsRef.current = inputs;

  const stopPlayback = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (restartRef.current !== null) {
      window.clearTimeout(restartRef.current);
      restartRef.current = null;
    }
  }, []);

  // Teaching assistant: resume where the learner stopped, spotlight the
  // zone each step points at, and scroll it into view.
  const spotRefs = useRef<Record<CoachFocus, HTMLDivElement | null>>({
    board: null,
    stage: null,
    code: null,
    wiring: null,
    principle: null,
    quiz: null
  });

  useEffect(() => {
    const loaded = getLessonProgress(course.id, course.steps.length).doneSteps;
    setDoneSteps(loaded);
    // Resume at the first step the learner has not completed yet.
    const firstOpen = course.steps.findIndex((_, index) => !loaded.includes(index));
    setCurrentStep(firstOpen >= 0 ? firstOpen : 0);
    setQuizAnswers({});
    setQuizSubmitted(false);
  }, [course.id, course.steps.length]);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem("scms.lab.tour.v1")) {
        setShowTour(true);
      }
    } catch {
      // Storage unavailable: skip the tour rather than nag on every visit.
    }
  }, []);

  const closeTour = () => {
    setShowTour(false);
    try {
      window.localStorage.setItem("scms.lab.tour.v1", "done");
    } catch {
      // Ignore storage failures.
    }
  };

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(codeKey);
      if (saved) {
        setCode(saved);
      }
    } catch {
      // Ignore storage failures; the starter code remains usable.
    }
    setCodeLoaded(true);
  }, [codeKey]);

  useEffect(() => {
    if (!codeLoaded) {
      return;
    }
    try {
      window.localStorage.setItem(codeKey, code);
    } catch {
      // Ignore storage failures.
    }
  }, [code, codeKey, codeLoaded]);

  useEffect(() => {
    const satisfied = evaluateSteps(course.steps, { events, code, hasRun, inputEvents });
    const additions = satisfied.filter((index) => !doneSteps.includes(index));
    if (additions.length === 0) {
      return;
    }
    for (const index of additions) {
      markStepDone(course.id, index, course.steps.length);
    }
    setDoneSteps((previous) =>
      Array.from(new Set([...previous, ...additions])).sort((a, b) => a - b)
    );
  }, [course.id, course.steps, events, code, hasRun, inputEvents, doneSteps]);

  useEffect(() => {
    if (doneSteps.includes(currentStep)) {
      const start = stepStartRef.current;
      if (start && start.index === currentStep) {
        recordStepTime(course.id, currentStep, performance.now() - start.at);
        stepStartRef.current = null;
      }
      return;
    }
    if (!stepStartRef.current || stepStartRef.current.index !== currentStep) {
      stepStartRef.current = { index: currentStep, at: performance.now() };
    }
  }, [course.id, currentStep, doneSteps]);

  const applyEvent = useCallback((event: SimEvent) => {
    switch (event.kind) {
      case "pin":
        setPinStates((previous) => ({ ...previous, [event.pin]: event.value }));
        break;
      case "analog":
        setAnalogStates((previous) => ({ ...previous, [event.pin]: event.value }));
        setPinStates((previous) => ({ ...previous, [event.pin]: event.value > 0 ? 1 : 0 }));
        break;
      case "serial":
        setSerialLines((previous) => [...previous.slice(-19), event.text]);
        break;
      case "warn":
        setSerialLines((previous) => [...previous.slice(-19), `⚠ ${t(`sim.${event.code}`)}`]);
        break;
      case "rgb":
        setRgb({ r: event.r, g: event.g, b: event.b });
        break;
      case "buzzer":
        setBuzzerOn(event.on);
        break;
      default:
        break;
    }
  }, [t]);

  const runOnceRef = useRef<() => void>(() => {});

  const scheduleRun = useCallback((delay: number) => {
    if (restartRef.current !== null) {
      window.clearTimeout(restartRef.current);
    }
    restartRef.current = window.setTimeout(() => {
      restartRef.current = null;
      runOnceRef.current();
    }, delay);
  }, []);

  const startPlayback = useCallback(
    (events: SimEvent[]) => {
      if (events.length === 0) {
        setRunning(false);
        runningRef.current = false;
        return;
      }
      setRunning(true);
      runningRef.current = true;
      // Real-time playback: virtual event time maps 1:1 to wall clock (x speed).
      // No compression — delay(500) really waits 500 ms, like actual hardware.
      const total = events.reduce((maximum, event) => Math.max(maximum, event.at), 0);
      let index = 0;
      const started = performance.now();

      const tick = () => {
        const elapsed = performance.now() - started;
        const virtual = elapsed * speedRef.current;
        while (index < events.length && events[index].at <= virtual) {
          applyEvent(events[index]);
          index += 1;
        }
        if (index >= events.length) {
          timerRef.current = null;
          if (runningRef.current) {
            restartRef.current = window.setTimeout(() => {
              restartRef.current = null;
              runOnceRef.current();
            }, 350);
          } else {
            setRunning(false);
          }
          return;
        }
        timerRef.current = window.setTimeout(tick, 40);
      };
      tick();
    },
    [applyEvent]
  );

  const handleRun = useCallback(() => {
    stopPlayback();
    const result = runSimulation(codeRef.current, course.sim.tier, course.sim.circuit, {
      inputs: inputsRef.current,
      board: course.board
    });

    setError(result.error);
    if (result.error) {
      recordRunError(course.id, result.error.line, result.error.code, currentStepRef.current);
    }
    setFallback(Boolean(result.fallback));
    setEvents(result.events);
    setHasRun(true);
    setSerialLines([]);
    setPinStates({});
    setAnalogStates(seedAnalogInputs(inputsRef.current));
    setRgb({ r: 0, g: 0, b: 0 });
    setBuzzerOn(false);

    if (result.error) {
      setRunning(false);
      runningRef.current = false;
      return;
    }
    startPlayback(result.events);
  }, [course.id, course.sim.tier, course.sim.circuit, course.board, stopPlayback, startPlayback, seedAnalogInputs]);

  runOnceRef.current = handleRun;

  // While running, a code change re-runs the sketch automatically (debounced),
  // so "what I write really takes effect on the hardware" like the reference apps.
  const prevCodeRef = useRef<string | null>(null);
  useEffect(() => {
    if (prevCodeRef.current === null) {
      prevCodeRef.current = code;
      return;
    }
    if (prevCodeRef.current === code) {
      return;
    }
    prevCodeRef.current = code;
    if (!runningRef.current) {
      return;
    }
    scheduleRun(900);
  }, [code, scheduleRun]);

  const prevInputsRef = useRef<string | null>(null);
  useEffect(() => {
    const snapshot = JSON.stringify(inputs);
    if (prevInputsRef.current === null) {
      prevInputsRef.current = snapshot;
      return;
    }
    if (prevInputsRef.current === snapshot) {
      return;
    }
    prevInputsRef.current = snapshot;
    if (!runningRef.current) {
      return;
    }
    scheduleRun(150);
  }, [inputs, scheduleRun]);

  useEffect(() => stopPlayback, [stopPlayback]);

  const handleStop = () => {
    stopPlayback();
    runningRef.current = false;
    setRunning(false);
  };

  const handleReset = () => {
    stopPlayback();
    runningRef.current = false;
    setRunning(false);
    setCode(course.code_starter);
    setEvents([]);
    setHasRun(false);
    setError(undefined);
    setSerialLines([]);
    setPinStates({});
    setAnalogStates(seedAnalogInputs(inputsRef.current));
    setRgb({ r: 0, g: 0, b: 0 });
    setBuzzerOn(false);
  };

  const handleInputChange = (pin: string, value: number) => {
    setInputs((previous) => ({ ...previous, [pin]: value }));
    if (analogInputPins.includes(pin)) {
      setAnalogStates((previous) => ({ ...previous, [pin]: value }));
    }
    // Learner-driven input changes are tracked separately from the simulation
    // event stream, so steps that ask for a click or a knob drag can tell the
    // two apart. Button inputs report the level the pin would read: held down
    // pulls it LOW.
    const event: SimEvent = analogInputPins.includes(pin)
      ? { at: Date.now(), kind: "analog", pin, value }
      : { at: Date.now(), kind: "pin", pin, value: value > 0 ? 0 : 1 };
    setInputEvents((previous) => [...previous.slice(-199), event]);
  };

  const toggleStep = (index: number) => {
    const isDone = doneSteps.includes(index);
    if (isDone) {
      setDoneSteps(
        unmarkStepDone(course.id, index, course.steps.length).doneSteps
      );
      return;
    }
    setDoneSteps(markStepDone(course.id, index, course.steps.length).doneSteps);
  };

  const pressedPins = useMemo(
    () =>
      Object.fromEntries(buttonPins.map((pin) => [pin, (inputs[pin] ?? 0) > 0 ? 1 : 0])),
    [buttonPins, inputs]
  );

  const lessonPins = useMemo(() => {
    const pins = new Set<string>();
    for (const part of course.sim.parts) {
      if (part.pin) {
        pins.add(part.pin);
      }
    }
    for (const row of course.wiring) {
      if (/^(D|A|GPIO|P)\d*/.test(row[1])) {
        pins.add(row[1]);
      }
    }
    return Array.from(pins);
  }, [course]);

  // Parts rendered as 3D breadboard components: everything except the
  // serial screen and parts that already live on the board itself.
  const externalParts = useMemo(() => {
    const onboardPins = course.board === "kzb" ? ["P7", "GPIO39"] : ["D13"];
    return course.sim.parts.filter(
      (part) => part.type !== "screen" && !(part.pin && onboardPins.includes(part.pin))
    );
  }, [course]);

  const siblingCourses = useMemo(
    () => courses.filter((item) => item.board === course.board),
    [course.board]
  );
  const position = siblingCourses.findIndex((item) => item.id === course.id);
  const previousCourse = siblingCourses[position - 1];
  const nextCourse = siblingCourses[position + 1];

  const quizScore = course.quiz.reduce(
    (score, question, index) => score + (quizAnswers[index] === question.answer ? 1 : 0),
    0
  );
  const completed = doneSteps.length === course.steps.length && course.steps.length > 0;
  const stepDone = doneSteps.includes(currentStep);
  const focusTarget: CoachFocus =
    completed && course.quiz.length > 0 ? "quiz" : inferFocus(course.steps[currentStep]);

  const scrollFocus = useCallback(() => {
    spotRefs.current[focusTarget]?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusTarget]);

  // When the step changes, gently reveal its target zone if it is off-screen.
  useEffect(() => {
    spotRefs.current[focusTarget]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [focusTarget, course.id]);

  const coachNext = useCallback(() => {
    if (currentStep < course.steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      scrollFocus();
    }
  }, [course.steps.length, currentStep, scrollFocus]);

  const spotClass = (focus: CoachFocus) =>
    focus === focusTarget
      ? `${styles.coachSpot} ${styles.coachSpotActive}`
      : styles.coachSpot;
  const setSpotRef = (focus: CoachFocus) => (node: HTMLDivElement | null) => {
    spotRefs.current[focus] = node;
  };

  return (
    <div className={styles.workbench}>
      <div className={styles.workbenchHead}>
        <div>
          <Link href="/lab" className={styles.backLink}>
            <i className="fas fa-arrow-left" /> {t("workbench.backToHome")}
          </Link>
          <h1>{course.title}</h1>
          <p>{course.summary}</p>
        </div>
        <div className={styles.workbenchControls}>
          {course.preview ? (
            <button
              type="button"
              className={styles.softButton}
              onClick={() => setShowPreview(true)}
            >
              <i className="fas fa-eye" /> {t("workbench.previewButton")}
            </button>
          ) : null}
          <div className={styles.modeSwitch}>
            <button
              type="button"
              className={mode === "sim" ? styles.modeActive : styles.modeButton}
              onClick={() => setMode("sim")}
            >
              <i className="fas fa-flask" /> {t("workbench.modeSim")}
            </button>
            <button
              type="button"
              className={mode === "real" ? styles.modeActive : styles.modeButton}
              onClick={() => setMode("real")}
              title={t("workbench.modeRealHint")}
            >
              <i className="fas fa-usb" /> {t("workbench.modeReal")}
            </button>
          </div>
          <span className={styles.tierBadge}>
            {t("workbench.tier", { tier: course.sim.tier })}
            {fallback ? ` · ${t("workbench.fallback")}` : ""}
          </span>
        </div>
      </div>

      <div className={styles.quadGrid}>
        <div className={spotClass("board")} ref={setSpotRef("board")}>
          <Board3D
            board={board}
            activePins={pinStates}
            analogPins={analogStates}
            rgb={rgb}
            lessonPins={lessonPins}
            avoidPins={course.avoid_pins ?? []}
            serialLines={serialLines}
            externalParts={externalParts}
            pressedPins={pressedPins}
            selectedPart={selectedPart}
            onSelectPart={setSelectedPart}
          />
        </div>

        <div className={spotClass("stage")} ref={setSpotRef("stage")}>
          <SimStage
            parts={course.sim.parts}
            pinStates={pinStates}
            analogPins={analogStates}
            rgb={rgb}
            buzzerOn={buzzerOn}
            inputs={inputs}
            serialLines={serialLines}
            running={running}
            onInputChange={handleInputChange}
          />
        </div>

        <StepPanel
          steps={course.steps}
          doneSteps={doneSteps}
          currentStep={currentStep}
          completed={completed}
          onSelect={setCurrentStep}
          onToggle={toggleStep}
        />

        <div className={spotClass("code")} ref={setSpotRef("code")}>
          {mode === "real" ? (
          <section className={styles.card}>
            <div className={styles.cardHead}>
              <h2>
                <i className="fas fa-usb" /> {t("workbench.modeReal")}
              </h2>
            </div>
            <RealPanel code={course.code_starter} boardKind={board.id === "kzb" ? "kzb" : "uno"} />
          </section>
        ) : (
          <section className={styles.card}>
            <div className={styles.cardHead}>
              <h2>
                <i className="fas fa-code" /> {t("workbench.codeSerial")}
              </h2>
              <div className={styles.runControls}>
                <button
                  type="button"
                  className={styles.softButton}
                  onClick={() => setSpeed(speed === 1 ? 4 : 1)}
                  title={t("workbench.speedHint")}
                >
                  <i className="fas fa-gauge-high" /> {t("workbench.speed", { x: speed })}
                </button>
                <button
                  type="button"
                  className={styles.runButton}
                  onClick={handleRun}
                  disabled={running}
                >
                  <i className="fas fa-play" /> {t("workbench.run")}
                </button>
                <button
                  type="button"
                  className={styles.softButton}
                  onClick={handleStop}
                  disabled={!running}
                >
                  <i className="fas fa-stop" /> {t("workbench.stop")}
                </button>
                <button type="button" className={styles.iconButton} onClick={handleReset} title={t("workbench.reset")}>
                  <i className="fas fa-rotate-left" />
                </button>
              </div>
            </div>
            {course.sim.tier === 0 ? (
              <p className={styles.previewNote}>
                <i className="fas fa-circle-info" /> {t("workbench.previewOnly")}
              </p>
            ) : null}
            <div className={styles.editorTabs}>
              <button
                type="button"
                className={codeTab === "code" ? styles.editorTabActive : styles.editorTab}
                onClick={() => setCodeTab("code")}
              >
                <i className="fas fa-code" /> {t("workbench.tabCode")}
              </button>
              <button
                type="button"
                className={codeTab === "serial" ? styles.editorTabActive : styles.editorTab}
                onClick={() => setCodeTab("serial")}
              >
                <i className="fas fa-terminal" /> {t("workbench.tabSerial")}
              </button>
              {course.code_explain && course.code_explain.length > 0 ? (
                <button
                  type="button"
                  className={codeTab === "read" ? styles.editorTabActive : styles.editorTab}
                  onClick={() => setCodeTab("read")}
                >
                  <i className="fas fa-book-open" /> {t("workbench.tabRead")}
                </button>
              ) : null}
            </div>
            {codeTab === "code" ? (
              <CodeEditor value={code} onChange={setCode} errorLine={error?.line} />
            ) : null}
            {codeTab === "serial" ? <SerialMonitor lines={serialLines} error={error} /> : null}
            {codeTab === "read" && course.code_explain ? (
              <CodeReader code={course.code_starter} segments={course.code_explain} />
            ) : null}
          </section>
          )}
        </div>
      </div>

      <div className={styles.extrasGrid}>
        <div className={spotClass("wiring")} ref={setSpotRef("wiring")}>
          <section className={styles.card}>
            <div className={styles.cardHead}>
              <h2>
                <i className="fas fa-plug" /> {t("workbench.wiringTitle")}
              </h2>
            </div>
            <WiringExercise wiring={course.wiring} />
            <table className={styles.wiringTable}>
              <tbody>
                {course.wiring.map((row, index) => (
                  <tr key={index}>
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>

        {course.principle ? (
          <div className={spotClass("principle")} ref={setSpotRef("principle")}>
            <PrinciplePanel principle={course.principle} />
          </div>
        ) : null}

        <div className={spotClass("quiz")} ref={setSpotRef("quiz")}>
          <section className={styles.card}>
            <div className={styles.cardHead}>
              <h2>
                <i className="fas fa-circle-question" /> {t("workbench.quizTitle")}
              </h2>
            </div>
            {course.quiz.map((question, questionIndex) => (
              <div key={questionIndex} className={styles.quizQuestion}>
                <strong>
                  {questionIndex + 1}. {question.q}
                </strong>
                <div className={styles.quizOptions}>
                  {question.options.map((option, optionIndex) => (
                    <label key={optionIndex} className={styles.quizOption}>
                      <input
                        type="radio"
                        name={`quiz-${course.id}-${questionIndex}`}
                        checked={quizAnswers[questionIndex] === optionIndex}
                        onChange={() => {
                          setQuizAnswers((previous) => ({ ...previous, [questionIndex]: optionIndex }));
                          setQuizSubmitted(false);
                        }}
                      />
                      {option}
                    </label>
                  ))}
                </div>
              </div>
            ))}
            <div className={styles.quizFooter}>
              <button
                type="button"
                className={styles.softButton}
                onClick={() => {
                  setQuizSubmitted(true);
                  saveQuizResult(course.id, quizScore, course.quiz.length);
                }}
                disabled={Object.keys(quizAnswers).length < course.quiz.length}
              >
                <i className="fas fa-check" /> {t("workbench.quizSubmit")}
              </button>
              {quizSubmitted ? (
                <>
                  <span className={styles.quizResult}>
                    {t("workbench.quizResult", { correct: quizScore, total: course.quiz.length })}
                  </span>
                  <button
                    type="button"
                    className={styles.softButton}
                    onClick={() => {
                      setQuizAnswers({});
                      setQuizSubmitted(false);
                    }}
                  >
                    <i className="fas fa-rotate-right" /> {t("workbench.quizRetry")}
                  </button>
                </>
              ) : null}
            </div>
          </section>
        </div>

        <section className={styles.card}>
          <div className={styles.cardHead}>
            <h2>
              <i className="fas fa-lightbulb" /> {t("workbench.notesTitle")}
            </h2>
          </div>
          <p className={styles.teachingNote}>{course.teaching_notes}</p>
        </section>

        <section className={`${styles.card} ${styles.fidelityCard}`}>
          <div className={styles.cardHead}>
            <h2>
              <i className="fas fa-microchip" /> {t("workbench.fidelityTitle")}
            </h2>
          </div>
          <ul className={styles.fidelityList}>
            <li>{t("workbench.fidelityJitter")}</li>
            <li>{t("workbench.fidelityBrightness")}</li>
            <li>{t("workbench.fidelityTiming")}</li>
            <li>{t("workbench.fidelityReset")}</li>
            <li>{t("workbench.fidelityCurrent")}</li>
          </ul>
        </section>
      </div>

      <div className={styles.lessonNav}>
        {previousCourse ? (
          <Link href={`/lab/lesson/${previousCourse.id}`}>
            <i className="fas fa-chevron-left" /> {t("workbench.prevLesson")}
          </Link>
        ) : (
          <span />
        )}
        {nextCourse ? (
          <Link href={`/lab/lesson/${nextCourse.id}`}>
            {t("workbench.nextLesson")} <i className="fas fa-chevron-right" />
          </Link>
        ) : (
          <span />
        )}
      </div>

      {showPreview && course.preview ? (
        <div className={styles.previewOverlay} onClick={() => setShowPreview(false)}>
          <div
            className={styles.previewModal}
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.cardHead}>
              <h2>
                <i className="fas fa-eye" /> {t("workbench.previewTitle")}
              </h2>
              <button
                type="button"
                className={styles.iconButton}
                onClick={() => setShowPreview(false)}
              >
                <i className="fas fa-xmark" />
              </button>
            </div>
            <p className={styles.previewDesc}>{course.preview.desc}</p>
            {course.preview.serial.length > 0 ? (
              <div className={styles.previewSerial}>
                <span className={styles.previewSerialTitle}>
                  {t("workbench.previewSerial")}
                </span>
                {course.preview.serial.map((line, index) => (
                  <div key={index} className={styles.previewSerialLine}>
                    {line}
                  </div>
                ))}
              </div>
            ) : (
              <p className={styles.previewNoSerial}>{t("workbench.previewNoSerial")}</p>
            )}
            <p className={styles.previewHint}>{t("workbench.previewHint")}</p>
          </div>
        </div>
      ) : null}

      {showTour ? <TourOverlay onClose={closeTour} /> : null}

      <CoachWidget
        course={course}
        currentStep={currentStep}
        stepDone={stepDone}
        completed={completed}
        quizDone={quizSubmitted}
        quizCorrect={quizScore}
        quizTotal={course.quiz.length}
        nextHref={nextCourse ? `/lab/lesson/${nextCourse.id}` : undefined}
        nextTitle={nextCourse?.title}
        error={error}
        running={running}
        onNext={coachNext}
        onFocus={scrollFocus}
      />
    </div>
  );
}
