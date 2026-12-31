import { Link } from "@tanstack/react-router";
import { Info, PauseCircle, ShieldAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { APPLY_PATH } from "@/features/apply/apply-intent";
import { getPrivacyContact } from "../model";
import { AtLimitPanel } from "./at-limit-panel";
import type { ClassAccessSummary } from "./create-class-state";

export function SupportContactInline() {
  const contact = getPrivacyContact();
  if (contact.isEmail) {
    return (
      <a
        href={`mailto:${contact.value}`}
        className="font-medium text-brand-text underline [overflow-wrap:anywhere]"
      >
        {contact.value}
      </a>
    );
  }
  return (
    <span className="font-medium text-foreground [overflow-wrap:anywhere]">
      {contact.value}
    </span>
  );
}

export function SuspendedAccessNotice() {
  return (
    <Alert
      role="status"
      className="grid min-w-0 gap-1 border-border bg-secondary/45"
    >
      <AlertTitle className="mb-0 text-sm font-semibold text-foreground">
        Class management is currently unavailable for this account
      </AlertTitle>
      <AlertDescription className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
        You can still view classes you are enrolled in as a student. For
        questions about your account, contact <SupportContactInline />.
      </AlertDescription>
    </Alert>
  );
}

export function CreationPausedNotice({
  isActiveManager,
}: {
  isActiveManager: boolean;
}) {
  return (
    <Alert
      role="status"
      className="grid min-w-0 gap-1 border-primary/25 bg-brand-tint/35"
    >
      <AlertTitle className="mb-0 text-sm font-semibold text-foreground">
        New classes are temporarily paused
      </AlertTitle>
      <AlertDescription className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
        {isActiveManager
          ? "You can still manage your existing classes and view enrolled classes."
          : "You can still join classes as a student and check back later to create a class."}
      </AlertDescription>
    </Alert>
  );
}

export function CreateClassBlockedCard({
  access,
}: {
  access: ClassAccessSummary;
}) {
  if (access.state === "at-limit") {
    return (
      <AtLimitPanel
        usedSlots={access.usedSlots}
        classAllowance={access.classAllowance}
        variant="page"
      />
    );
  }

  if (access.state === "suspended") {
    return (
      <section className="mx-auto grid w-full max-w-xl min-w-0 gap-4">
        <Card className="min-w-0">
          <CardHeader className="gap-2">
            <Info
              aria-hidden="true"
              className="size-5 shrink-0 text-muted-foreground"
            />
            <CardTitle className="text-xl">
              <h1>Class management is unavailable</h1>
            </CardTitle>
            <CardDescription className="text-sm leading-relaxed">
              This account cannot create or manage classes right now. You can
              still view classes you are enrolled in as a student.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            For questions about your account, contact <SupportContactInline />.
          </CardContent>
          <CardFooter>
            <Button asChild>
              <Link to="/classes">Back to classes</Link>
            </Button>
          </CardFooter>
        </Card>
      </section>
    );
  }

  if (access.state === "creation-paused") {
    return (
      <section className="mx-auto grid w-full max-w-xl min-w-0 gap-4">
        <Card className="min-w-0">
          <CardHeader className="gap-2">
            <PauseCircle
              aria-hidden="true"
              className="size-5 shrink-0 text-brand-text"
            />
            <CardTitle className="text-xl">
              <h1>New classes are paused</h1>
            </CardTitle>
            <CardDescription className="text-sm leading-relaxed">
              {access.isActiveManager
                ? "Creating new classes is temporarily paused. You can still manage your existing classes."
                : "Creating new classes is temporarily paused right now. You can still join a class as a student."}
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <Button asChild>
              <Link to="/classes">Back to classes</Link>
            </Button>
          </CardFooter>
        </Card>
      </section>
    );
  }

  if (access.state === "access-paused") {
    return (
      <section className="mx-auto grid w-full max-w-xl min-w-0 gap-4">
        <Card className="min-w-0">
          <CardHeader className="gap-2">
            <PauseCircle
              aria-hidden="true"
              className="size-5 shrink-0 text-brand-text"
            />
            <CardTitle className="text-xl">
              <h1>Beadle access is paused</h1>
            </CardTitle>
            <CardDescription className="text-sm leading-relaxed">
              Class management and new classes are temporarily paused. Student
              classes and published attendance remain available.
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <Button asChild>
              <Link to="/classes">Back to classes</Link>
            </Button>
          </CardFooter>
        </Card>
      </section>
    );
  }

  return (
    <section className="mx-auto grid w-full max-w-xl min-w-0 gap-4">
      <Card className="min-w-0">
        <CardHeader className="gap-2">
          <ShieldAlert
            aria-hidden="true"
            className="size-5 shrink-0 text-brand-text"
          />
          <CardTitle className="text-xl">
            <h1>Beadle access required</h1>
          </CardTitle>
          <CardDescription className="text-sm leading-relaxed">
            Only approved beadle accounts can create and manage classes while
            self-service activation is closed.
          </CardDescription>
        </CardHeader>
        <CardFooter className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to={APPLY_PATH}>Request beadle access</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/classes">Back to classes</Link>
          </Button>
        </CardFooter>
      </Card>
    </section>
  );
}
