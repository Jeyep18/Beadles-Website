import {
  useContext,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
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
} from "@/components/ui/card";
import { APPLY_PATH } from "@/features/apply/apply-intent";
import { AuthContext } from "@/features/auth/context";
import { useDemo } from "@/features/demo/demo-context";
import { ClassesContext } from "../context";
import type { ClassesGateway } from "../gateway";
import { getPrivacyContact } from "../model";
import { useClassesData } from "../queries";
import { AtLimitPanel } from "./at-limit-panel";
import { ClassSlotRequestSection } from "./class-slot-request";
import { canRequestMoreClassSlots } from "./slot-request-state";
import type { ClassAccessSummary } from "./create-class-state";

const noAuthSubscription = () => () => {};
const noAuthState = () => null;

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

export function SuspendedAccessCard({
  headingLevel = "h1",
  backLabel = "Back to classes",
  onBackClick,
  secondaryAction,
}: {
  headingLevel?: "h1" | "h2";
  backLabel?: string;
  onBackClick?: () => void;
  secondaryAction?: ReactNode;
}) {
  const Heading = headingLevel === "h2" ? "h2" : "h1";
  return (
    <Card className="min-w-0">
      <CardHeader className="gap-2">
        <Info
          aria-hidden="true"
          className="size-5 shrink-0 text-muted-foreground"
        />
        <Heading className="text-xl leading-snug font-semibold tracking-tight text-foreground sm:text-2xl">
          Class management is unavailable
        </Heading>
        <CardDescription className="text-sm leading-relaxed">
          This account cannot create or manage classes right now. You can still
          view classes you are enrolled in as a student.
        </CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        For questions about your account, contact <SupportContactInline />.
      </CardContent>
      <CardFooter className="flex flex-wrap items-center justify-between gap-2">
        <Button asChild>
          <Link to="/classes" onClick={onBackClick}>
            {backLabel}
          </Link>
        </Button>
        {secondaryAction}
      </CardFooter>
    </Card>
  );
}

export function CreationPausedCard({
  isActiveManager,
  headingLevel = "h1",
  backLabel = "Back to classes",
  onBackClick,
  secondaryAction,
}: {
  isActiveManager: boolean;
  headingLevel?: "h1" | "h2";
  backLabel?: string;
  onBackClick?: () => void;
  secondaryAction?: ReactNode;
}) {
  const Heading = headingLevel === "h2" ? "h2" : "h1";
  return (
    <Card className="min-w-0">
      <CardHeader className="gap-2">
        <PauseCircle
          aria-hidden="true"
          className="size-5 shrink-0 text-brand-text"
        />
        <Heading className="text-xl leading-snug font-semibold tracking-tight text-foreground sm:text-2xl">
          New classes are paused
        </Heading>
        <CardDescription className="text-sm leading-relaxed">
          {isActiveManager
            ? "Creating new classes is temporarily paused. You can still manage your existing classes."
            : "Creating new classes is temporarily paused right now. You can still join a class as a student."}
        </CardDescription>
      </CardHeader>
      <CardFooter className="flex flex-wrap items-center justify-between gap-2">
        <Button asChild>
          <Link to="/classes" onClick={onBackClick}>
            {backLabel}
          </Link>
        </Button>
        {secondaryAction}
      </CardFooter>
    </Card>
  );
}

function CreateClassAtLimitWithRequest({
  access,
  gateway,
  userId,
  onKeepMountedChange,
}: {
  access: ClassAccessSummary;
  gateway: ClassesGateway;
  userId: string;
  onKeepMountedChange: (keepMounted: boolean) => void;
}) {
  const { data } = useClassesData(userId);
  const capacityRequests = data?.capacityRequests;
  const hasRequestUi = capacityRequests !== undefined;

  return (
    <AtLimitPanel
      usedSlots={access.usedSlots}
      classAllowance={access.classAllowance}
      variant="page"
      hasPrimaryRequestAction={canRequestMoreClassSlots({
        usedSlots: access.usedSlots,
        classAllowance: access.classAllowance,
        capacityRequests,
        capacityRequestsOpen: access.capacityRequestsOpen,
      })}
      requestAction={
        hasRequestUi ? (
          <ClassSlotRequestSection
            gateway={gateway}
            userId={userId}
            usedSlots={access.usedSlots}
            classAllowance={access.classAllowance}
            capacityRequests={capacityRequests}
            capacityRequestsOpen={access.capacityRequestsOpen}
            onKeepMountedChange={onKeepMountedChange}
          />
        ) : undefined
      }
    />
  );
}

export function CreateClassBlockedCard({
  access,
  keepSlotRequestMounted,
  onKeepSlotRequestMountedChange,
}: {
  access: ClassAccessSummary;
  keepSlotRequestMounted?: boolean;
  onKeepSlotRequestMountedChange?: (keepMounted: boolean) => void;
}) {
  const authController = useContext(AuthContext);
  const authState = useSyncExternalStore(
    authController?.subscribe ?? noAuthSubscription,
    authController?.getSnapshot ?? noAuthState,
  );
  const gateway = useContext(ClassesContext);
  const demo = useDemo();
  const [localKeepMounted, setLocalKeepMounted] = useState(false);
  const isKeepMounted = keepSlotRequestMounted ?? localKeepMounted;
  const handleKeepMountedChange =
    onKeepSlotRequestMountedChange ?? setLocalKeepMounted;

  if (access.state === "suspended") {
    return (
      <section className="mx-auto grid w-full max-w-xl min-w-0 gap-4">
        <SuspendedAccessCard headingLevel="h1" />
      </section>
    );
  }

  if (access.state === "at-limit" || isKeepMounted) {
    if (!demo && gateway && authState?.status === "pending-access") {
      return (
        <CreateClassAtLimitWithRequest
          access={access}
          gateway={gateway}
          userId={authState.userId}
          onKeepMountedChange={handleKeepMountedChange}
        />
      );
    }
    return (
      <AtLimitPanel
        usedSlots={access.usedSlots}
        classAllowance={access.classAllowance}
        variant="page"
      />
    );
  }

  if (access.state === "creation-paused") {
    return (
      <section className="mx-auto grid w-full max-w-xl min-w-0 gap-4">
        <CreationPausedCard
          isActiveManager={access.isActiveManager}
          headingLevel="h1"
        />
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
            <h1 className="text-xl leading-snug font-semibold tracking-tight text-foreground sm:text-2xl">
              Beadle access is paused
            </h1>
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
          <h1 className="text-xl leading-snug font-semibold tracking-tight text-foreground sm:text-2xl">
            Beadle access required
          </h1>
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
