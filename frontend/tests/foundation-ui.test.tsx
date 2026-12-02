import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConnectionStatus } from "@/components/connection-status";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  AttendanceTotals,
  MarkBadge,
  formatMeetingDate,
  formatMeetingTime,
} from "@/features/attendance/mark-display";
import {
  getThemePreference,
  initTheme,
  setThemePreference,
  useTheme,
} from "@/lib/theme";

afterEach(() => {
  localStorage.removeItem("beadle-theme");
  document.documentElement.classList.remove("dark", "no-transitions");
  document.documentElement.style.colorScheme = "";
  document
    .querySelectorAll('meta[name="theme-color"][data-test-meta]')
    .forEach((el) => el.remove());
  vi.restoreAllMocks();
});

describe("theme module", () => {
  it("defaults to system without writing localStorage and handles restricted storage", () => {
    initTheme();
    expect(localStorage.getItem("beadle-theme")).toBeNull();
    expect(getThemePreference()).toBe("system");

    vi.spyOn(Storage.prototype, "getItem").mockImplementationOnce(() => {
      throw new Error("Storage blocked");
    });
    expect(getThemePreference()).toBe("system");

    vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("Storage blocked");
    });
    expect(() => setThemePreference("dark")).not.toThrow();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("toggles .dark, meta theme-color, and updates useTheme without remounting", async () => {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = "#3461f5";
    meta.setAttribute("data-test-meta", "true");
    document.head.appendChild(meta);

    const onMount = vi.fn();

    function ThemeProbe() {
      const { preference, resolvedTheme, toggle } = useTheme();
      const [localCount, setLocalCount] = useState(0);
      useEffect(() => {
        onMount();
      }, []);
      return (
        <div>
          <p data-testid="theme-state">
            {preference}:{resolvedTheme}:{localCount}
          </p>
          <Button onClick={() => setLocalCount((c) => c + 1)}>Increment</Button>
          <Button onClick={toggle}>Toggle theme</Button>
        </div>
      );
    }

    initTheme();
    render(<ThemeProbe />);
    expect(onMount).toHaveBeenCalledTimes(1);
    expect(meta.getAttribute("content")).toBe("#f7f8fa");

    await userEvent.click(screen.getByRole("button", { name: "Increment" }));
    await userEvent.click(screen.getByRole("button", { name: "Toggle theme" }));

    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(meta.getAttribute("content")).toBe("#13151b");
    expect(localStorage.getItem("beadle-theme")).toBe("dark");
    expect(screen.getByTestId("theme-state")).toHaveTextContent("dark:dark:1");
    expect(onMount).toHaveBeenCalledTimes(1);
  });

  it("responds to system matchMedia changes only while preference is system", () => {
    let matches = false;
    const listeners = new Set<() => void>();
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockImplementation(() => ({
        get matches() {
          return matches;
        },
        addEventListener: (_: string, cb: () => void) => listeners.add(cb),
        removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
      })),
    );

    initTheme();
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    act(() => {
      matches = true;
      for (const cb of listeners) cb();
    });
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    setThemePreference("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });
});

describe("attendance mark display and date/time helpers", () => {
  it("formats YYYY-MM-DD and HH:MM strings without timezone shifts", () => {
    expect(formatMeetingDate("2026-11-05")).toBe("Thu, Nov 5, 2026");
    expect(formatMeetingDate("2026-02-30")).toBe("2026-02-30");
    expect(formatMeetingDate("not-a-date")).toBe("not-a-date");

    expect(formatMeetingTime("09:00:00")).toBe("9:00 AM");
    expect(formatMeetingTime("13:30")).toBe("1:30 PM");
    expect(formatMeetingTime("00:05")).toBe("12:05 AM");
    expect(formatMeetingTime("25:00")).toBe("25:00");
  });

  it("preserves exact MarkBadge labels and AttendanceTotals semantics", () => {
    render(
      <div>
        <MarkBadge mark="P" />
        <MarkBadge mark="A" />
        <MarkBadge mark="L" />
        <MarkBadge mark="Unknown" />
        <MarkBadge mark="Cancelled" />
        <AttendanceTotals counts={{ P: 12, A: 2, L: 1 }} />
      </div>,
    );

    for (const label of ["Present", "Absent", "Late", "Unknown", "Cancelled"]) {
      expect(screen.getAllByText(label, { exact: true }).length).toBeGreaterThanOrEqual(1);
    }
    const totals = screen.getByLabelText("Attendance totals");
    expect(totals.querySelectorAll("dd")).toHaveLength(3);
  });
});

describe("foundation UI primitives", () => {
  it("renders ConnectionStatus when offline", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    render(<ConnectionStatus />);
    expect(
      screen.getByText("Offline. Sign-in and verification need a connection."),
    ).toBeInTheDocument();
  });

  it("renders shadcn/ui components and interactive dialogs/sheets/tabs", async () => {
    render(
      <div>
        <Alert variant="warning">
          <AlertTitle>Notice</AlertTitle>
          <AlertDescription>Check details</AlertDescription>
        </Alert>
        <Card>
          <CardHeader>
            <CardTitle>Roster</CardTitle>
            <CardDescription>24 students</CardDescription>
          </CardHeader>
          <CardContent>
            <Badge variant="brand">Synthetic</Badge>
            <Label htmlFor="name-input">Name</Label>
            <Input id="name-input" placeholder="Student name" />
            <Textarea aria-label="Reason" />
            <Checkbox aria-label="Confirm" />
            <Separator />
            <Skeleton className="h-4 w-24" />
          </CardContent>
          <CardFooter>
            <Button variant="secondary" size="sm">
              Secondary
            </Button>
          </CardFooter>
        </Card>
        <Tabs defaultValue="a">
          <TabsList>
            <TabsTrigger value="a">Tab A</TabsTrigger>
            <TabsTrigger value="b">Tab B</TabsTrigger>
          </TabsList>
          <TabsContent value="a">Panel A</TabsContent>
          <TabsContent value="b">Panel B</TabsContent>
        </Tabs>
        <ToggleGroup type="single" defaultValue="P" aria-label="Mark">
          <ToggleGroupItem value="P">P</ToggleGroupItem>
          <ToggleGroupItem value="A">A</ToggleGroupItem>
        </ToggleGroup>
        <Collapsible>
          <CollapsibleTrigger>More info</CollapsibleTrigger>
          <CollapsibleContent>Hidden details</CollapsibleContent>
        </Collapsible>
        <Sheet>
          <SheetTrigger>Open sheet</SheetTrigger>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Publish</SheetTitle>
              <SheetDescription>Review roster</SheetDescription>
            </SheetHeader>
          </SheetContent>
        </Sheet>
        <Dialog>
          <DialogTrigger>Open dialog</DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Dialog title</DialogTitle>
              <DialogDescription>Dialog body</DialogDescription>
            </DialogHeader>
          </DialogContent>
        </Dialog>
        <AlertDialog>
          <AlertDialogTrigger>Open confirm</AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel?</AlertDialogTitle>
              <AlertDialogDescription>Cannot undo</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep</AlertDialogCancel>
              <AlertDialogAction variant="destructive">Confirm</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <DropdownMenu>
          <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>Option 1</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>,
    );

    expect(screen.getByText("Panel A")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Tab B" }));
    expect(screen.getByText("Panel B")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Open sheet" }));
    expect(screen.getByRole("dialog", { name: "Publish" })).toBeInTheDocument();
  });
});
