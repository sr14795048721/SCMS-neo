import boardsRaw from "./data/boards.json";
import coursesRaw from "./data/courses.json";
import { Board, CourseSchema } from "./types";

export const COMPONENT_IDS = [
  "led",
  "button",
  "resistor",
  "potentiometer",
  "buzzer",
  "rgb"
] as const;

export type ComponentId = (typeof COMPONENT_IDS)[number];

export const boards: Board[] = boardsRaw.boards as Board[];
export const courses: CourseSchema[] = coursesRaw.courses as CourseSchema[];

export function getBoard(id: string): Board | undefined {
  return boards.find((board) => board.id === id);
}

export function getCourse(id: string): CourseSchema | undefined {
  return courses.find((course) => course.id === id);
}

export function listCourses(boardId?: string): CourseSchema[] {
  if (!boardId || boardId === "all") {
    return courses;
  }
  return courses.filter((course) => course.board === boardId);
}

export function isCourseUnlocked(course: CourseSchema, owned: readonly string[]): boolean {
  const ownedSet = new Set(owned);
  return course.components.every((component) => ownedSet.has(component));
}

export function getPart(board: Board | undefined, partId: string) {
  return board?.parts.find((part) => part.id === partId);
}

export function getPinLabel(board: Board | undefined, pin: string): string {
  return board?.pins.find((item) => item.id === pin)?.label ?? pin;
}
