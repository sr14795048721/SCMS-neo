import classroomData from "./data/classroom.json";
import { CourseSchema, LessonProgress } from "./types";
import { getLessonProgress, getLessonTelemetry, getQuizResult } from "./progress";

export interface ClassroomStudent {
  id: string;
  name: string;
  progress: Record<string, number>;
  quiz: Record<string, number[]>;
}

export interface ClassroomInfo {
  id: string;
  name: string;
  students: ClassroomStudent[];
}

interface ClassroomFile {
  classes: ClassroomInfo[];
}

export interface LessonStat {
  lesson: CourseSchema;
  started: number;
  completed: number;
  avgPercent: number;
}

export interface QuizQuestionStat {
  index: number;
  answered: number;
  correct: number;
  rate: number;
}

export interface StudentRow {
  student: ClassroomStudent;
  doneSteps: number;
  totalSteps: number;
  percent: number;
  completedLessons: number;
  quizCorrect: number;
  quizTotal: number;
  perLesson: LessonProgress[];
}

export const classrooms: ClassroomInfo[] = (classroomData as ClassroomFile).classes;

export function getClassroom(id: string | undefined): ClassroomInfo {
  return classrooms.find((item) => item.id === id) ?? classrooms[0];
}

const LOCAL_STUDENT_ID = "__local__";

function stepCount(course: CourseSchema, done: number): number {
  return Math.max(0, Math.min(done, course.steps.length));
}

export function buildStudentRow(
  student: ClassroomStudent,
  lessonList: CourseSchema[],
  isLocal: boolean
): StudentRow {
  let doneSteps = 0;
  let totalSteps = 0;
  let completedLessons = 0;
  let quizCorrect = 0;
  let quizTotal = 0;
  const perLesson: LessonProgress[] = [];

  for (const lesson of lessonList) {
    const total = lesson.steps.length;
    totalSteps += total;
    let done: number;
    if (isLocal) {
      done = getLessonProgress(lesson.id, total).done;
    } else {
      done = stepCount(lesson, student.progress[lesson.id] ?? 0);
    }
    doneSteps += done;
    if (done >= total && total > 0) {
      completedLessons += 1;
    }
    perLesson.push({
      doneSteps: [],
      total,
      done,
      percent: total > 0 ? Math.round((done / total) * 100) : 0
    });

    const answers = student.quiz[lesson.id];
    if (Array.isArray(answers)) {
      lesson.quiz.forEach((_, index) => {
        quizTotal += 1;
        if (answers[index] === 1) {
          quizCorrect += 1;
        }
      });
    } else if (isLocal) {
      const localQuiz = getQuizResult(lesson.id);
      if (localQuiz) {
        quizCorrect += localQuiz.correct;
        quizTotal += localQuiz.total;
      }
    }
  }

  return {
    student,
    doneSteps,
    totalSteps,
    percent: totalSteps > 0 ? Math.round((doneSteps / totalSteps) * 100) : 0,
    completedLessons,
    quizCorrect,
    quizTotal,
    perLesson
  };
}

export function buildClassRows(
  classroom: ClassroomInfo,
  lessonList: CourseSchema[]
): StudentRow[] {
  const rows = classroom.students.map((student) =>
    buildStudentRow(student, lessonList, false)
  );
  rows.push(
    buildStudentRow(
      { id: LOCAL_STUDENT_ID, name: "", progress: {}, quiz: {} },
      lessonList,
      true
    )
  );
  return rows;
}

export function isLocalRow(row: StudentRow): boolean {
  return row.student.id === LOCAL_STUDENT_ID;
}

export function computeLessonStats(
  rows: StudentRow[],
  lessonList: CourseSchema[]
): LessonStat[] {
  return lessonList.map((lesson) => {
    const index = lessonList.indexOf(lesson);
    let started = 0;
    let completed = 0;
    let percentSum = 0;
    for (const row of rows) {
      const perLesson = row.perLesson[index];
      if (!perLesson) {
        continue;
      }
      if (perLesson.done > 0) {
        started += 1;
      }
      if (perLesson.done >= perLesson.total && perLesson.total > 0) {
        completed += 1;
      }
      percentSum += perLesson.percent;
    }
    return {
      lesson,
      started,
      completed,
      avgPercent: rows.length > 0 ? Math.round(percentSum / rows.length) : 0
    };
  });
}

export function computeQuizStats(
  rows: StudentRow[],
  lesson: CourseSchema
): QuizQuestionStat[] {
  return lesson.quiz.map((_, index) => {
    let answered = 0;
    let correct = 0;
    for (const row of rows) {
      const answers = row.student.quiz[lesson.id];
      if (Array.isArray(answers) && index < answers.length) {
        answered += 1;
        if (answers[index] === 1) {
          correct += 1;
        }
      }
    }
    return {
      index,
      answered,
      correct,
      rate: answered > 0 ? Math.round((correct / answered) * 100) : 0
    };
  });
}

export function computeClassOverview(rows: StudentRow[]): {
  students: number;
  avgPercent: number;
  allCompleted: number;
  quizAvg: number;
} {
  const students = rows.length;
  const avgPercent =
    students > 0
      ? Math.round(rows.reduce((sum, row) => sum + row.percent, 0) / students)
      : 0;
  const allCompleted = rows.filter(
    (row) => row.totalSteps > 0 && row.doneSteps >= row.totalSteps
  ).length;
  const quizRows = rows.filter((row) => row.quizTotal > 0);
  const quizAvg =
    quizRows.length > 0
      ? Math.round(
          (quizRows.reduce((sum, row) => sum + row.quizCorrect, 0) /
            quizRows.reduce((sum, row) => sum + row.quizTotal, 0)) *
            100
        )
      : 0;
  return { students, avgPercent, allCompleted, quizAvg };
}

function hashString(input: string): number {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function syntheticStepMs(studentId: string, lessonId: string, stepIndex: number): number {
  const hash = hashString(`${studentId}:${lessonId}:${stepIndex}`);
  return (40 + (hash % 300)) * 1000;
}

function syntheticErrorCount(studentId: string, lessonId: string, stepIndex: number): number {
  const hash = hashString(`err:${studentId}:${lessonId}:${stepIndex}`);
  return hash % 100 < 24 ? 1 + (hash % 3) : 0;
}

export interface StepStat {
  index: number;
  learners: number;
  avgMs: number;
  errors: number;
}

export function computeStepStats(
  lesson: CourseSchema,
  lessonIndex: number,
  rows: StudentRow[]
): StepStat[] {
  return lesson.steps.map((_, index) => {
    const durations: number[] = [];
    let errors = 0;
    for (const row of rows) {
      const progress = row.perLesson[lessonIndex];
      if (!progress || progress.done <= index) {
        continue;
      }
      if (isLocalRow(row)) {
        const telemetry = getLessonTelemetry(lesson.id);
        const ms = telemetry.steps[String(index)];
        if (typeof ms === "number" && ms > 0) {
          durations.push(ms);
        }
        errors += telemetry.errors.filter((item) => item.step === index).length;
      } else {
        durations.push(syntheticStepMs(row.student.id, lesson.id, index));
        errors += syntheticErrorCount(row.student.id, lesson.id, index);
      }
    }
    const avgMs =
      durations.length > 0
        ? Math.round(durations.reduce((sum, ms) => sum + ms, 0) / durations.length)
        : 0;
    return {
      index,
      learners: durations.length,
      avgMs,
      errors
    };
  });
}
