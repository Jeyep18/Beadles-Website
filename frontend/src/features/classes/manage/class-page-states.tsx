import { Link } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function ManagerAccessClosedNotice() {
  return (
    <Alert
      role="status"
      className="grid min-w-0 gap-1 border-primary/25 bg-brand-tint/35"
    >
      <AlertTitle className="mb-0 text-sm font-semibold text-foreground">
        Beadle manager access is currently paused
      </AlertTitle>
      <AlertDescription className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
        Class management controls are temporarily paused. Student attendance
        history remains available.
      </AlertDescription>
    </Alert>
  );
}

export function ClassServiceUnavailableState() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1>Class service unavailable</h1>
        </CardTitle>
        <CardDescription>
          Check your configuration and reload the page.
        </CardDescription>
      </CardHeader>
    </Card>
  );
}

export function ClassLoadingState() {
  return (
    <section className="grid min-w-0 gap-4" aria-label="Loading class">
      <Card>
        <CardHeader>
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-64 max-w-full" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Skeleton className="h-11 w-40" />
          <Skeleton className="size-11" />
          <Skeleton className="size-11" />
          <Skeleton className="size-11" />
        </CardContent>
      </Card>
      <Skeleton className="h-12 w-full rounded-[var(--radius-inner)]" />
      <Card>
        <CardContent className="grid gap-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </CardContent>
      </Card>
    </section>
  );
}

export function ClassLoadErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <Alert
      variant="destructive"
      role="alert"
      className="grid min-w-0 gap-3 p-4 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <ShieldAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">
            Class unavailable
          </h1>
          <AlertDescription>
            Check your connection and retry loading this class.
          </AlertDescription>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={onRetry}>
          Retry
        </Button>
        <Button variant="outline" asChild>
          <Link to="/classes">Back to classes</Link>
        </Button>
      </div>
    </Alert>
  );
}

export function ClassNotFoundState() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">
          <h1>Class not found</h1>
        </CardTitle>
        <CardDescription>
          This class does not exist or you do not have access to it.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild>
          <Link to="/classes">Back to classes</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
