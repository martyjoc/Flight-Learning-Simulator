import { Navigate, useParams } from "react-router-dom";
import { getLesson } from "@fls/lesson-engine";
import type { ProgressState } from "@fls/progress";
import { FlightLessonPage } from "./FlightLessonPage";
import { GroundLessonPage } from "./GroundLessonPage";

interface Props {
  progress: ProgressState | null;
  onProgressChange: (p: ProgressState) => void;
  disclaimerReady: boolean;
}

export function LessonRouter({ progress, onProgressChange, disclaimerReady }: Props) {
  const { lessonId } = useParams();
  const lesson = lessonId ? getLesson(lessonId) : undefined;

  if (!lessonId || !lesson) {
    return <Navigate to="/" replace />;
  }

  if (lesson.kind === "ground") {
    return <GroundLessonPage progress={progress} onProgressChange={onProgressChange} />;
  }

  return (
    <FlightLessonPage
      progress={progress}
      onProgressChange={onProgressChange}
      disclaimerReady={disclaimerReady}
    />
  );
}
