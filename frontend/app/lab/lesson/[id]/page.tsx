import { notFound } from "next/navigation";
import { Workbench } from "../../../../components/lab/Workbench";
import { courses, getBoard, getCourse } from "../../../../lib/lab/catalog";

interface LessonPageProps {
  params: { id: string };
}

export function generateStaticParams() {
  return courses.map((course) => ({ id: course.id }));
}

export default function LessonPage({ params }: LessonPageProps) {
  const course = getCourse(params.id);
  if (!course) {
    notFound();
  }
  const board = getBoard(course.board);
  if (!board) {
    notFound();
  }
  return <Workbench course={course} board={board} />;
}
