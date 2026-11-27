import { useState } from "react";
import { Check, UserPlus, X } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type {
  ClassesGateway,
  Enrollment,
  JoinRequest,
} from "@/features/classes/gateway";
import { useClassCommand } from "@/features/classes/use-command";

function normalizeTokens(value: string): string[] {
  return value
    .normalize("NFC")
    .toLocaleLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function bestMatchingStudentId(
  requestedName: string,
  candidates: readonly Enrollment[],
): string {
  if (candidates.length === 0) return "";
  const reqNorm = requestedName.normalize("NFC").toLocaleLowerCase().trim();
  const reqTokens = normalizeTokens(requestedName);
  const reqTokenSet = new Set(reqTokens);

  let bestId = "";
  let bestScore = 0;

  for (const candidate of candidates) {
    const candNorm = candidate.roster_name
      .normalize("NFC")
      .toLocaleLowerCase()
      .trim();
    if (candNorm === reqNorm) return candidate.id;

    const candTokens = normalizeTokens(candidate.roster_name);
    let score = 0;
    for (const token of candTokens) {
      if (reqTokenSet.has(token)) {
        score += 3;
      } else if (
        token.length >= 3 &&
        reqTokens.some((rt) => rt.startsWith(token) || token.startsWith(rt))
      ) {
        score += 1;
      }
    }
    // Bonus when surname (first token of "Surname, Given") matches
    if (candTokens[0] && reqTokenSet.has(candTokens[0])) {
      score += 2;
    }

    if (score > bestScore) {
      bestScore = score;
      bestId = candidate.id;
    }
  }

  return bestScore > 0 ? bestId : "";
}

export function JoinRequestsSection({
  gateway,
  userId,
  requests,
  students,
  disabled = false,
}: {
  gateway: ClassesGateway;
  userId: string;
  requests: JoinRequest[];
  students: Enrollment[];
  disabled?: boolean;
}) {
  return (
    <section
      aria-label="Join requests"
      className="beadle-card grid gap-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UserPlus
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
          <h2 className="text-base font-semibold tracking-tight">
            Join requests
          </h2>
          {requests.length > 0 && (
            <Badge variant="brand" className="tabular-nums">
              {requests.length}
            </Badge>
          )}
        </div>
      </div>

      {requests.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No pending join requests.
        </p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {requests.map((request) => (
            <JoinRequestRow
              key={`${request.id}-${request.revision}`}
              gateway={gateway}
              userId={userId}
              request={request}
              students={students}
              disabled={disabled}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function JoinRequestRow({
  gateway,
  userId,
  request,
  students,
  disabled,
}: {
  gateway: ClassesGateway;
  userId: string;
  request: JoinRequest;
  students: Enrollment[];
  disabled: boolean;
}) {
  const candidates = students.filter(
    (student) =>
      !student.linked_user_id || student.linked_user_id === request.user_id,
  );
  const [selectedId, setSelectedId] = useState(() =>
    bestMatchingStudentId(request.roster_name, candidates),
  );
  const action = useClassCommand(gateway, userId);

  const effectiveSelectedId = candidates.some((c) => c.id === selectedId)
    ? selectedId
    : "";

  async function decide(decision: "approved" | "denied") {
    if (disabled || action.busy) return;
    if (decision === "approved" && !effectiveSelectedId) return;
    await action.run("review_join", {
      request_id: request.id,
      enrollment_id: decision === "approved" ? effectiveSelectedId : null,
      decision,
      revision: request.revision,
    });
  }

  return (
    <li className="grid gap-2.5 py-3 first:pt-1 last:pb-1">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground [overflow-wrap:anywhere]">
            {request.roster_name}
          </p>
          <p className="text-xs text-muted-foreground">
            Match with a student on the class list
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <Select
            value={effectiveSelectedId}
            onValueChange={setSelectedId}
            disabled={disabled || action.busy || candidates.length === 0}
          >
            <SelectTrigger
              aria-label={`Match student for ${request.roster_name}`}
              className="min-h-11 w-full min-w-0 rounded-[var(--radius-inner)] bg-card sm:w-56"
            >
              <SelectValue
                placeholder={
                  candidates.length === 0
                    ? "No unlinked students"
                    : "Choose student…"
                }
              />
            </SelectTrigger>
            <SelectContent position="popper">
              {candidates.map((student) => (
                <SelectItem key={student.id} value={student.id}>
                  {student.roster_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex items-center gap-1.5">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="icon"
                  variant="outline"
                  className="border-present/35 bg-present-surface text-present can-hover:hover:bg-present can-hover:hover:text-present-ink"
                  disabled={disabled || action.busy || !effectiveSelectedId}
                  aria-label={`Approve join request for ${request.roster_name}`}
                  onClick={() => void decide("approved")}
                >
                  <Check aria-hidden="true" className="size-4 stroke-[2.5]" />
                </Button>
              </TooltipTrigger>
              <TooltipContent sideOffset={6}>Approve</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="icon"
                  variant="outline"
                  className="border-absent/30 bg-absent-surface text-absent can-hover:hover:bg-absent can-hover:hover:text-absent-ink"
                  disabled={disabled || action.busy}
                  aria-label={`Deny join request for ${request.roster_name}`}
                  onClick={() => void decide("denied")}
                >
                  <X aria-hidden="true" className="size-4 stroke-[2.5]" />
                </Button>
              </TooltipTrigger>
              <TooltipContent sideOffset={6}>Deny</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </div>

      {action.message && !action.message.startsWith("Saved.") && (
        <Alert variant="destructive" role="alert" className="py-2 text-xs">
          {action.message}
        </Alert>
      )}
    </li>
  );
}
