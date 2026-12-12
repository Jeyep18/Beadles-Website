import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, Outlet, useBlocker, useLocation } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  BookOpen,
  FlaskConical,
  Info,
  LayoutGrid,
  LogOut,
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
import { classRole, useClassesData } from "@/features/classes/queries";
import { useDemo, type DemoSession } from "@/features/demo/demo-context";
import {
  isLaunchHoldBypassPath,
  isLaunchHoldEnabled,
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
  const activeClasses = (data?.classes ?? []).filter((row) => !row.archived_at);
  const canCreate = Boolean(data?.canCreate);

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
            {canCreate && (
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

const SIGNED_IN_PATHS = ["/classes", "/join", "/account", "/feedback"];

function pageTitleForPath(pathname: string, signedIn = true): string {
  // Signed-out visitors to a signed-in page see the sign-in screen, so say so.
  if (
    !signedIn &&
    SIGNED_IN_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))
  )
    return "Sign in | Beadles++";
  if (pathname === "/") return "Beadles++ | Independent attendance tool for ADNU beadles and students";
  if (pathname === "/apply") return "Request beadle access | Beadles++";
  if (pathname.startsWith(BETA_REVIEW_PREFIX)) return "Review beadle access request | Beadles++";
  if (pathname === "/privacy") return "Privacy notice | Beadles++";
  if (pathname === "/guide") return "Feature guide | Beadles++";
  if (pathname === "/about") return "About Beadles++";
  if (pathname === "/classes") return "Classes | Beadles++";
  if (pathname === "/classes/new") return "Create class | Beadles++";
  if (pathname === "/join") return "Join a class | Beadles++";
  if (pathname === "/account") return "Account | Beadles++";
  if (pathname === "/feedback") return "Send feedback | Beadles++";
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

function DemoAnnouncement({ demo }: { demo: DemoSession }) {
  return (
    <div
      role="region"
      aria-label="Feedback announcement"
      className="border-t border-border-subtle bg-brand-tint/45"
    >
      <div className="mx-auto flex w-full max-w-[68rem] items-center justify-between gap-3 px-4 py-1.5 sm:px-6 lg:px-8">
        <p className="min-w-0 text-xs leading-snug text-foreground sm:text-sm">
          Have feedback on Beadles++?{" "}
          <span className="hidden text-muted-foreground sm:inline">
            Rate the app or tell us what we could improve.
          </span>
        </p>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="shrink-0"
          onClick={demo.openFeedback}
        >
          <MessageSquare aria-hidden="true" className="size-4" />
          <span>Leave feedback</span>
        </Button>
      </div>
    </div>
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
  // The public demo never touches the workspace, so the launch hold does not apply.
  const launchHoldActive = !demo && isLaunchHoldEnabled();
  const isOperatorPreview =
    launchHoldActive && isSignedIn && isLaunchHoldOperator(state.email);
  const isHoldBlocked =
    launchHoldActive &&
    !isOperatorPreview &&
    !isLaunchHoldBypassPath(pathname);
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

  // A layout effect, so pages with data-specific titles (usePageTitle) override it.
  useLayoutEffect(() => {
    document.title = demo
      ? pathname === "/"
        ? "Try the demo | Beadles++"
        : `Demo · ${pageTitleForPath(pathname)}`
      : pageTitleForPath(pathname, isSignedIn);
  }, [pathname, demo, isSignedIn]);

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

      <header ref={headerRef} className="sticky top-0 z-30 border-b border-border-subtle bg-card/85 pt-[env(safe-area-inset-top,0px)] backdrop-blur-md">
        <div
          className={cn(
            "flex items-center justify-between gap-3 py-1.5",
            isSignedIn
              ? "min-h-14 w-full px-3 sm:px-5"
              : "mx-auto w-full max-w-[68rem] px-4 sm:px-6 lg:min-h-16 lg:px-8",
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
                  demo && showSidebar
                    ? "max-[399px]:sr-only"
                    : demo || !isSignedIn || isHoldBlocked
                      ? "max-[359px]:sr-only"
                      : undefined
                }
              >
                Beadles++
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-1">
            {demo ? (
              <>
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-tint px-2.5 py-1 text-xs font-semibold text-brand-text">
                  <FlaskConical aria-hidden="true" className="size-3.5" />
                  <span>Demo</span>
                </span>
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
                  variant="outline"
                  size="sm"
                  className="shrink-0 whitespace-nowrap"
                  onClick={demo.exit}
                >
                  <LogOut aria-hidden="true" className="size-4" />
                  <span
                    className={
                      showSidebar
                        ? "sr-only min-[460px]:not-sr-only"
                        : "sr-only min-[400px]:not-sr-only"
                    }
                  >
                    Exit demo
                  </span>
                </Button>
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
        {demo && <DemoAnnouncement demo={demo} />}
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
            <SheetHeader className="border-b border-border-subtle pb-3">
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
        {showSidebar && isDesktop && desktopOpen && (
          <aside
            className={cn(
              "beadle-scroll sticky flex w-64 shrink-0 flex-col overflow-y-auto border-r border-border-subtle bg-card/50 p-3.5",
              "top-[var(--app-header-h,3.5rem)] h-[calc(100dvh-var(--app-header-h,3.5rem))]",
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
                state.status === "loading" ? (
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
