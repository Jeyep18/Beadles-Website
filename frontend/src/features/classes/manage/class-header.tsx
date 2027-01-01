import { Link } from "@tanstack/react-router";
import { Archive, CalendarPlus, MoreHorizontal, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type {
  ClassRecord,
  ClassesGateway,
  Invite,
  SchedulePattern,
} from "@/features/classes/gateway";
import { formatCalendarDate, formatPattern } from "@/features/classes/model";
import { classSubtitle } from "./class-view-rules";
import { ShareInvitePopover } from "./share-invite-popover";

export function ClassHeader({
  gateway,
  userId,
  cls,
  patterns,
  invites,
  archived,
  onTakeAttendance,
  onArchive,
}: {
  gateway: ClassesGateway;
  userId: string;
  cls: ClassRecord;
  patterns: SchedulePattern[];
  invites: Invite[];
  archived: boolean;
  onTakeAttendance: () => void;
  onArchive: () => void;
}) {
  return (
    <header className="beadle-card grid min-w-0 gap-4">
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="grid min-w-0 gap-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h1 className="min-w-0 text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-3xl">
              {cls.title}
            </h1>
            {cls.record_kind === "synthetic_beta" && (
              <Badge variant="secondary">Beta practice</Badge>
            )}
            {archived && <Badge variant="outline">Archived</Badge>}
          </div>
          <p className="min-w-0 text-sm text-muted-foreground [overflow-wrap:anywhere]">
            {classSubtitle(cls)}
          </p>
          {patterns.length > 0 && (
            <div
              className="flex min-w-0 flex-wrap items-center gap-1.5 pt-1"
              aria-label="Class schedule"
            >
              {patterns.map((pattern) => (
                <Badge
                  key={pattern.id}
                  variant="secondary"
                  className="font-medium tabular-nums"
                >
                  {formatPattern(pattern)}
                </Badge>
              ))}
            </div>
          )}
          {cls.delete_after && (
            <p className="min-w-0 text-xs text-muted-foreground tabular-nums [overflow-wrap:anywhere]">
              Scheduled deletion: {formatCalendarDate(cls.delete_after)} (Manila
              time)
            </p>
          )}
        </div>

        <div className="flex min-w-0 items-center justify-end gap-1.5 sm:shrink-0">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                asChild
                aria-label="Edit class"
              >
                <Link to="/classes/$classId/edit" params={{ classId: cls.id }}>
                  <Pencil aria-hidden="true" className="size-4" />
                </Link>
              </Button>
            </TooltipTrigger>
            <TooltipContent sideOffset={6}>Edit class</TooltipContent>
          </Tooltip>

          <ShareInvitePopover
            gateway={gateway}
            userId={userId}
            classId={cls.id}
            invites={invites}
            disabled={archived}
          />

          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="More class actions"
                  >
                    <MoreHorizontal aria-hidden="true" className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent sideOffset={6}>More actions</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                variant="destructive"
                disabled={archived}
                onSelect={onArchive}
              >
                <Archive aria-hidden="true" className="size-4" />
                {archived ? "Class archived" : "Archive class"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="pointer-events-none fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 sm:pointer-events-auto sm:static sm:z-auto">
            <Button
              type="button"
              disabled={archived}
              onClick={onTakeAttendance}
              className="pointer-events-auto h-12 w-full px-5 shadow-modal sm:h-11 sm:w-auto sm:px-4 sm:shadow-none"
            >
              <CalendarPlus aria-hidden="true" className="size-4 shrink-0" />
              <span>Take attendance</span>
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
