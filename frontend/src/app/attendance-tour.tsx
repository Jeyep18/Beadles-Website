import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
} from "motion/react";
import { Button } from "@/components/ui/button";
import { TourIllustration } from "./tour-illustrations";
import { tourScenes } from "./tour-scenes";
import "./attendance-tour.css";

interface TourState {
  scene: number;
  direction: 1 | -1;
  replayCount: number;
}

const SCENE_COUNT = tourScenes.length;

function clampScene(value: number): number {
  return Math.min(SCENE_COUNT - 1, Math.max(0, value));
}

const slideVariants = {
  initial: (direction: number) => ({
    opacity: 0,
    x: direction * 22,
    filter: "blur(3px)",
  }),
  active: {
    opacity: 1,
    x: 0,
    filter: "blur(0px)",
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction * -22,
    filter: "blur(3px)",
  }),
};

const fadeVariants = {
  initial: { opacity: 0 },
  active: { opacity: 1 },
  exit: { opacity: 0 },
};

/** React Bits-inspired BlurText staggered word reveal */
function BlurHeadline({
  text,
  sceneKey,
  reduced,
}: {
  text: string;
  sceneKey: string;
  reduced: boolean | null;
}) {
  const words = text.split(" ");
  if (reduced) {
    return <span>{text}</span>;
  }
  return (
    <span className="mg-blur-words">
      {words.map((word, index) => (
        <motion.span
          key={`${sceneKey}-${index}`}
          className="mg-blur-word"
          initial={{ opacity: 0, y: 8, filter: "blur(5px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{
            duration: 0.34,
            delay: index * 0.04,
            ease: [0.23, 1, 0.32, 1],
          }}
        >
          {word}
          {index < words.length - 1 ? "\u00A0" : ""}
        </motion.span>
      ))}
    </span>
  );
}

export function AttendanceTour({
  initialScene = 0,
  onFinish,
}: {
  initialScene?: number;
  onFinish: () => void;
}) {
  const [state, setState] = useState<TourState>(() => ({
    scene: clampScene(initialScene),
    direction: 1,
    replayCount: 0,
  }));
  const shouldReduceMotion = useReducedMotion();
  const heading = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(false);
  const touch = useRef<{ x: number; y: number; time: number } | null>(null);
  const { scene, direction, replayCount } = state;
  const current = tourScenes[scene] ?? tourScenes[0]!;
  const isLast = scene === SCENE_COUNT - 1;

  function move(delta: -1 | 1) {
    setState((prev) => {
      const next = clampScene(prev.scene + delta);
      if (next === prev.scene) return prev;
      return {
        scene: next,
        direction: delta,
        replayCount: 0,
      };
    });
  }

  function replay() {
    setState((prev) => ({
      ...prev,
      replayCount: prev.replayCount + 1,
    }));
  }

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    heading.current?.focus({ preventScroll: true });
  }, [scene]);

  const variants = shouldReduceMotion ? fadeVariants : slideVariants;
  const stageTransition = shouldReduceMotion
    ? { duration: 0.16, ease: "easeOut" as const }
    : { type: "spring" as const, duration: 0.36, bounce: 0 };

  return (
    <MotionConfig reducedMotion="user">
      <section
        className="roll-tour"
        aria-label="Beadles++ tour"
        onKeyDown={(e) => {
          if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            move(e.key === "ArrowRight" ? 1 : -1);
          }
        }}
      >
        {/* Minimalist open-canvas top bar with centered progress meter */}
        <header className="tour-header">
          <div className="tour-header-left">
            <button
              type="button"
              onClick={replay}
              aria-label="Replay scene animation"
              title="Replay animation"
              className="tour-replay-btn"
            >
              <RotateCcw aria-hidden="true" className="size-3.5" />
            </button>
          </div>

          <div
            className="tour-progress"
            role="progressbar"
            aria-label="Tour progress"
            aria-valuemin={1}
            aria-valuemax={SCENE_COUNT}
            aria-valuenow={scene + 1}
          >
            {tourScenes.map((item, index) => (
              <span key={item.id} className="tour-progress-track">
                <span
                  className="tour-progress-fill"
                  data-state={
                    index < scene
                      ? "complete"
                      : index === scene
                        ? "current"
                        : "upcoming"
                  }
                />
              </span>
            ))}
          </div>

          <div className="tour-header-actions">
            <Button
              variant="ghost"
              size="sm"
              onClick={onFinish}
              className="tour-skip-btn"
            >
              Skip
            </Button>
          </div>
        </header>

        {/* Clean centered editorial copy above the animation */}
        <div className="tour-caption-wrap">
          <span className="tour-eyebrow">{current.eyebrow}</span>
          <h1
            ref={heading}
            tabIndex={-1}
            aria-label={`Scene ${scene + 1} of ${SCENE_COUNT}. ${current.title}`}
            className="tour-headline"
          >
            <BlurHeadline
              text={current.title}
              sceneKey={`${current.id}-${replayCount}`}
              reduced={shouldReduceMotion}
            />
          </h1>
          <p className="tour-copy">{current.caption}</p>
        </div>

        {/* Frameless focal motion-graphics stage */}
        <div
          className="tour-stage-open"
          onTouchStart={(e) => {
            const p = e.touches[0];
            if (e.touches.length !== 1 || !p) {
              touch.current = null;
              return;
            }
            const vw =
              typeof window !== "undefined" ? window.innerWidth : 1024;
            if (p.clientX < 20 || p.clientX > vw - 20) {
              touch.current = null;
              return;
            }
            touch.current = { x: p.clientX, y: p.clientY, time: Date.now() };
          }}
          onTouchCancel={() => {
            touch.current = null;
          }}
          onTouchEnd={(e) => {
            const start = touch.current;
            touch.current = null;
            if (!start) return;
            const p = e.changedTouches[0];
            if (!p) return;
            const dx = p.clientX - start.x;
            const dy = p.clientY - start.y;
            const elapsed = Math.max(Date.now() - start.time, 1);
            const velocity = Math.abs(dx) / elapsed;
            const horizontalDominant = Math.abs(dx) > 1.5 * Math.abs(dy);
            const passedThreshold =
              Math.abs(dx) > 48 || (Math.abs(dx) > 24 && velocity > 0.11);
            if (horizontalDominant && passedThreshold) {
              move(dx < 0 ? 1 : -1);
            }
          }}
        >
          <div
            className="tour-stage-viewport"
            role="img"
            aria-label={`${current.caption} ${current.ariaDescription}`}
          >
            <AnimatePresence
              mode="popLayout"
              initial={false}
              custom={direction}
            >
              <motion.div
                key={`${current.id}-${replayCount}`}
                custom={direction}
                variants={variants}
                initial="initial"
                animate="active"
                exit="exit"
                transition={stageTransition}
                className="tour-stage-slide"
                aria-hidden="true"
              >
                <TourIllustration scene={scene} />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        <p className="sr-only" role="status" aria-live="polite">
          Scene {scene + 1} of {SCENE_COUNT}: {current.title}
        </p>

        {/* Stable zero-scroll bottom navigation */}
        <footer className="tour-footer">
          <Button
            variant="outline"
            disabled={scene === 0}
            onClick={() => move(-1)}
            className="tour-nav-back"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            <span>Back</span>
          </Button>

          <Button
            onClick={() => (isLast ? onFinish() : move(1))}
            className="tour-nav-next"
          >
            <span>{isLast ? "Open my classes" : "Next"}</span>
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </footer>
      </section>
    </MotionConfig>
  );
}
