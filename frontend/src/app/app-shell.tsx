import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, Outlet, useBlocker, useLocation } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  BookOpen,
  FlaskConical,
  Info,
  Inbox,
  LayoutGrid,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PanelLeft,
  Plus,
  Shield,
  Sun,
  User,
  UserPlus,
} from "lucide-react";
import { ConnectionStatus } from "@/components/connection-status";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Toaster } from "@/components/ui/sonner";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";
import { useAuth } from "@/features/auth/context";
import { BETA_REVIEW_PREFIX } from "@/features/beta/review-intent";
import type { ClassRecord } from "@/features/classes/gateway";
import { resolveCreateClassState } from "@/features/classes/access";
import {
  classRole,
  useClassesData,
  useLaunchStatus,
} from "@/features/classes/queries";
import { useDemo, type DemoSession } from "@/features/demo/demo-context";
import {
  isLaunchHoldBypassPath,
  isLaunchHoldOperator,
} from "@/lib/launch-hold";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { LaunchHoldScreen } from "./launch-hold";

const SIDEBAR_STORAGE_KEY = "beadle-sidebar-open";
const DESKTOP_MEDIA_QUERY = "(min-width: 1024px)";

function readStoredSidebarOpen(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (raw === "false") return false;
    if (raw === "true") return true;
  } catch {
    /* restricted storage */
  }
  return true;
}

function writeStoredSidebarOpen(open: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, open ? "true" : "false");
  } catch {
    /* restricted storage */
  }
}

function subscribeDesktopMedia(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  if (typeof window.matchMedia === "function") {
    const mql = window.matchMedia(DESKTOP_MEDIA_QUERY);
    mql.addEventListener?.("change", callback);
    return () => {
      mql.removeEventListener?.("change", callback);
    };
  }
  window.addEventListener("resize", callback);
  return () => {
    window.removeEventListener("resize", callback);
  };
}

function getDesktopSnapshot(): boolean {
  if (typeof window === "undefined") return true;
  if (typeof window.matchMedia === "function") {
    return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
  }
  return window.innerWidth >= 1024;
}

function useIsDesktop(): boolean {
  return useSyncExternalStore(
    subscribeDesktopMedia,
    getDesktopSnapshot,
    () => true,
  );
}

function avatarInitial(email: string): string {
  const trimmed = email.trim();
  if (!trimmed) return "U";
  const first = trimmed[0];
  return first ? first.toUpperCase() : "U";
}

function ClassNavList({
  headingId,
  heading,
  emptyLabel,
  items,
  pathname,
  onNavigate,
}: {
  headingId: string;
  heading: string;
  emptyLabel: string;
  items: ClassRecord[];
  pathname: string;
  onNavigate?: (() => void) | undefined;
}) {
  return (
    <section aria-labelledby={headingId} className="grid gap-1">
      <h2
        id={headingId}
        className="px-2.5 pt-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase"
      >
        {heading}
      </h2>
      {items.length === 0 ? (
        <p className="px-2.5 py-1.5 text-xs text-muted-foreground">
          {emptyLabel}
        </p>
      ) : (
        <ul className="grid gap-0.5">
          {items.map((cls) => {
            const active =
              pathname === `/classes/${cls.id}` ||
              pathname.startsWith(`/classes/${cls.id}/`);
            return (
              <li key={cls.id} className="min-w-0">
                <Link
                  to="/classes/$classId"
                  params={{ classId: cls.id }}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 min-w-0 flex-col justify-center rounded-[var(--radius-inner)] px-2.5 py-1.5 text-left font-medium transition-colors",
                    active
                      ? "bg-brand-tint text-brand-text"
                      : "text-foreground can-hover:hover:bg-secondary",
                  )}
                >
                  <span className="truncate text-xs leading-snug">
                    {cls.code} · {cls.section}
                  </span>
                  <span
                    className={cn(
                      "truncate text-xs leading-snug font-normal",
                      active ? "text-brand-text/85" : "text-muted-foreground",
                    )}
                  >
                    {cls.title}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function SidebarNav({
  userId,
  pathname,
  idPrefix,
  onNavigate,
}: {
  userId: string;
  pathname: string;
  idPrefix: string;
  onNavigate?: (() => void) | undefined;
}) {
  const { data } = useClassesData(userId);
  const demo = useDemo();
  const launchStatus = useLaunchStatus({ enabled: !demo });
  const activeClasses = (data?.classes ?? []).filter((row) => !row.archived_at);
  const canStartCreate = Boolean(
    data && resolveCreateClassState(userId, data, launchStatus.data).canStartCreate,
  );

  const managedClasses = data
    ? activeClasses.filter((row) => classRole(row, userId, data) === "manager")
    : [];
  const enrolledClasses = data
    ? activeClasses.filter((row) => classRole(row, userId, data) === "student")
    : [];

  const allClassesActive = pathname === "/classes";

  return (
    <nav
      aria-label="Class navigation"
      className="flex flex-1 flex-col gap-4 select-none"
    >
      <div className="grid gap-1.5">
        <Link
          to="/classes"
          onClick={onNavigate}
          aria-current={allClassesActive ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center gap-2.5 rounded-[var(--radius-inner)] px-2.5 py-2 text-sm font-medium transition-colors",
            allClassesActive
              ? "bg-brand-tint text-brand-text"
              : "text-foreground can-hover:hover:bg-secondary",
          )}
        >
          <LayoutGrid aria-hidden="true" className="size-4 shrink-0" />
          <span>All classes</span>
        </Link>

        {!demo && (
          <div className="grid gap-1.5 pt-1">
            {canStartCreate && (
              <Button
                asChild
                variant="secondary"
                size="sm"
                className="w-full justify-start"
              >
                <Link to="/classes/new" onClick={onNavigate}>
                  <Plus aria-hidden="true" className="size-4 text-brand-text" />
                  <span>Create class</span>
                </Link>
              </Button>
            )}
            <Button
              asChild
              variant="outline"
              size="sm"
              className="w-full justify-start"
            >
              <Link to="/join" onClick={onNavigate}>
                <UserPlus aria-hidden="true" className="size-4 text-muted-foreground" />
                <span>Join a class</span>
              </Link>
            </Button>
          </div>
        )}
      </div>

      <div className="grid gap-3 border-t border-border-subtle pt-2">
        <ClassNavList
          headingId={`${idPrefix}-managing-heading`}
          heading="Managing"
          emptyLabel="No managed classes"
          items={managedClasses}
          pathname={pathname}
          onNavigate={onNavigate}
        />

        <ClassNavList
          headingId={`${idPrefix}-enrolled-heading`}
          heading="Enrolled"
          emptyLabel="No enrolled classes"
          items={enrolledClasses}
          pathname={pathname}
          onNavigate={onNavigate}
        />
      </div>
    </nav>
  );
}

const SIGNED_IN_PATHS = ["/classes", "/join", "/account", "/feedback", "/operator"];

function pageTitleForPath(
  pathname: string,
  signedIn = true,
  activationOpen = false,
): string {
  // Signed-out visitors to a signed-in page see the sign-in screen, so say so.
  if (
    !signedIn &&
    SIGNED_IN_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))
  )
    return "Sign in | Beadles++";
  if (pathname === "/") return "Beadles++ | Class Attendance for ADNU Beadles and Students";
  if (pathname === "/apply") {
    return activationOpen
      ? "Class management access | Beadles++"
      : "Request beadle access | Beadles++";
  }
  if (pathname.startsWith(BETA_REVIEW_PREFIX)) return "Review beadle access request | Beadles++";
  if (pathname === "/privacy") return "Privacy notice | Beadles++";
  if (pathname === "/guide") return "Feature guide | Beadles++";
  if (pathname === "/about") return "About Beadles++";
  if (pathname === "/classes") return "Classes | Beadles++";
  if (pathname === "/classes/new") return "Create class | Beadles++";
  if (pathname === "/join") return "Join a class | Beadles++";
  if (pathname === "/account") return "Account | Beadles++";
  if (pathname === "/feedback") return "Send feedback | Beadles++";
  if (pathname === "/operator") return "Operator | Beadles++";
  if (pathname === "/auth/callback") return "Signing in | Beadles++";
  if (pathname.startsWith("/classes/") && pathname.endsWith("/edit")) return "Edit class | Beadles++";
  if (pathname.startsWith("/classes/")) return "Class workspace | Beadles++";
  return "Page not found | Beadles++";
}

function BrandMark() {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span aria-hidden="true" className="brand-mark">
        B+
      </span>
    );
  }
  return (
    <img
      src="/mascot/kiko-mark.png"
      alt=""
      width={28}
      height={28}
      onError={() => setFailed(true)}
      className="size-7 shrink-0 rounded-[var(--radius-sm)] object-cover"
    />
  );
}

/**
 * Demo identity, reset notice and feedback, folded into the header pill so the
 * roster keeps its vertical space. The full notice shows where there is room;
 * narrower screens keep it in the badge's accessible name.
 */
function DemoAnnouncement({ demo }: { demo: DemoSession }) {
  return (
    <div
      role="region"
      aria-label="Feedback announcement"
      className="flex min-w-0 items-center gap-1"
    >
      <span
        title="Demo edits reset on refresh."
        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-brand-tint px-2 text-xs font-semibold whitespace-nowrap text-brand-text min-[360px]:px-2.5"
      >
        <FlaskConical aria-hidden="true" className="size-3.5 shrink-0" />
        <span className="max-[359px]:sr-only">Demo</span>
        <span className="sr-only xl:not-sr-only xl:font-normal xl:text-brand-text/80">
          <span aria-hidden="true" className="hidden xl:inline">· </span>
          Demo edits reset on refresh.
        </span>
      </span>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="shrink-0 max-[639px]:size-11 max-[639px]:px-0"
        onClick={demo.openFeedback}
        aria-label="Leave feedback"
        title="Leave feedback"
      >
        <MessageSquare aria-hidden="true" className="size-4" />
        <span className="max-[639px]:sr-only" aria-hidden="true">
          Feedback
        </span>
      </Button>
    </div>
  );
}

/**
 * Phones get one menu button instead of four header controls. The menu also
 * shows the reset notice in full, which the narrow pill had no room for.
 */
function DemoMobileMenu({
  demo,
  resolvedTheme,
  onToggleTheme,
}: {
  demo: DemoSession;
  resolvedTheme: "light" | "dark";
  onToggleTheme: () => void;
}) {
  // Open feedback only after the menu has returned focus to its trigger, so
  // closing the dialog lands focus back on the menu button.
  const feedbackPending = useRef(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          ref={triggerRef}
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Open demo menu"
        >
          <Menu aria-hidden="true" className="size-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-64"
        onCloseAutoFocus={(event) => {
          if (!feedbackPending.current) return;
          feedbackPending.current = false;
          // openFeedback records the focused element as the dialog's return target.
          event.preventDefault();
          triggerRef.current?.focus();
          demo.openFeedback();
        }}
      >
        <div className="grid gap-0.5 px-2.5 py-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-text">
            <FlaskConical aria-hidden="true" className="size-3.5" />
            Demo
          </p>
          <p className="text-xs text-muted-foreground">Demo edits reset on refresh.</p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            feedbackPending.current = true;
          }}
        >
          <MessageSquare aria-hidden="true" className="size-4" />
          <span>Leave feedback</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            onToggleTheme();
          }}
          className="justify-between"
        >
          <span className="inline-flex items-center gap-2">
            {resolvedTheme === "dark" ? (
              <Moon aria-hidden="true" className="size-4" />
            ) : (
              <Sun aria-hidden="true" className="size-4" />
            )}
            <span>Appearance</span>
          </span>
          <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">
            {resolvedTheme === "dark" ? "Dark" : "Light"}
          </span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={demo.exit}>
          <LogOut aria-hidden="true" className="size-4" />
          <span>Exit demo</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Publishes the sticky header's rendered height as --app-header-h so sticky
 * sidebars, toolbars and the tour sit below it, including the taller demo header.
 */
function useStickyHeaderHeight() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const header = ref.current;
    if (!header || typeof ResizeObserver === "undefined") return;
    const root = document.documentElement;
    const update = () =>
      root.style.setProperty("--app-header-h", `${header.getBoundingClientRect().height}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--app-header-h");
    };
  }, []);
  return ref;
}

export function AppShell() {
  useBlocker({
    shouldBlockFn: () => !allowAttendanceNavigation(),
    enableBeforeUnload: false,
  });

  const { state, controller } = useAuth();
  const pathname = useLocation({ select: (loc) => loc.pathname });
  const { resolvedTheme, toggle } = useTheme();
  const isDesktop = useIsDesktop();
  const demo = useDemo();
  const headerRef = useStickyHeaderHeight();

  const [desktopOpen, setDesktopOpen] = useState<boolean>(() =>
    demo ? true : readStoredSidebarOpen(),
  );
  const [mobileOpenPath, setMobileOpenPath] = useState<string | null>(null);

  const isSignedIn = state.status === "pending-access";
  // The pre-launch hold is a server switch (public.launch_status), so the owner can
  // lift it without a redeploy. The public demo never touches the workspace.
  const launchStatus = useLaunchStatus({ enabled: !demo });
  const holdUnknown = !demo && launchStatus.isPending && launchStatus.fetchStatus !== "idle";
  // Fail closed if the first check fails; a later failed refetch keeps the last value.
  const launchHoldActive =
    !demo && (launchStatus.data ? launchStatus.data.appHold : launchStatus.isError);
  const isOperatorPreview =
    launchHoldActive && isSignedIn && isLaunchHoldOperator(state.email);
  const onHoldPath = !isLaunchHoldBypassPath(pathname);
  const isHoldBlocked =
    (launchHoldActive && !isOperatorPreview && onHoldPath) || (holdUnknown && onHoldPath);
  const showSidebar =
    !isHoldBlocked &&
    isSignedIn &&
    // The demo tour and acknowledgement fill the screen until the visitor confirms.
    (!demo || demo.acknowledged) &&
    pathname !== "/" &&
    pathname !== "/apply" &&
    !pathname.startsWith(BETA_REVIEW_PREFIX) &&
    pathname !== "/auth/callback";
  const mobileOpen = showSidebar && !isDesktop && mobileOpenPath === pathname;
  const sidebarExpanded = isDesktop ? desktopOpen : mobileOpen;

  const activationOpen = !demo && launchStatus.data?.activationOpen === true;
  // A layout effect, so pages with data-specific titles (usePageTitle) override it.
  useLayoutEffect(() => {
    document.title = demo
      ? pathname === "/"
        ? "Try the demo | Beadles++"
        : `Demo · ${pageTitleForPath(pathname)}`
      : pageTitleForPath(pathname, isSignedIn, activationOpen);
  }, [pathname, demo, isSignedIn, activationOpen]);

  function handleToggleSidebar() {
    if (isDesktop) {
      setDesktopOpen((prev) => {
        const next = !prev;
        if (!demo) writeStoredSidebarOpen(next);
        return next;
      });
    } else {
      setMobileOpenPath((prev) => (prev === pathname ? null : pathname));
    }
  }

  function handleSignOut() {
    if (!allowAttendanceNavigation()) return;
    void controller.signOut();
  }

  async function handleSwitchAccount() {
    if (!allowAttendanceNavigation()) return;
    await controller.signOut();
    if (controller.getSnapshot().status === "signed-out") {
      await controller.signIn();
    }
  }

  return (
    <div className="flex min-h-dvh flex-col overscroll-none bg-background text-foreground antialiased">
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      {/* Floating pill: the header strip itself is transparent and click-through. */}
      <header
        ref={headerRef}
        className="pointer-events-none sticky top-0 z-30 px-2 pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] pb-2 sm:px-4 sm:pt-[calc(env(safe-area-inset-top,0px)+0.75rem)]"
      >
        <div
          className={cn(
            "app-header-pill pointer-events-auto mx-auto flex min-h-14 w-full items-center justify-between gap-2 rounded-full py-1.5 pr-1.5 pl-1.5 sm:gap-3 sm:pr-2 sm:pl-2",
            !isSignedIn && "max-w-[68rem] lg:pr-3 lg:pl-4",
          )}
        >
          <div className="flex min-w-0 items-center gap-1.5">
            {showSidebar && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0"
                onClick={handleToggleSidebar}
                aria-label={
                  sidebarExpanded ? "Hide class sidebar" : "Show class sidebar"
                }
                aria-expanded={sidebarExpanded}
              >
                <PanelLeft aria-hidden="true" className="size-4" />
              </Button>
            )}

            <Link
              to={isSignedIn && !isHoldBlocked ? "/classes" : "/"}
              className={cn(
                "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-[var(--radius-inner)] px-1.5 font-semibold tracking-tight text-foreground transition-colors can-hover:hover:text-primary",
                (!isSignedIn || isHoldBlocked) && "lg:gap-2.5 lg:text-[1.0625rem]",
              )}
            >
              <BrandMark />
              {/* Public and demo headers carry extra controls; keep the logo only on the narrowest phones. */}
              <span
                className={
                  demo || !isSignedIn || isHoldBlocked
                      ? "max-[359px]:sr-only"
                      : undefined
                }
              >
                Beadles++
              </span>
            </Link>
          </div>

          <div className="flex min-w-0 items-center gap-1">
            {demo ? (
              <>
                <div className="hidden min-w-0 items-center gap-1 sm:flex">
                  <DemoAnnouncement demo={demo} />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={toggle}
                    aria-label={
                      resolvedTheme === "dark"
                        ? "Switch to light mode"
                        : "Switch to dark mode"
                    }
                  >
                    {resolvedTheme === "dark" ? (
                      <Sun aria-hidden="true" className="size-4" />
                    ) : (
                      <Moon aria-hidden="true" className="size-4" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="shrink-0 rounded-full whitespace-nowrap max-[459px]:size-11 max-[459px]:px-0"
                    onClick={demo.exit}
                  >
                    <LogOut aria-hidden="true" className="size-4" />
                    <span className="sr-only min-[460px]:not-sr-only">
                      Exit demo
                    </span>
                  </Button>
                </div>
                <div className="flex items-center gap-1 sm:hidden">
                  <span className="inline-flex h-7 items-center gap-1 rounded-full bg-brand-tint px-2.5 text-xs font-semibold text-brand-text">
                    <FlaskConical aria-hidden="true" className="size-3.5" />
                    <span>Demo</span>
                  </span>
                  <DemoMobileMenu
                    demo={demo}
                    resolvedTheme={resolvedTheme}
                    onToggleTheme={toggle}
                  />
                </div>
              </>
            ) : !isSignedIn || isHoldBlocked ? (
              <>
                <nav
                  aria-label="Public navigation"
                  className="flex items-center gap-0.5 lg:gap-1"
                >
                  <Link
                    to="/apply"
                    className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-brand-text transition-colors can-hover:hover:bg-brand-tint/60 sm:px-3.5 lg:px-4 lg:text-[0.9375rem]"
                  >
                    Apply
                  </Link>
                  <Link
                    to="/privacy"
                    className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors can-hover:hover:bg-secondary can-hover:hover:text-foreground sm:px-3.5 lg:px-4 lg:text-[0.9375rem]"
                  >
                    Privacy
                  </Link>
                </nav>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={toggle}
                  aria-label={
                    resolvedTheme === "dark"
                      ? "Switch to light mode"
                      : "Switch to dark mode"
                  }
                  title={
                    resolvedTheme === "dark"
                      ? "Switch to light mode"
                      : "Switch to dark mode"
                  }
                >
                  {resolvedTheme === "dark" ? (
                    <Sun aria-hidden="true" className="size-4" />
                  ) : (
                    <Moon aria-hidden="true" className="size-4" />
                  )}
                </Button>
              </>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Open account menu"
                    className="inline-flex size-11 cursor-pointer items-center justify-center rounded-full transition-colors can-hover:hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <Avatar size="default">
                      <AvatarFallback className="bg-brand-tint text-xs font-semibold text-brand-text">
                        {avatarInitial(state.email)}
                      </AvatarFallback>
                    </Avatar>
                  </button>
                </DropdownMenuTrigger>

                <DropdownMenuContent align="end" className="w-60">
                  <div className="px-2.5 py-2">
                    <p className="text-xs text-muted-foreground">Signed in as</p>
                    <p
                      className="truncate text-sm font-medium text-foreground"
                      title={state.email}
                    >
                      {state.email}
                    </p>
                  </div>

                  <DropdownMenuSeparator />

                  <DropdownMenuItem asChild>
                    <Link to="/account">
                      <User aria-hidden="true" className="size-4" />
                      <span>Account</span>
                    </Link>
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    onSelect={(event) => {
                      event.preventDefault();
                      toggle();
                    }}
                    className="justify-between"
                  >
                    <span className="inline-flex items-center gap-2">
                      {resolvedTheme === "dark" ? (
                        <Moon aria-hidden="true" className="size-4" />
                      ) : (
                        <Sun aria-hidden="true" className="size-4" />
                      )}
                      <span>Appearance</span>
                    </span>
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">
                      {resolvedTheme === "dark" ? "Dark" : "Light"}
                    </span>
                  </DropdownMenuItem>

                  <DropdownMenuSeparator />

                  {isLaunchHoldOperator(state.email) ? (
                    <DropdownMenuItem asChild>
                      <Link to="/operator">
                        <Inbox aria-hidden="true" className="size-4" />
                        <span>Operator</span>
                      </Link>
                    </DropdownMenuItem>
                  ) : null}

                  <DropdownMenuItem asChild>
                    <Link to="/feedback">
                      <MessageSquare aria-hidden="true" className="size-4" />
                      <span>Send feedback</span>
                    </Link>
                  </DropdownMenuItem>

                  <DropdownMenuItem asChild>
                    <Link to="/guide">
                      <BookOpen aria-hidden="true" className="size-4" />
                      <span>Feature guide</span>
                    </Link>
                  </DropdownMenuItem>

                  <DropdownMenuItem asChild>
                    <Link to="/privacy">
                      <Shield aria-hidden="true" className="size-4" />
                      <span>Privacy notice</span>
                    </Link>
                  </DropdownMenuItem>

                  <DropdownMenuItem asChild>
                    <Link to="/about">
                      <Info aria-hidden="true" className="size-4" />
                      <span>About Beadles++</span>
                    </Link>
                  </DropdownMenuItem>

                  <DropdownMenuSeparator />

                  <DropdownMenuItem
                    onSelect={() => {
                      void handleSwitchAccount();
                    }}
                  >
                    <ArrowLeftRight aria-hidden="true" className="size-4" />
                    <span>Switch account</span>
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => {
                      handleSignOut();
                    }}
                  >
                    <LogOut aria-hidden="true" className="size-4" />
                    <span>Sign out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
      </header>

      {showSidebar && !isDesktop && (
        <Sheet
          open={mobileOpen}
          onOpenChange={(next) => setMobileOpenPath(next ? pathname : null)}
        >
          <SheetContent
            side="left"
            className="w-72 max-w-[85vw] gap-4 p-4 sm:p-5"
          >
            <SheetHeader className="pb-1">
              <SheetTitle className="flex items-center gap-2 text-base">
                <BrandMark />
                <span>Beadles++</span>
              </SheetTitle>
              <SheetDescription className="sr-only">
                Navigate your classes, create a class, or join with a class code.
              </SheetDescription>
            </SheetHeader>

            <SidebarNav
              userId={state.userId}
              pathname={pathname}
              idPrefix="mobile-sidebar"
              onNavigate={() => setMobileOpenPath(null)}
            />
          </SheetContent>
        </Sheet>
      )}

      <div className="flex w-full min-w-0 flex-1">
        {showSidebar && isDesktop && (
          <aside
            inert={!desktopOpen}
            aria-hidden={!desktopOpen}
            className={cn(
              "beadle-scroll sticky flex w-64 shrink-0 flex-col self-start overflow-y-auto rounded-[var(--radius-outer)] bg-card/70 p-3.5 motion-safe:transition-[margin-left,opacity] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]",
              // Floats beside the content like the header pill; collapsing slides it fully off-canvas.
              desktopOpen ? "ml-4" : "-ml-64 opacity-0",
              "top-[var(--app-header-h,3.5rem)] h-[calc(100dvh-var(--app-header-h,3.5rem)-1rem)]",
            )}
          >
            <SidebarNav
              userId={state.userId}
              pathname={pathname}
              idPrefix="desktop-sidebar"
            />
          </aside>
        )}

        <main
          id="main"
          tabIndex={-1}
          className="flex min-w-0 flex-1 flex-col px-4 py-5 sm:px-6 sm:py-8 lg:px-8"
        >
          <div className="mx-auto flex w-full max-w-[68rem] flex-1 flex-col">
            {isOperatorPreview && (
              <div
                role="status"
                className="mb-4 rounded-[var(--radius-inner)] border border-border bg-secondary/60 px-3.5 py-2 text-xs text-muted-foreground"
              >
                <strong className="font-semibold text-foreground">
                  Pre-launch hold active:
                </strong>{" "}
                Workspace access is paused for other accounts. Operator
                preview is unlocked for {state.email}.
              </div>
            )}
            <ConnectionStatus />
            <div key={pathname} className="beadle-page-enter flex min-w-0 flex-1 flex-col">
              {isHoldBlocked ? (
                state.status === "loading" || holdUnknown ? (
                  <p
                    role="status"
                    className="mx-auto my-auto py-12 text-sm text-muted-foreground"
                  >
                    Checking access…
                  </p>
                ) : (
                  <LaunchHoldScreen />
                )
              ) : (
                <Outlet />
              )}
            </div>
          </div>
        </main>
      </div>

      <Toaster />
    </div>
  );
}
