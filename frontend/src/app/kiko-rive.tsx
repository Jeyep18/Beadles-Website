import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import type { Rive } from "@rive-app/canvas-lite";
import wasmUrl from "@rive-app/canvas-lite/rive.wasm?url";

/**
 * Kiko peeks around the register, grips its edge and reaches over to press Late.
 *
 * He is a bone-rigged Rive character (public/mascot/kiko.riv) drawn from the mascot
 * art, played by the Rive runtime on a canvas laid over the card's right edge. The
 * file clips him at that edge while he is behind the card. The press is synced to
 * the animation's own clock, so it lands on the frame where his flipper reaches
 * the button even if frames drop.
 *
 * Decorative only (aria-hidden, no pointer events). Runs once per page load on wide
 * screens with room beside the card, never under reduced motion, and never after
 * the visitor has touched the register themselves.
 */

const RIV_SRC = "/mascot/kiko.riv";
/** Layout contract with kiko.riv, in artboard pixels.
 * Full figure height at the scale used to draw the head and flippers. */
const FIGURE_HEIGHT = 286;
const ARTBOARD_W = 220;
const ARTBOARD_H = 270;
/** Artboard x of the card's right edge. */
const EDGE_X = 80;
/** Artboard centre of the button Kiko presses. */
const BUTTON_X = 34;
const BUTTON_Y = 198;
/** Kiko never draws right of this artboard x: the room he needs beside the card. */
const REACH_X = 196;
/** Animation clock, in seconds: the flipper reaches the button; Kiko is hidden again. */
const PRESS_AT = 2.3;
const DONE_AT = 3.94;
/** After the register's entrance (680 ms delay + 600 ms rise in landing-page.tsx). */
const START_DELAY_MS = 1300;
/** Smallest scale Kiko is drawn at when the room beside the card is tight. */
const MIN_SCALE = 0.79;
const WIDE_QUERY = "(min-width: 1200px)";
const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

type Placement = {
  /** Canvas box relative to the container. */
  left: number;
  top: number;
  scale: number;
  /** Visible width, so the canvas never reaches past the window edge. */
  clipWidth: number;
};

type KikoRiveProps = {
  containerRef: RefObject<HTMLElement | null>;
  /** Selector for the button Kiko presses, scoped to the container. */
  targetSelector: string;
  onPress: () => void;
};

function canRun() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(WIDE_QUERY).matches && !window.matchMedia(REDUCED_QUERY).matches;
}

function place(container: HTMLElement, target: HTMLElement): Placement | null {
  const box = container.getBoundingClientRect();
  const button = target.getBoundingClientRect();
  // Space between the card and the window edge (scrollbar excluded).
  const room = document.documentElement.clientWidth - box.right;
  const desiredHeight = (box.height * 2) / 3;
  const scale = Math.min(desiredHeight / FIGURE_HEIGHT, (room - 2) / (REACH_X - EDGE_X));
  if (scale < MIN_SCALE) return null;
  // Keep the fingertip in the middle half of the button even when scaled down.
  const inset = box.right - (button.left + button.width / 2);
  if (Math.abs(inset - (EDGE_X - BUTTON_X) * scale) > button.width / 4) return null;
  return {
    left: box.width - EDGE_X * scale,
    top: button.top + button.height / 2 - box.top - BUTTON_Y * scale,
    scale,
    clipWidth: EDGE_X * scale + room - 1,
  };
}

export function KikoRive({ containerRef, targetSelector, onPress }: KikoRiveProps) {
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [leaving, setLeaving] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const touched = useRef(false);
  const pressTarget = useEffectEvent(onPress);

  // Wait for the landing entrance to settle, then measure and mount the canvas.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !canRun()) return;
    let disposed = false;

    const markTouched = () => {
      touched.current = true;
    };
    container.addEventListener("pointerdown", markTouched);
    container.addEventListener("keydown", markTouched);

    let timer: number | undefined;
    const start = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", start);
      timer = window.setTimeout(() => {
        if (disposed || touched.current || !canRun()) return;
        const target = container.querySelector<HTMLElement>(targetSelector);
        const next = target ? place(container, target) : null;
        if (next) setPlacement(next);
      }, START_DELAY_MS);
    };
    if (document.visibilityState === "visible") start();
    else document.addEventListener("visibilitychange", start);

    return () => {
      disposed = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", start);
      container.removeEventListener("pointerdown", markTouched);
      container.removeEventListener("keydown", markTouched);
    };
  }, [containerRef, targetSelector]);

  // Play the file once; press on the animation clock; unmount when Kiko is hidden again.
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!placement || !canvas || !container) return;
    let disposed = false;
    let rive: Rive | null = null;
    let clock = 0;
    let pressed = false;
    let leaveTimer: number | undefined;
    let finishing = false;
    const target = container.querySelector<HTMLElement>(targetSelector);

    const finish = () => {
      if (finishing) return;
      finishing = true;
      // Leave Rive's frame before tearing it down.
      window.setTimeout(() => {
        if (!disposed) setPlacement(null);
      });
    };

    // The visitor took over before the press: fade Kiko out instead of finishing.
    const onTouch = () => {
      if (pressed || leaveTimer !== undefined) return;
      setLeaving(true);
      leaveTimer = window.setTimeout(finish, 220);
    };
    container.addEventListener("pointerdown", onTouch);
    container.addEventListener("keydown", onTouch);

    import("@rive-app/canvas-lite")
      .then(({ Rive, Layout, Fit, Alignment, RuntimeLoader }) => {
        if (disposed) return;
        RuntimeLoader.setWasmUrl(wasmUrl);
        // Self-hosted only: no CDN fallback.
        RuntimeLoader.setWasmFallbackUrl(null);
        const instance = new Rive({
          src: RIV_SRC,
          canvas,
          stateMachine: "kiko",
          autoplay: true,
          layout: new Layout({ fit: Fit.Contain, alignment: Alignment.Center }),
          enableRiveAssetCDN: false,
          shouldDisableRiveListeners: true,
          shouldDisableGamepad: true,
          onLoad: () => instance.resizeDrawingSurfaceToCanvas(),
          onLoadError: finish,
          onAdvance: (event) => {
            clock += typeof event.data === "number" ? event.data : 0;
            if (!pressed && clock >= PRESS_AT) {
              pressed = true;
              if (!touched.current) {
                pressTarget();
                target?.animate(
                  [{ scale: "1" }, { scale: "0.88", offset: 0.3 }, { scale: "1" }],
                  { duration: 360, easing: "cubic-bezier(0.3, 0.7, 0.4, 1)" },
                );
              }
            }
            if (clock >= DONE_AT) finish();
          },
        });
        rive = instance;
      })
      .catch(finish);

    return () => {
      disposed = true;
      window.clearTimeout(leaveTimer);
      container.removeEventListener("pointerdown", onTouch);
      container.removeEventListener("keydown", onTouch);
      rive?.cleanup();
    };
  }, [placement, containerRef, targetSelector]);

  if (!placement) return null;

  const { left, top, scale, clipWidth } = placement;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-[2] [overflow-x:clip]"
      style={{ left, top, width: clipWidth, height: ARTBOARD_H * scale }}
    >
      <canvas
        ref={canvasRef}
        className={`block max-w-none drop-shadow-[0_6px_10px_rgb(15_23_42/0.18)] transition-opacity duration-200 dark:drop-shadow-[0_0_1px_rgb(255_255_255/0.45)] ${leaving ? "opacity-0" : ""}`}
        style={{ width: ARTBOARD_W * scale, height: ARTBOARD_H * scale }}
      />
    </div>
  );
}
