"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useT } from "../../lib/i18n/useT";
import {
  boards,
  courses,
  COMPONENT_IDS,
  isCourseUnlocked
} from "../../lib/lab/catalog";
import {
  getLessonProgress,
  getOverallProgress
} from "../../lib/lab/progress";
import { ProgressRing } from "./ProgressRing";
import styles from "../../styles/lab.module.css";

export function CourseHome() {
  const t = useT("lab");
  const [boardId, setBoardId] = useState("all");
  const [owned, setOwned] = useState<string[]>([...COMPONENT_IDS]);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    setRefreshKey((previous) => previous + 1);
  }, []);

  const visibleCourses = useMemo(
    () => courses.filter((course) => boardId === "all" || course.board === boardId),
    [boardId]
  );

  const overall = useMemo(() => {
    void refreshKey;
    return getOverallProgress(visibleCourses);
  }, [visibleCourses, refreshKey]);

  const learningPath = useMemo(() => {
    void refreshKey;
    const items = courses.map((course) => ({
      course,
      percent: getLessonProgress(course.id, course.steps.length).percent,
      unlocked: isCourseUnlocked(course, owned)
    }));
    // Only an unlocked course can be "next": a lesson whose parts the learner
    // does not own must never be handed out as the thing to continue with.
    const next = items.find((item) => item.percent < 100 && item.unlocked) ?? null;
    const lockedCount = items.filter((item) => !item.unlocked).length;
    return { items, next, lockedCount };
  }, [refreshKey, owned]);

  const toggleComponent = (component: string) => {
    setOwned((previous) =>
      previous.includes(component)
        ? previous.filter((item) => item !== component)
        : [...previous, component]
    );
  };

  return (
    <div className={styles.home}>
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <span className={styles.eyebrow}>{t("home.eyebrow")}</span>
          <h1>{t("home.title")}</h1>
          <p>{t("home.subtitle")}</p>
        </div>
        <div className={styles.heroProgress}>
          <ProgressRing percent={overall.percent} size={92} />
          <div>
            <strong>{t("home.progressTitle")}</strong>
            <span>{t("home.progressHint", { done: overall.done, total: overall.total })}</span>
          </div>
        </div>
      </section>

      <section className={styles.homePath}>
        <div className={styles.homePathHead}>
          <div>
            <strong>{t("home.pathTitle")}</strong>
            <span>{t("home.pathHint")}</span>
          </div>
          {learningPath.next ? (
            <Link
              href={`/lab/lesson/${learningPath.next.course.id}`}
              className={styles.pathCta}
            >
              <span>
                {learningPath.next.percent > 0
                  ? t("home.pathResume", { title: learningPath.next.course.title })
                  : t("home.pathStart", { title: learningPath.next.course.title })}
              </span>
              <i className="fas fa-arrow-right" />
            </Link>
          ) : learningPath.lockedCount > 0 ? (
            <span className={styles.pathAllDone}>
              <i className="fas fa-lock" /> {t("home.pathLocked", { count: learningPath.lockedCount })}
            </span>
          ) : (
            <span className={styles.pathAllDone}>
              <i className="fas fa-circle-check" /> {t("home.pathDone")}
            </span>
          )}
        </div>
        <div className={styles.pathSteps}>
          {learningPath.items.map((item, index) => {
            const state =
              item.percent >= 100
                ? styles.pathStepDone
                : learningPath.next && item.course.id === learningPath.next.course.id
                  ? styles.pathStepNow
                  : styles.pathStep;
            return (
              <span key={item.course.id} className={state}>
                <small>
                  {item.percent >= 100 ? (
                    <i className="fas fa-check" />
                  ) : item.unlocked ? (
                    index + 1
                  ) : (
                    <i className="fas fa-lock" />
                  )}
                </small>
                {item.course.title}
              </span>
            );
          })}
        </div>
      </section>

      <section className={styles.filterBar}>
        <div className={styles.filterRow}>
          <span className={styles.filterLabel}>{t("home.boardLabel")}</span>
          <div className={styles.chipGroup}>
            <button
              type="button"
              className={boardId === "all" ? styles.chipActive : styles.chip}
              onClick={() => setBoardId("all")}
            >
              {t("home.boardAll")}
            </button>
            {boards.map((board) => (
              <button
                key={board.id}
                type="button"
                className={boardId === board.id ? styles.chipActive : styles.chip}
                onClick={() => setBoardId(board.id)}
              >
                {board.name}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.filterRow}>
          <span className={styles.filterLabel}>{t("home.componentLabel")}</span>
          <div className={styles.chipGroup}>
            {COMPONENT_IDS.map((component) => (
              <button
                key={component}
                type="button"
                aria-pressed={owned.includes(component)}
                className={owned.includes(component) ? styles.chipOwned : styles.chip}
                onClick={() => toggleComponent(component)}
              >
                <i className="fas fa-check" /> {t(`component.${component}`)}
              </button>
            ))}
          </div>
        </div>
        <p className={styles.filterHint}>{t("home.componentHint")}</p>
      </section>

      <div className={styles.courseMeta}>{t("home.courseCount", { count: visibleCourses.length })}</div>

      {visibleCourses.length === 0 ? (
        <div className={styles.emptyState}>
          <i className="fas fa-microchip" />
          <strong>{t("home.emptyTitle")}</strong>
          <span>{t("home.emptyDesc")}</span>
        </div>
      ) : (
        <div className={styles.courseGrid}>
          {visibleCourses.map((course) => {
            const board = boards.find((item) => item.id === course.board);
            const unlocked = isCourseUnlocked(course, owned);
            const progress = getLessonProgress(course.id, course.steps.length);
            const body = (
              <>
                <div className={styles.courseTop}>
                  <span className={styles.courseBoard}>
                    <i className="fas fa-microchip" /> {board?.name ?? course.board}
                  </span>
                  <span className={styles.courseLevel}>{t(`level.${course.level}`)}</span>
                </div>
                <h3>{course.title}</h3>
                <p>{course.summary}</p>
                <div className={styles.courseTags}>
                  <span>
                    <i className="fas fa-clock" /> {t("home.minutes", { count: course.minutes })}
                  </span>
                  <span>
                    <i className="fas fa-list-ol" /> {t("home.steps", { count: course.steps.length })}
                  </span>
                </div>
                <div className={styles.courseFooter}>
                  <div className={styles.courseProgress}>
                    <span className={styles.courseProgressBar}>
                      <span style={{ width: `${progress.percent}%` }} />
                    </span>
                    <small>{progress.percent}%</small>
                  </div>
                  <span className={unlocked ? styles.courseAction : styles.courseActionLocked}>
                    {unlocked ? (
                      <>
                        {progress.done > 0 ? t("home.continue") : t("home.start")}
                        <i className="fas fa-arrow-right" />
                      </>
                    ) : (
                      <>
                        <i className="fas fa-lock" /> {t("home.locked")}
                      </>
                    )}
                  </span>
                </div>
              </>
            );

            return unlocked ? (
              <Link key={course.id} href={`/lab/lesson/${course.id}`} className={styles.courseCard}>
                {body}
              </Link>
            ) : (
              <div key={course.id} className={`${styles.courseCard} ${styles.courseCardLocked}`}>
                {body}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
