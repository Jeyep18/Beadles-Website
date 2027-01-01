import { ShieldAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CreateClassBlockedCard,
  ResponsibilityAcknowledgment,
  type ClassAccessSummary,
} from "../access";
import type { ClassesGateway, WorkspaceData } from "../gateway";

export function CreateClassLoadingState() {
  return (
    <section
      className="mx-auto grid w-full max-w-2xl min-w-0 gap-5"
      aria-busy="true"
    >
      <Skeleton className="h-11 w-56" />
      <Skeleton className="h-2 w-full rounded-full" />
      <Skeleton className="h-[380px] w-full rounded-[var(--radius-outer)]" />
      <p role="status" className="sr-only">
        Loading class setup…
      </p>
    </section>
  );
}

export function CreateClassLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <Alert
      variant="destructive"
      role="alert"
      className="mx-auto grid max-w-2xl gap-3 p-5 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">
            Class setup unavailable
          </h1>
          <AlertDescription>
            Check your connection and try again.
          </AlertDescription>
        </div>
      </div>
      <div>
        <Button type="button" onClick={onRetry}>
          Retry
        </Button>
      </div>
    </Alert>
  );
}

export function CreateClassBlockedState({
  gateway,
  userId,
  managerAccess,
  access,
  refreshError,
  keepBlockedForSlotRequest,
  onRetryRefresh,
  onBack,
  onKeepSlotRequestMountedChange,
}: {
  gateway: ClassesGateway;
  userId: string;
  managerAccess: WorkspaceData["managerAccess"];
  access: ClassAccessSummary;
  refreshError: boolean;
  keepBlockedForSlotRequest: boolean;
  onRetryRefresh: () => void;
  onBack: () => void;
  onKeepSlotRequestMountedChange: (keepMounted: boolean) => void;
}) {
  if (
    access.state === "needs-acknowledgment" &&
    !keepBlockedForSlotRequest
  ) {
    const mode =
      managerAccess?.status !== "active"
        ? "first-time-new"
        : managerAccess.responsibilityVersion === null
          ? "first-time-existing"
          : "updated";
    return (
      <ResponsibilityAcknowledgment
        gateway={gateway}
        userId={userId}
        mode={mode}
        refreshError={refreshError}
        onRetryRefresh={onRetryRefresh}
        onBack={onBack}
      />
    );
  }
  return (
    <CreateClassBlockedCard
      access={access}
      keepSlotRequestMounted={keepBlockedForSlotRequest}
      onKeepSlotRequestMountedChange={onKeepSlotRequestMountedChange}
    />
  );
}
