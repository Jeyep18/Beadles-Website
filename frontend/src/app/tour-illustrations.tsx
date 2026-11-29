import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type RefObject,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

/**
 * Deterministic Remotion-inspired beat timeline hook.
 * Steps `phase` across explicit millisecond beats; jumps immediately
 * to the final settled beat when `prefers-reduced-motion` is enabled.
 */
function useScenePhase(beats: readonly number[]): number {
  const reduced = useReducedMotion();
  const finalPhase = beats.length;
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const timers = beats.map((ms, idx) =>
      window.setTimeout(() => setPhase(idx + 1), ms),
    );
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, [beats, reduced]);

  return reduced ? finalPhase : phase;
}

/**
 * Radial Remotion-style spark burst rendered on key feedback confirmations.
 */
function SparkBurst({
  active,
  color = "var(--present)",
  size = 44,
}: {
  active: boolean;
  color?: string;
  size?: number;
}) {
  const reduced = useReducedMotion();
  if (reduced || !active) return null;

  const angles = [0, 60, 120, 180, 240, 300];
  return (
    <svg
      aria-hidden="true"
      viewBox="-24 -24 48 48"
      width={size}
      height={size}
      className="mg-spark-burst"
    >
      {angles.map((deg) => (
        <motion.line
          key={deg}
          x1="0"
          y1="-10"
          x2="0"
          y2="-18"
          stroke={color}
          strokeWidth="2.4"
          strokeLinecap="round"
          transform={`rotate(${deg})`}
          initial={{ pathLength: 0, opacity: 1, y: 0 }}
          animate={{ pathLength: [0, 1, 0], opacity: [1, 1, 0], y: -5 }}
          transition={{ duration: 0.52, ease: [0.19, 1, 0.22, 1] }}
        />
      ))}
    </svg>
  );
}

/**
 * Pixel-exact pointer cursor measured directly against the target DOM element
 * inside `containerRef` so clicks ALWAYS hit dead-center at any viewport width.
 */
function MeasuredCursor({
  containerRef,
  targetRef,
  clicking,
  visible,
  idleOffset = { dx: 26, dy: 42 },
  accentColor = "var(--primary)",
}: {
  containerRef: RefObject<HTMLElement | null>;
  targetRef: RefObject<HTMLElement | null>;
  clicking: boolean;
  visible: boolean;
  idleOffset?: { dx: number; dy: number };
  accentColor?: string;
}) {
  const reduced = useReducedMotion();
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    if (reduced) return;
    function measure() {
      const container = containerRef.current;
      const target = targetRef.current;
      if (!container || !target) return;
      const cRect = container.getBoundingClientRect();
      const tRect = target.getBoundingClientRect();
      if (tRect.width === 0 || tRect.height === 0) return;
      setPos({
        x: tRect.left - cRect.left + tRect.width / 2,
        y: tRect.top - cRect.top + tRect.height / 2,
      });
    }
    measure();
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(measure)
        : null;
    if (ro && containerRef.current) ro.observe(containerRef.current);
    if (ro && targetRef.current) ro.observe(targetRef.current);
    window.addEventListener("resize", measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [containerRef, targetRef, reduced, visible]);

  if (reduced || !pos) return null;

  return (
    <motion.div
      aria-hidden="true"
      className="mg-cursor"
      initial={{
        opacity: 0,
        x: pos.x + idleOffset.dx,
        y: pos.y + idleOffset.dy,
        scale: 0.92,
      }}
      animate={{
        opacity: visible ? 1 : 0,
        x: pos.x,
        y: pos.y,
        scale: clicking ? 0.78 : 1,
      }}
      transition={{
        x: { type: "spring", duration: 0.48, bounce: 0.08 },
        y: { type: "spring", duration: 0.48, bounce: 0.08 },
        scale: { duration: 0.12, ease: "easeOut" },
        opacity: { duration: 0.16 },
      }}
    >
      {/* Exaggerated dual-ring click burst + radial ticks */}
      <AnimatePresence>
        {clicking && (
          <>
            <motion.span
              key="ring-outer"
              className="mg-click-ripple"
              style={{ borderColor: accentColor }}
              initial={{ scale: 0.35, opacity: 0.95 }}
              animate={{ scale: 2.8, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.52, ease: [0.19, 1, 0.22, 1] }}
            />
            <motion.span
              key="ring-inner"
              className="mg-click-ripple-fill"
              style={{ backgroundColor: accentColor }}
              initial={{ scale: 0.2, opacity: 0.55 }}
              animate={{ scale: 1.9, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.38, ease: [0.19, 1, 0.22, 1] }}
            />
          </>
        )}
      </AnimatePresence>

      {/* Tip of pointer arrow sits exactly at (0, 0) */}
      <svg viewBox="0 0 24 24" fill="none" className="mg-cursor-svg">
        <path
          d="M2.5 2.5 L 17.5 11.8 L 10.9 13.1 L 7.8 19.4 Z"
          fill="#ffffff"
          stroke="#0f172a"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
      </svg>
    </motion.div>
  );
}

/* ==========================================================================
   SCENE 1 — Real Physical Ruled Paper Roster → Clean Beadles++ Slip + Kiko
   ========================================================================== */

const S1_BEATS = [280, 780, 1420] as const;

function ScenePaperToSlip() {
  const phase = useScenePhase(S1_BEATS);
  const reduced = useReducedMotion();
  const highlighted = phase >= 1;
  const lifted = phase >= 2;
  const kikoReady = phase >= 3;

  return (
    <div className="mg-scene mg-scene-paper">
      <div className="mg-paper-canvas">
        <svg
          aria-hidden="true"
          viewBox="0 0 380 228"
          fill="none"
          className="mg-paper-svg"
        >
          <defs>
            <filter
              id="paperShadow"
              x="-12%"
              y="-12%"
              width="126%"
              height="130%"
            >
              <feDropShadow
                dx="0"
                dy="6"
                stdDeviation="7"
                floodColor="#0f172a"
                floodOpacity="0.18"
              />
            </filter>
          </defs>

          {/* Back tilted attendance sheet (v1) */}
          <motion.g
            initial={
              reduced
                ? { opacity: 0.92, rotate: -6, x: -6, y: 2 }
                : { opacity: 0, rotate: 0, x: 10, y: 8 }
            }
            animate={{ opacity: 0.92, rotate: -6, x: -6, y: 2 }}
            transition={{ duration: 0.55, ease: [0.23, 1, 0.32, 1] }}
            style={{ transformOrigin: "110px 115px" }}
            filter="url(#paperShadow)"
          >
            <path
              d="M22 28 H172 L192 48 V182 H22 Z"
              fill="#f1ece0"
              stroke="#d6cebc"
              strokeWidth="1.2"
            />
            <path d="M172 28 V48 H192 Z" fill="#e2dac8" />
            <line x1="46" y1="28" x2="46" y2="182" stroke="#e4a3a3" strokeWidth="1" />
            <line x1="22" y1="68" x2="192" y2="68" stroke="#c9d7e6" strokeWidth="0.9" />
            <line x1="22" y1="94" x2="192" y2="94" stroke="#c9d7e6" strokeWidth="0.9" />
            <line x1="22" y1="120" x2="192" y2="120" stroke="#c9d7e6" strokeWidth="0.9" />
            <line x1="22" y1="146" x2="192" y2="146" stroke="#c9d7e6" strokeWidth="0.9" />
            <path
              d="M56 108 c 12 -4, 24 4, 36 -1 s 18 3, 28 -2"
              stroke="#78716c"
              strokeWidth="1.5"
              strokeLinecap="round"
              opacity="0.65"
            />
            <text
              x="54"
              y="52"
              fill="#78716c"
              fontSize="9"
              fontWeight="700"
              letterSpacing="0.06em"
            >
              SHEET V1
            </text>
          </motion.g>

          {/* Front physical ruled notebook paper (v2) */}
          <motion.g
            initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
            filter="url(#paperShadow)"
          >
            <path
              d="M52 38 H210 L232 60 V200 H52 Z"
              fill="#fcfaf3"
              stroke="#dcd5c5"
              strokeWidth="1.2"
            />
            <path
              d="M210 38 V60 H232 Z"
              fill="#ebe4d4"
              stroke="#d4ccb8"
              strokeWidth="1"
              strokeLinejoin="round"
            />
            <circle cx="64" cy="76" r="4" fill="#cbd5e1" opacity="0.55" />
            <circle cx="64" cy="119" r="4" fill="#cbd5e1" opacity="0.55" />
            <circle cx="64" cy="162" r="4" fill="#cbd5e1" opacity="0.55" />
            <line x1="78" y1="38" x2="78" y2="200" stroke="#e5989b" strokeWidth="1.2" />
            <line x1="52" y1="74" x2="232" y2="74" stroke="#c8d8ea" strokeWidth="1" />
            <line x1="52" y1="103" x2="232" y2="103" stroke="#c8d8ea" strokeWidth="1" />
            <line x1="52" y1="134" x2="232" y2="134" stroke="#c8d8ea" strokeWidth="1" />
            <line x1="52" y1="165" x2="232" y2="165" stroke="#c8d8ea" strokeWidth="1" />

            <text
              x="86"
              y="62"
              fill="#57534e"
              fontSize="9.5"
              fontWeight="700"
              letterSpacing="0.06em"
            >
              ATTENDANCE · OCT 08
            </text>

            <text x="86" y="94" fill="#44403c" fontSize="11.5" fontWeight="500">
              06  Cruz, Ari
            </text>
            <path
              d="M204 89 l 3 3.2 l 6 -6.2"
              stroke="#15803d"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Exaggerated warm highlighter swipe on Row 07 (Kiko) */}
            <motion.rect
              x="82"
              y="108"
              width="142"
              height="22"
              rx="4"
              fill="#fde047"
              initial={reduced ? { scaleX: 1, opacity: 0.78 } : { scaleX: 0, opacity: 0 }}
              animate={{
                scaleX: highlighted ? 1 : 0,
                opacity: highlighted ? 0.8 : 0,
              }}
              transition={{ duration: 0.42, ease: [0.23, 1, 0.32, 1] }}
              style={{ transformOrigin: "82px 119px" }}
            />
            <text x="86" y="123" fill="#1c1917" fontSize="12" fontWeight="700">
              07  Kiko
            </text>

            {/* Handwritten '?' ink mark with pulse ring */}
            {!reduced && highlighted && (
              <motion.circle
                cx="209"
                cy="119"
                r="10"
                stroke="#d97706"
                strokeWidth="1.5"
                initial={{ scale: 0.5, opacity: 0.85 }}
                animate={{ scale: 1.7, opacity: 0 }}
                transition={{ duration: 0.55, delay: 0.35, ease: "easeOut" }}
                style={{ transformOrigin: "209px 119px" }}
              />
            )}
            <motion.path
              d="M205 114.5 a 4.2 4.2 0 1 1 5.6 3.9 c -1 .4 -1.5 1.1 -1.5 2.2"
              stroke="#b45309"
              strokeWidth="2"
              strokeLinecap="round"
              initial={{ pathLength: reduced ? 1 : 0 }}
              animate={{ pathLength: highlighted ? 1 : 0 }}
              transition={{ duration: 0.38, delay: 0.16, ease: [0.23, 1, 0.32, 1] }}
            />
            <motion.circle
              cx="209.2"
              cy="124.2"
              r="1.25"
              fill="#b45309"
              initial={{ opacity: reduced ? 1 : 0 }}
              animate={{ opacity: highlighted ? 1 : 0 }}
              transition={{ duration: 0.15, delay: 0.44 }}
            />

            <text x="86" y="155" fill="#44403c" fontSize="11.5" fontWeight="500">
              08  Reyes, Sol
            </text>
            <path
              d="M205 148 l 6 6 M211 148 l -6 6"
              stroke="#b91c1c"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </motion.g>

          {/* Animated arrow lifting Row 07 off paper into digital Beadles++ slip */}
          <motion.path
            d="M226 119 C 254 119, 266 105, 278 84"
            stroke="var(--primary)"
            strokeWidth="2.4"
            strokeLinecap="round"
            initial={{ pathLength: reduced ? 1 : 0, opacity: reduced ? 1 : 0 }}
            animate={{ pathLength: lifted ? 1 : 0, opacity: lifted ? 1 : 0 }}
            transition={{ duration: 0.42, ease: [0.23, 1, 0.32, 1] }}
          />
          <motion.path
            d="M272 89 L 278.5 82.5 L 283.5 89.5"
            stroke="var(--primary)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: reduced ? 1 : 0, opacity: reduced ? 1 : 0 }}
            animate={{ pathLength: lifted ? 1 : 0, opacity: lifted ? 1 : 0 }}
            transition={{ duration: 0.2, delay: 0.32, ease: [0.23, 1, 0.32, 1] }}
          />

          {/* Floating digital Beadles++ slip with lively pop */}
          <motion.g
            initial={
              reduced
                ? { opacity: 1, x: 0, y: 0, scale: 1 }
                : { opacity: 0, x: -18, y: 18, scale: 0.88 }
            }
            animate={
              lifted
                ? { opacity: 1, x: 0, y: 0, scale: 1 }
                : { opacity: 0, x: -18, y: 18, scale: 0.88 }
            }
            transition={{ type: "spring", duration: 0.52, bounce: 0.24 }}
            style={{ transformOrigin: "294px 48px" }}
          >
            <rect
              x="218"
              y="12"
              width="150"
              height="68"
              rx="15"
              fill="var(--surface-raised)"
              stroke="var(--primary)"
              strokeWidth="1.8"
            />
            <rect
              x="230"
              y="23"
              width="78"
              height="17"
              rx="8.5"
              fill="var(--brand-tint)"
            />
            <text
              x="269"
              y="34.8"
              textAnchor="middle"
              fill="var(--brand-text)"
              fontSize="9.5"
              fontWeight="600"
            >
              08 OCT · ROW 07
            </text>
            <text
              x="230"
              y="60"
              fill="var(--foreground)"
              fontSize="13.5"
              fontWeight="700"
            >
              Kiko
            </text>
            <rect
              x="324"
              y="44"
              width="32"
              height="24"
              rx="12"
              fill="var(--secondary)"
            />
            <text
              x="340"
              y="60"
              textAnchor="middle"
              fill="var(--foreground)"
              fontSize="12.5"
              fontWeight="700"
            >
              ?
            </text>
          </motion.g>
        </svg>
      </div>

      {/* Curious Kiko mascot beside the paper */}
      <motion.div
        className="mg-kiko-col"
        initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.15, ease: [0.23, 1, 0.32, 1] }}
      >
        <motion.div
          className="mg-speech-pill"
          initial={reduced ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.88 }}
          animate={{
            opacity: kikoReady || highlighted ? 1 : 0,
            scale: kikoReady || highlighted ? 1 : 0.88,
          }}
          transition={{ type: "spring", duration: 0.42, bounce: 0.22 }}
        >
          Was I marked present?
        </motion.div>
        <div className="mg-kiko-figure">
          <img
            src="/mascot/kiko-empty.png"
            alt=""
            width={136}
            height={136}
            className="mg-kiko-img"
          />
          <span className="mg-ground-shadow" aria-hidden="true" />
        </div>
      </motion.div>
    </div>
  );
}

/* ==========================================================================
   SCENE 2 — Pixel-Exact Button Click: Unlinked → ✓ Linked + Spark Burst
   ========================================================================== */

const S2_BEATS = [320, 880, 1200, 1750] as const;

function SceneRosterLink() {
  const phase = useScenePhase(S2_BEATS);
  const reduced = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const linkBtnRef = useRef<HTMLSpanElement>(null);

  const cursorArrived = phase >= 1;
  const clicking = phase === 2;
  const linked = phase >= 3;
  const cursorDone = phase >= 4;

  return (
    <div className="mg-scene mg-scene-stack">
      <div ref={containerRef} className="mg-flow-canvas">
        <div className="mg-inline-meta">
          <span className="mg-brand-pill">CSMC 101 · Thu 9 AM</span>
          <span className="mg-code-chip">Code · K7P-3QX</span>
        </div>

        {/* Incoming student join request */}
        <motion.div
          className="mg-float-row mg-request-banner"
          animate={{
            borderColor: linked
              ? "color-mix(in oklch, var(--present) 45%, var(--border-subtle))"
              : "var(--border-subtle)",
          }}
          transition={{ duration: 0.25 }}
        >
          <img
            src="/mascot/kiko-mark.png"
            alt=""
            width={28}
            height={28}
            className="mg-avatar-img"
          />
          <div className="mg-row-text">
            <span className="mg-row-title">Kiko</span>
            <span className="mg-row-sub">
              {linked ? "Matched to row 07" : "Requested to join via code"}
            </span>
          </div>

          <motion.span
            ref={linkBtnRef}
            className={linked ? "mg-action-btn mg-action-done" : "mg-action-btn"}
            animate={{
              scale: clicking ? 0.86 : linked ? [1.08, 1] : 1,
            }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={linked ? "done" : "link"}
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                className="mg-btn-label"
              >
                {linked ? "✓ Matched" : "Link row 07"}
              </motion.span>
            </AnimatePresence>
          </motion.span>
        </motion.div>

        {/* Clean open roster rows */}
        <div className="mg-clean-list">
          <div className="mg-list-item">
            <span className="mg-idx">06</span>
            <span className="mg-row-title">Cruz, Ari</span>
            <span className="mg-status-quiet">Linked</span>
          </div>

          <motion.div
            className="mg-list-item mg-list-item-focus"
            animate={{
              backgroundColor: linked
                ? "color-mix(in oklch, var(--present-surface) 75%, var(--surface-raised))"
                : "var(--surface-raised)",
              borderColor: linked
                ? "color-mix(in oklch, var(--present) 60%, var(--border-subtle))"
                : "var(--border-subtle)",
              scale: linked && !reduced ? [1, 1.025, 1] : 1,
            }}
            transition={{ duration: 0.36, ease: [0.23, 1, 0.32, 1] }}
          >
            <span className="mg-idx">07</span>
            <span className="mg-row-title">Kiko</span>
            <span className="mg-spark-anchor">
              <SparkBurst active={linked} color="var(--present)" size={50} />
              <AnimatePresence mode="popLayout" initial={false}>
                {linked ? (
                  <motion.span
                    key="linked"
                    initial={
                      reduced
                        ? { opacity: 1 }
                        : { opacity: 0, scale: 0.75, y: -8 }
                    }
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    transition={{ type: "spring", duration: 0.42, bounce: 0.3 }}
                    className="mg-pill-linked"
                  >
                    <svg viewBox="0 0 16 16" fill="none" className="mg-svg-xs">
                      <motion.path
                        d="M3.5 8.3 L 6.7 11.4 L 12.6 4.8"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        initial={{ pathLength: reduced ? 1 : 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.3, delay: 0.06 }}
                      />
                    </svg>
                    Linked
                  </motion.span>
                ) : (
                  <motion.span
                    key="unlinked"
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.85, y: 8 }}
                    transition={{ duration: 0.16 }}
                    className="mg-pill-unlinked"
                  >
                    Unlinked
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
          </motion.div>

          <div className="mg-list-item">
            <span className="mg-idx">08</span>
            <span className="mg-row-title">Reyes, Sol</span>
            <span className="mg-status-quiet">Unlinked</span>
          </div>
        </div>

        <MeasuredCursor
          containerRef={containerRef}
          targetRef={linkBtnRef}
          clicking={clicking}
          visible={cursorArrived && !cursorDone}
          accentColor={linked ? "var(--present)" : "var(--primary)"}
        />
      </div>
    </div>
  );
}

/* ==========================================================================
   SCENE 3 — Pixel-Exact Roll Call Taps (Kiko → L, Sol → A + Excused)
   ========================================================================== */

const S3_BEATS = [320, 840, 1140, 1680, 1980, 2520] as const;

function SceneTakeRoll() {
  const phase = useScenePhase(S3_BEATS);
  const reduced = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const kikoLateBtnRef = useRef<HTMLSpanElement>(null);
  const solAbsentBtnRef = useRef<HTMLSpanElement>(null);

  const kikoLate = phase >= 3;
  const solAbsent = phase >= 5;
  const clickKiko = phase === 2;
  const clickSol = phase === 4;
  const cursorVisible = phase >= 1 && phase < 6;
  const activeTargetRef = phase >= 4 ? solAbsentBtnRef : kikoLateBtnRef;

  return (
    <div className="mg-scene mg-scene-stack">
      <div ref={containerRef} className="mg-flow-canvas">
        <div className="mg-inline-meta">
          <span className="mg-meta-strong">Thu 08 Oct · 9–10 AM</span>
          <span className="mg-lock-pill">
            <svg viewBox="0 0 16 16" fill="none" className="mg-svg-xs">
              <rect
                x="3.5"
                y="7.2"
                width="9"
                height="6.8"
                rx="2"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <motion.path
                d="M5.5 7.2 V 5.2 a 2.5 2.5 0 0 1 5 0 v 2"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                initial={{ pathLength: reduced ? 1 : 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
              />
            </svg>
            Private draft
          </span>
        </div>

        <div className="mg-clean-list">
          <div className="mg-list-item">
            <span className="mg-idx">06</span>
            <span className="mg-row-title">Cruz, Ari</span>
            <div className="mg-mark-pills">
              <span className="mg-mark-btn mg-mark-active" data-mark="P">
                P
              </span>
              <span className="mg-mark-btn">L</span>
              <span className="mg-mark-btn">A</span>
            </div>
          </div>

          <motion.div
            className="mg-list-item"
            animate={{
              borderColor: kikoLate
                ? "color-mix(in oklch, var(--late) 58%, var(--border-subtle))"
                : "var(--border-subtle)",
              backgroundColor: kikoLate
                ? "color-mix(in oklch, var(--late-surface) 58%, var(--surface-raised))"
                : "var(--surface-raised)",
              scale: kikoLate && !reduced && phase === 3 ? [1, 1.02, 1] : 1,
            }}
            transition={{ duration: 0.28 }}
          >
            <span className="mg-idx">07</span>
            <span className="mg-row-title">Kiko</span>
            <div className="mg-mark-pills">
              <span
                className={
                  kikoLate ? "mg-mark-btn" : "mg-mark-btn mg-mark-active"
                }
                data-mark={kikoLate ? undefined : "P"}
              >
                P
              </span>
              <span className="mg-spark-anchor">
                <SparkBurst active={kikoLate} color="var(--late)" size={42} />
                <motion.span
                  ref={kikoLateBtnRef}
                  className={
                    kikoLate ? "mg-mark-btn mg-mark-active" : "mg-mark-btn"
                  }
                  data-mark={kikoLate ? "L" : undefined}
                  animate={{
                    scale: clickKiko ? 0.8 : kikoLate ? [1.16, 1] : 1,
                  }}
                  transition={{ type: "spring", duration: 0.3, bounce: 0.35 }}
                >
                  L
                </motion.span>
              </span>
              <span className="mg-mark-btn">A</span>
            </div>
          </motion.div>

          <motion.div
            className="mg-list-item"
            animate={{
              borderColor: solAbsent
                ? "color-mix(in oklch, var(--absent) 52%, var(--border-subtle))"
                : "var(--border-subtle)",
              backgroundColor: solAbsent
                ? "color-mix(in oklch, var(--absent-surface) 45%, var(--surface-raised))"
                : "var(--surface-raised)",
            }}
            transition={{ duration: 0.28 }}
          >
            <span className="mg-idx">08</span>
            <span className="mg-row-title">Reyes, Sol</span>
            <div className="mg-mark-pills">
              <AnimatePresence>
                {solAbsent && (
                  <motion.span
                    key="excused"
                    initial={
                      reduced
                        ? { opacity: 1 }
                        : { opacity: 0, scale: 0.78, x: 6 }
                    }
                    animate={{ opacity: 1, scale: 1, x: 0 }}
                    transition={{ type: "spring", duration: 0.38, bounce: 0.28 }}
                    className="mg-brand-pill"
                  >
                    Excused
                  </motion.span>
                )}
              </AnimatePresence>
              <span
                className={
                  solAbsent ? "mg-mark-btn" : "mg-mark-btn mg-mark-active"
                }
                data-mark={solAbsent ? undefined : "P"}
              >
                P
              </span>
              <span className="mg-mark-btn">L</span>
              <span className="mg-spark-anchor">
                <SparkBurst active={solAbsent} color="var(--absent)" size={42} />
                <motion.span
                  ref={solAbsentBtnRef}
                  className={
                    solAbsent ? "mg-mark-btn mg-mark-active" : "mg-mark-btn"
                  }
                  data-mark={solAbsent ? "A" : undefined}
                  animate={{
                    scale: clickSol ? 0.8 : solAbsent ? [1.16, 1] : 1,
                  }}
                  transition={{ type: "spring", duration: 0.3, bounce: 0.35 }}
                >
                  A
                </motion.span>
              </span>
            </div>
          </motion.div>
        </div>

        {/* Sealed student calendar strip with feedback border pulse */}
        <motion.div
          className="mg-sealed-strip"
          animate={{
            borderColor:
              phase >= 5
                ? "color-mix(in oklch, var(--primary) 55%, var(--border))"
                : "var(--border)",
            scale: phase === 5 && !reduced ? [1, 1.018, 1] : 1,
          }}
          transition={{ duration: 0.32 }}
        >
          <span className="mg-sealed-left">
            <img
              src="/mascot/kiko-mark.png"
              alt=""
              width={20}
              height={20}
              className="mg-avatar-sm"
            />
            <span>Kiko’s calendar · Oct 08</span>
          </span>
          <span className="mg-sealed-badge">No published mark yet</span>
        </motion.div>

        <MeasuredCursor
          containerRef={containerRef}
          targetRef={activeTargetRef}
          clicking={clickKiko || clickSol}
          visible={cursorVisible}
          accentColor={phase >= 4 ? "var(--absent)" : "var(--late)"}
        />
      </div>
    </div>
  );
}

/* ==========================================================================
   SCENE 4 — HERO MOTION GRAPHIC: Live Publish Click + Traveling Signal Orb
   ========================================================================== */

const S4_BEATS = [340, 900, 1220, 1740, 2320] as const;

function ScenePublishHandoff() {
  const phase = useScenePhase(S4_BEATS);
  const reduced = useReducedMotion();
  const actionWrapRef = useRef<HTMLDivElement>(null);
  const publishBtnRef = useRef<HTMLSpanElement>(null);

  const cursorArrived = phase >= 1;
  const clicking = phase === 2;
  const published = phase >= 3;
  const delivered = phase >= 4;
  const cursorDone = phase >= 5;

  return (
    <div className="mg-scene mg-scene-publish">
      {/* Left / Top: Beadle's Draft + Live Publish Button */}
      <div className="mg-pub-pane">
        <div className="mg-pub-eyebrow">
          <span>Beadle’s draft</span>
          <span className="mg-lock-pill-sm">
            {published ? "Confirmed" : "Private"}
          </span>
        </div>

        <div className="mg-pub-row">
          <div className="mg-row-text">
            <span className="mg-row-sub">THU 08 OCT · ROW 07</span>
            <span className="mg-row-title">Kiko</span>
          </div>
          <span className="mg-mark-pill" data-mark="L">
            Late
          </span>
        </div>

        <div ref={actionWrapRef} className="mg-pub-action-wrap">
          <motion.span
            ref={publishBtnRef}
            className={
              published ? "mg-pub-btn mg-pub-btn-done" : "mg-pub-btn"
            }
            animate={{
              scale: clicking ? 0.9 : published ? [1.05, 1] : 1,
            }}
            transition={{ type: "spring", duration: 0.3, bounce: 0.25 }}
          >
            {published && !reduced && (
              <motion.span
                aria-hidden="true"
                className="mg-sheen-sweep"
                initial={{ x: "-160%", opacity: 0 }}
                animate={{ x: "380%", opacity: [0, 0.75, 0] }}
                transition={{ duration: 0.62, ease: [0.23, 1, 0.32, 1] }}
              />
            )}
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={published ? "pub" : "ready"}
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                className="mg-btn-label"
              >
                {published ? "✓ Published" : "Publish attendance"}
              </motion.span>
            </AnimatePresence>
          </motion.span>

          <MeasuredCursor
            containerRef={actionWrapRef}
            targetRef={publishBtnRef}
            clicking={clicking}
            visible={cursorArrived && !cursorDone}
            idleOffset={{ dx: 34, dy: 34 }}
            accentColor={published ? "var(--present)" : "var(--primary)"}
          />
        </div>
      </div>

      {/* Center: Animated SVG Signal Bridge + Traveling Glow Orb */}
      <div className="mg-pub-bridge" aria-hidden="true">
        <svg viewBox="0 0 88 32" fill="none" className="mg-bridge-desktop">
          <line
            x1="4"
            y1="16"
            x2="80"
            y2="16"
            stroke="var(--border)"
            strokeWidth="2"
            strokeDasharray="4 4"
            strokeLinecap="round"
          />
          <motion.line
            x1="4"
            y1="16"
            x2="78"
            y2="16"
            stroke="var(--present)"
            strokeWidth="2.6"
            strokeLinecap="round"
            initial={{ pathLength: reduced ? 1 : 0 }}
            animate={{ pathLength: published ? 1 : 0 }}
            transition={{ duration: 0.46, ease: [0.23, 1, 0.32, 1] }}
          />
          {!reduced && published && (
            <motion.circle
              cy="16"
              r="5"
              fill="var(--present)"
              initial={{ cx: 6, opacity: 1, scale: 1 }}
              animate={{ cx: 78, opacity: [1, 1, 0], scale: [1, 1.35, 0.7] }}
              transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1] }}
            />
          )}
          <motion.path
            d="M72 10 L 80 16 L 72 22"
            stroke="var(--present)"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: reduced ? 1 : 0, opacity: reduced ? 1 : 0 }}
            animate={{
              pathLength: published ? 1 : 0,
              opacity: published ? 1 : 0,
            }}
            transition={{ duration: 0.2, delay: 0.34 }}
          />
        </svg>

        <svg viewBox="0 0 32 42" fill="none" className="mg-bridge-mobile">
          <line
            x1="16"
            y1="2"
            x2="16"
            y2="36"
            stroke="var(--border)"
            strokeWidth="2"
            strokeDasharray="3 4"
            strokeLinecap="round"
          />
          <motion.line
            x1="16"
            y1="2"
            x2="16"
            y2="34"
            stroke="var(--present)"
            strokeWidth="2.6"
            strokeLinecap="round"
            initial={{ pathLength: reduced ? 1 : 0 }}
            animate={{ pathLength: published ? 1 : 0 }}
            transition={{ duration: 0.42, ease: [0.23, 1, 0.32, 1] }}
          />
          {!reduced && published && (
            <motion.circle
              cx="16"
              r="4.5"
              fill="var(--present)"
              initial={{ cy: 4, opacity: 1 }}
              animate={{ cy: 34, opacity: [1, 1, 0] }}
              transition={{ duration: 0.46, ease: [0.23, 1, 0.32, 1] }}
            />
          )}
          <motion.path
            d="M10.5 29 L 16 36 L 21.5 29"
            stroke="var(--present)"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: reduced ? 1 : 0, opacity: reduced ? 1 : 0 }}
            animate={{
              pathLength: published ? 1 : 0,
              opacity: published ? 1 : 0,
            }}
            transition={{ duration: 0.2, delay: 0.32 }}
          />
        </svg>
      </div>

      {/* Right / Bottom: Kiko's Calendar receives the mark with confirmation pop */}
      <motion.div
        className="mg-pub-pane"
        animate={{
          borderColor: delivered
            ? "color-mix(in oklch, var(--present) 65%, var(--border-subtle))"
            : "var(--border-subtle)",
          scale: delivered && !reduced && phase === 4 ? [1, 1.03, 1] : 1,
        }}
        transition={{ duration: 0.36, ease: [0.23, 1, 0.32, 1] }}
      >
        <div className="mg-pub-eyebrow">
          <span className="mg-sealed-left">
            <img
              src="/mascot/kiko-mark.png"
              alt=""
              width={18}
              height={18}
              className="mg-avatar-sm"
            />
            <span>Kiko’s calendar</span>
          </span>
          <span className="mg-spark-anchor">
            <SparkBurst active={delivered} color="var(--present)" size={44} />
            <span
              className={delivered ? "mg-pill-linked" : "mg-lock-pill-sm"}
            >
              08 Oct
            </span>
          </span>
        </div>

        <div className="mg-delivery-box">
          <AnimatePresence mode="wait" initial={false}>
            {delivered ? (
              <motion.div
                key="delivered"
                initial={
                  reduced
                    ? { opacity: 1 }
                    : { opacity: 0, y: 10, scale: 0.92, filter: "blur(3px)" }
                }
                animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                exit={{ opacity: 0 }}
                transition={{ type: "spring", duration: 0.44, bounce: 0.24 }}
                className="mg-pub-row mg-pub-row-live"
              >
                <div className="mg-row-text">
                  <span className="mg-row-sub mg-text-present">PUBLISHED</span>
                  <span className="mg-row-title">Kiko</span>
                </div>
                <span className="mg-mark-pill" data-mark="L">
                  Late
                </span>
              </motion.div>
            ) : (
              <motion.div
                key="waiting"
                initial={{ opacity: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.16 }}
                className="mg-pub-waiting"
              >
                No published mark yet
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}

/* ==========================================================================
   SCENE 5 — Pixel-Exact Calendar Tap + Copy Details Morph + Spark Burst
   ========================================================================== */

const S5_BEATS = [300, 800, 1100, 1660, 1960, 2500] as const;

function SceneOwnRecord() {
  const phase = useScenePhase(S5_BEATS);
  const reduced = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const thuDayRef = useRef<HTMLDivElement>(null);
  const copyBtnRef = useRef<HTMLSpanElement>(null);

  const clickDay = phase === 2;
  const daySelected = phase >= 3;
  const clickCopy = phase === 4;
  const copied = phase >= 5;
  const cursorVisible = phase >= 1 && phase < 6;
  const activeTargetRef = phase >= 4 ? copyBtnRef : thuDayRef;

  const days = [
    { dow: "Mon", num: "05", mark: "P" as const },
    { dow: "Tue", num: "06", mark: null },
    { dow: "Wed", num: "07", mark: "P" as const },
    { dow: "Thu", num: "08", mark: "L" as const, target: true },
    { dow: "Fri", num: "09", mark: null },
  ];

  return (
    <div className="mg-scene mg-scene-stack">
      <div ref={containerRef} className="mg-flow-canvas">
        <div className="mg-cal-strip">
          {days.map((day) => {
            const active = Boolean(day.target && daySelected);
            return (
              <motion.div
                key={day.num}
                ref={day.target ? thuDayRef : undefined}
                className={active ? "mg-cal-day mg-cal-day-active" : "mg-cal-day"}
                animate={{
                  scale:
                    day.target && clickDay
                      ? 0.86
                      : active && !reduced && phase === 3
                        ? [1.08, 1]
                        : 1,
                }}
                transition={{ type: "spring", duration: 0.3, bounce: 0.28 }}
              >
                <span className="mg-cal-dow">{day.dow}</span>
                <span className="mg-cal-num">{day.num}</span>
                {day.mark ? (
                  <span className="mg-cal-dot" data-mark={day.mark} />
                ) : (
                  <span className="mg-cal-dot-gap" />
                )}
              </motion.div>
            );
          })}
        </div>

        <motion.div
          className="mg-own-sheet"
          initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0.35, y: 8 }}
          animate={{
            opacity: daySelected ? 1 : 0.42,
            y: daySelected ? 0 : 6,
            borderColor: daySelected
              ? "color-mix(in oklch, var(--primary) 32%, var(--border-subtle))"
              : "var(--border-subtle)",
          }}
          transition={{ type: "spring", duration: 0.4, bounce: 0.14 }}
        >
          <div className="mg-own-top">
            <div>
              <span className="mg-brand-pill">Own record only</span>
              <div className="mg-own-title">Design Studio</div>
              <div className="mg-row-sub">Thu 08 Oct · 9:00–10:00 AM</div>
            </div>
            <span className="mg-mark-pill mg-mark-lg" data-mark="L">
              Late
            </span>
          </div>

          <div className="mg-contact-row">
            <div className="mg-row-text">
              <span className="mg-row-sub">Shared beadle contact</span>
              <span className="mg-row-title">beadle@adnu.edu.ph</span>
            </div>
            <span className="mg-spark-anchor">
              <SparkBurst active={copied} color="var(--present)" size={44} />
              <motion.span
                ref={copyBtnRef}
                className={copied ? "mg-copy-btn mg-copy-btn-done" : "mg-copy-btn"}
                animate={{
                  scale: clickCopy ? 0.86 : copied ? [1.08, 1] : 1,
                }}
                transition={{ type: "spring", duration: 0.28, bounce: 0.28 }}
              >
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={copied ? "copied" : "copy"}
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    transition={{ duration: 0.18 }}
                    className="mg-btn-label"
                  >
                    {copied ? "✓ Copied" : "Copy details"}
                  </motion.span>
                </AnimatePresence>
              </motion.span>
            </span>
          </div>
        </motion.div>

        <MeasuredCursor
          containerRef={containerRef}
          targetRef={activeTargetRef}
          clicking={clickDay || clickCopy}
          visible={cursorVisible}
          accentColor={copied ? "var(--present)" : "var(--primary)"}
        />
      </div>
    </div>
  );
}

/* ==========================================================================
   SCENE 6 — Live Correct Click → Audit Revision + LIVE PDF PRINTER FEED + Kiko
   ========================================================================== */

const S6_BEATS = [300, 820, 1140, 1620, 2450] as const;

function SceneCorrectionReport() {
  const phase = useScenePhase(S6_BEATS);
  const reduced = useReducedMotion();
  const auditColRef = useRef<HTMLDivElement>(null);
  const correctBtnRef = useRef<HTMLSpanElement>(null);

  const cursorArrived = phase >= 1;
  const clicking = phase === 2;
  const corrected = phase >= 3;
  const printing = phase >= 4;
  const printDone = phase >= 5;

  return (
    <div className="mg-scene mg-scene-audit">
      {/* Left: Clean vertical revision log with pixel-exact Correct click */}
      <div ref={auditColRef} className="mg-audit-col">
        <div className="mg-audit-head">
          <span className="mg-meta-strong">Correction history</span>
          <motion.span
            ref={correctBtnRef}
            className={
              corrected ? "mg-action-btn mg-action-done" : "mg-action-btn"
            }
            animate={{
              scale: clicking ? 0.86 : corrected ? [1.08, 1] : 1,
            }}
            transition={{ type: "spring", duration: 0.28, bounce: 0.28 }}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={corrected ? "logged" : "correct"}
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.18 }}
                className="mg-btn-label"
              >
                {corrected ? "✓ Logged" : "Correct"}
              </motion.span>
            </AnimatePresence>
          </motion.span>
        </div>

        <div className="mg-timeline">
          <svg
            aria-hidden="true"
            viewBox="0 0 18 72"
            fill="none"
            className="mg-spine-svg"
          >
            <circle
              cx="9"
              cy="10"
              r="4.5"
              fill="var(--late-surface)"
              stroke="var(--late)"
              strokeWidth="1.75"
            />
            <motion.line
              x1="9"
              y1="16"
              x2="9"
              y2="54"
              stroke="var(--present)"
              strokeWidth="2.2"
              strokeLinecap="round"
              initial={{ pathLength: reduced ? 1 : 0 }}
              animate={{ pathLength: corrected ? 1 : 0 }}
              transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
            />
            <motion.circle
              cx="9"
              cy="60"
              r="5"
              fill="var(--present)"
              initial={{ scale: reduced ? 1 : 0.5, opacity: reduced ? 1 : 0 }}
              animate={{
                scale: corrected ? 1 : 0.5,
                opacity: corrected ? 1 : 0,
              }}
              transition={{ type: "spring", duration: 0.32, bounce: 0.3, delay: 0.24 }}
              style={{ transformOrigin: "9px 60px" }}
            />
          </svg>

          <div className="mg-timeline-body">
            <div className="mg-rev-row">
              <span className="mg-row-sub">08 OCT · REV 1</span>
              <span className="mg-old-mark">
                <span>Late</span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 36 12"
                  preserveAspectRatio="none"
                  fill="none"
                  className="mg-strike-svg"
                >
                  <motion.line
                    x1="1"
                    y1="6"
                    x2="35"
                    y2="6"
                    stroke="var(--absent)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    initial={{ pathLength: reduced ? 1 : 0 }}
                    animate={{ pathLength: corrected ? 1 : 0 }}
                    transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
                  />
                </svg>
              </span>
            </div>

            <motion.div
              className="mg-rev-row"
              initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
              animate={{
                opacity: corrected ? 1 : 0,
                y: corrected ? 0 : 8,
              }}
              transition={{ type: "spring", duration: 0.4, bounce: 0.22, delay: 0.16 }}
            >
              <span className="mg-row-sub">09 OCT · REV 2</span>
              <div className="mg-rev-new-line">
                <span className="mg-spark-anchor">
                  <SparkBurst active={corrected} color="var(--present)" size={42} />
                  <span className="mg-mark-pill" data-mark="P">
                    Present
                  </span>
                </span>
                <span className="mg-row-sub">Arrival time verified</span>
              </div>
            </motion.div>
          </div>
        </div>

        <MeasuredCursor
          containerRef={auditColRef}
          targetRef={correctBtnRef}
          clicking={clicking}
          visible={cursorArrived && !printing}
          accentColor={corrected ? "var(--present)" : "var(--primary)"}
        />
      </div>

      {/* Right: LIVE PDF PRINTER FEEDING THE REPORT + Cheering Kiko */}
      <div className="mg-payoff-col">
        <div className="mg-printer-unit">
          {/* Sleek Printer Top Housing + Status LED */}
          <div className="mg-printer-head">
            <span className="mg-printer-label">
              <span
                className={
                  printDone
                    ? "mg-printer-led mg-led-done"
                    : printing
                      ? "mg-printer-led mg-led-busy"
                      : "mg-printer-led"
                }
              />
              <span>
                {printDone
                  ? "PDF ready"
                  : printing
                    ? "Printing PDF…"
                    : "PDF export"}
              </span>
            </span>
            <span className="mg-brand-pill">PDF</span>
          </div>

          {/* Dark recessed paper exit slot */}
          <div className="mg-printer-slot" aria-hidden="true" />

          {/* Paper feed mask — physical printed white PDF report rolls out! */}
          <div className="mg-printer-tray">
            <motion.div
              className="mg-printed-pdf"
              initial={reduced ? { y: "0%", opacity: 1 } : { y: "-96%", opacity: 0.4 }}
              animate={
                printing
                  ? { y: "0%", opacity: 1 }
                  : { y: "-96%", opacity: 0 }
              }
              transition={{
                y: {
                  duration: 0.85,
                  ease: [0.22, 1, 0.36, 1],
                },
                opacity: { duration: 0.2 },
              }}
            >
              <div className="mg-printed-top">
                <span className="mg-printed-course">CSMC 101 · REPORT</span>
                <span className="mg-printed-rev">REV 2</span>
              </div>
              <div className="mg-printed-row">
                <span className="mg-printed-date">08 Oct</span>
                <strong className="mg-printed-name">Kiko</strong>
                <span className="mg-printed-ok">✓ Present</span>
              </div>
              <div className="mg-printed-rule" />
              <div className="mg-printed-foot">Instructor copy · Verified</div>
            </motion.div>
          </div>
        </div>

        {/* Cheering Kiko popping in with celebration sparks as PDF finishes */}
        <motion.div
          className="mg-kiko-payoff"
          initial={
            reduced
              ? { opacity: 1, y: 0, scale: 1 }
              : { opacity: 0, y: 14, scale: 0.86 }
          }
          animate={{
            opacity: printDone || printing ? 1 : 0.2,
            y: printDone ? 0 : printing ? 4 : 14,
            scale: printDone ? [1.06, 1] : printing ? 0.96 : 0.86,
          }}
          transition={{ type: "spring", duration: 0.5, bounce: 0.28 }}
        >
          <span className="mg-spark-anchor">
            <SparkBurst active={printDone} color="var(--primary)" size={62} />
            <img
              src="/mascot/kiko-hero.png"
              alt=""
              width={112}
              height={112}
              className="mg-kiko-payoff-img"
            />
          </span>
          <span className="mg-ground-shadow" aria-hidden="true" />
        </motion.div>
      </div>
    </div>
  );
}

const SCENE_COMPONENTS: readonly (() => ReactElement)[] = [
  ScenePaperToSlip,
  SceneRosterLink,
  SceneTakeRoll,
  ScenePublishHandoff,
  SceneOwnRecord,
  SceneCorrectionReport,
];

export function TourIllustration({ scene }: { scene: number }) {
  const Scene = SCENE_COMPONENTS[scene] ?? ScenePaperToSlip;
  return <Scene />;
}
