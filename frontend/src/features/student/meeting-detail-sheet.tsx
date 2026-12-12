import { useState, type ReactNode } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  History,
  Mail,
  MessageCircle,
  Phone,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import {
  MarkBadge,
  formatMeetingDate,
} from "@/features/attendance/mark-display";
import { issueDetails, markLabels } from "@/features/attendance/model";
import {
  contactKindLabels,
  modalityLabels,
  type ContactKind,
} from "@/features/classes/model";
import { cn } from "@/lib/utils";
import {
  formatMeetingTimeRange,
  needsContactPrompt,
  resolveContactAction,
  studentStatusLabels,
  type StudentContactRow,
  type StudentMeetingEntry,
} from "./model";

function ContactIcon({ kind }: { kind: ContactKind }) {
  switch (kind) {
    case "facebook":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-4 shrink-0 fill-current"
        >
          <path d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.5V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 4v2.2H8v3h2.5V21h3Z" />
        </svg>
      );
    case "messenger":
      return <MessageCircle aria-hidden="true" className="size-4 shrink-0" />;
    case "mobile":
      return <Phone aria-hidden="true" className="size-4 shrink-0" />;
    case "email":
      return <Mail aria-hidden="true" className="size-4 shrink-0" />;
    case "other":
      return <Globe aria-hidden="true" className="size-4 shrink-0" />;
  }
}

const shortContactKindLabels: Record<ContactKind, string> = {
  facebook: contactKindLabels.facebook,
  messenger: contactKindLabels.messenger,
  mobile: "Phone",
  email: contactKindLabels.email,
  other: contactKindLabels.other,
};

function ContactRow({ contact }: { contact: StudentContactRow }) {
  const [copied, setCopied] = useState(false);
  const action = resolveContactAction(contact.kind, contact.value);
  const label = shortContactKindLabels[contact.kind];

  const rowClasses =
    "flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-inner)] border border-border bg-card px-3 py-2 text-left text-sm text-foreground select-none motion-safe:transition-[transform,background-color,border-color] motion-safe:duration-150 motion-safe:active:scale-[0.98] can-hover:hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

  if (action.type === "link") {
    return (
      <a
        href={action.href}
        {...(action.external
          ? { target: "_blank", rel: "noopener noreferrer" }
          : {})}
        className={rowClasses}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-secondary text-foreground">
            <ContactIcon kind={contact.kind} />
          </span>
          <span className="grid min-w-0">
            <span className="text-xs font-medium text-muted-foreground">
              {label}
            </span>
            <span className="truncate font-medium text-foreground">
              {contact.value}
            </span>
            {action.external && <span className="sr-only"> (opens in a new tab)</span>}
          </span>
        </span>
        <ExternalLink
          aria-hidden="true"
          className="size-3.5 shrink-0 text-muted-foreground"
        />
      </a>
    );
  }

  return (
    <button
      type="button"
      className={rowClasses}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(contact.value);
          setCopied(true);
          toast.success(`${label} copied`);
          window.setTimeout(() => setCopied(false), 2000);
        } catch {
          toast.info(`${label}: ${contact.value}`);
        }
      }}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-secondary text-foreground">
          <ContactIcon kind={contact.kind} />
        </span>
        <span className="grid min-w-0">
          <span className="text-xs font-medium text-muted-foreground">
            {label}
          </span>
          <span className="truncate font-medium text-foreground">
            {contact.value}
          </span>
        </span>
      </span>
      {copied ? (
        <Check aria-hidden="true" className="size-3.5 shrink-0 text-present" />
      ) : (
        <Copy
          aria-hidden="true"
          className="size-3.5 shrink-0 text-muted-foreground"
        />
      )}
    </button>
  );
}

function BeadleContactBox({
  classTitle,
  entry,
  contacts,
  legacyContact,
}: {
  classTitle: string;
  entry: StudentMeetingEntry;
  contacts: readonly StudentContactRow[];
  legacyContact: string | null;
}) {
  const [copied, setCopied] = useState(false);
  const [manualCopyOpen, setManualCopyOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  const details = issueDetails(
    classTitle,
    entry.meeting,
    studentStatusLabels[entry.status],
  );

  return (
    <div className="grid gap-2.5 rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/45 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="grid gap-0.5">
          <p className="text-xs font-semibold text-foreground">
            {entry.status === "A"
              ? "Send an excuse letter or report a mistake"
              : "Think this is wrong? Contact your beadle"}
          </p>
          {entry.status === "A" && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              Send excuse explanations or supporting documents privately
              through your beadle&apos;s contact below. Beadles++ stores only
              the Excused status tag on the Absent mark.
            </p>
          )}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Copy details"
          title="Copy details"
          className="h-11 shrink-0 gap-1.5 px-2.5 text-xs"
          onClick={async () => {
            try {
              if (!navigator.clipboard?.writeText) {
                throw new Error("Clipboard unavailable");
              }
              await navigator.clipboard.writeText(details);
              setCopied(true);
              setManualCopyOpen(false);
              setStatusMessage("Details copied.");
              toast.success("Details copied");
              window.setTimeout(() => setCopied(false), 2000);
            } catch {
              setManualCopyOpen(true);
              setStatusMessage(
                "Clipboard unavailable. Select and copy the details below.",
              );
            }
          }}
        >
          {copied ? (
            <Check aria-hidden="true" className="size-3.5 text-present" />
          ) : (
            <Copy aria-hidden="true" className="size-3.5" />
          )}
          <span>Copy details</span>
        </Button>
      </div>

      {contacts.length > 0 ? (
        <div className="grid gap-1.5">
          {contacts.map((contact, idx) => (
            <ContactRow
              key={`${contact.kind}-${contact.value}-${idx}`}
              contact={contact}
            />
          ))}
        </div>
      ) : legacyContact ? (
        <div className="rounded-[var(--radius-inner)] border border-border bg-card px-3 py-2.5 text-sm break-words text-foreground">
          {legacyContact}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          No beadle contact listed yet. Reach out through your class channel.
        </p>
      )}

      {manualCopyOpen && (
        <label className="grid gap-1 text-xs font-medium text-foreground">
          Meeting details
          <Textarea
            rows={5}
            readOnly
            value={details}
            className="text-base leading-relaxed [@media(pointer:fine)]:text-xs"
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}

      <p
        role="status"
        aria-live="polite"
        className={cn(
          "text-xs text-muted-foreground",
          !statusMessage && "sr-only",
        )}
      >
        {statusMessage}
      </p>
    </div>
  );
}

function SingleMeetingDetail({
  classTitle,
  entry,
  contacts,
  legacyContact,
}: {
  classTitle: string;
  entry: StudentMeetingEntry;
  contacts: readonly StudentContactRow[];
  legacyContact: string | null;
}) {
  const { meeting, status, corrections } = entry;
  const modalityLabel = meeting.modality
    ? modalityLabels[meeting.modality]
    : null;

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
          <span className="font-medium text-foreground">
            {formatMeetingTimeRange(meeting)}
          </span>
          {modalityLabel && (
            <Badge variant="secondary" className="font-medium">
              {modalityLabel}
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <MarkBadge mark={status} />
          {entry.excused && (
            <Badge variant="brand" className="text-xs">
              Excused
            </Badge>
          )}
        </div>
      </div>

      {entry.excused && (
        <div className="rounded-[var(--radius-inner)] border border-primary/25 bg-brand-tint/40 px-3 py-2 text-xs">
          <span className="font-semibold text-brand-text">
            Excused absence
          </span>
          <p className="mt-0.5 leading-relaxed text-muted-foreground">
            Explanations and supporting documents stay in private communication
            with your beadle and instructor.
          </p>
        </div>
      )}

      {meeting.state === "cancelled" && meeting.cancellation_reason && (
        <p className="rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/50 px-3 py-2 text-xs text-muted-foreground break-words">
          {meeting.cancellation_reason}
        </p>
      )}

      {corrections.length > 0 && (
        <div className="grid gap-1.5" aria-label="Correction history">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <History aria-hidden="true" className="size-3.5" />
            <span>Corrections</span>
          </p>
          <ol className="grid gap-1.5 border-l-2 border-border pl-2.5">
            {corrections.map((item) => (
              <li
                key={item.id}
                className="rounded-[var(--radius-sm)] bg-secondary/40 px-2.5 py-1.5 text-xs leading-relaxed break-words"
              >
                <span className="font-semibold text-foreground">
                  {markLabels[item.before_mark]} → {markLabels[item.after_mark]}
                </span>
                {" · "}
                <span>{item.reason}</span>
                <span className="block text-xs text-muted-foreground tabular-nums">
                  {new Date(item.changed_at).toLocaleString("en-PH", {
                    timeZone: "Asia/Manila",
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {needsContactPrompt(status) && (
        <BeadleContactBox
          classTitle={classTitle}
          entry={entry}
          contacts={contacts}
          legacyContact={legacyContact}
        />
      )}
    </div>
  );
}

export function MeetingEntriesCardContent({
  entries,
  classTitle,
  contacts,
  legacyContact,
}: {
  entries: readonly StudentMeetingEntry[];
  classTitle: string;
  contacts: readonly StudentContactRow[];
  legacyContact: string | null;
}) {
  return (
    <div className="grid gap-3.5">
      {entries.map((entry, idx) => (
        <div
          key={entry.meeting.id}
          className={cn(idx > 0 && "border-t border-border-subtle pt-3.5")}
        >
          <SingleMeetingDetail
            classTitle={classTitle}
            entry={entry}
            contacts={contacts}
            legacyContact={legacyContact}
          />
        </div>
      ))}
    </div>
  );
}

export function DesktopDetailPopover({
  open,
  onOpenChange,
  dateKey,
  entries,
  classTitle,
  contacts,
  legacyContact,
  align = "center",
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dateKey: string;
  entries: readonly StudentMeetingEntry[];
  classTitle: string;
  contacts: readonly StudentContactRow[];
  legacyContact: string | null;
  align?: "start" | "center" | "end" | undefined;
  children: ReactNode;
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        align={align}
        sideOffset={8}
        collisionPadding={16}
        className="w-[min(23.5rem,calc(100vw-2rem))] max-h-[min(32rem,80dvh)] overflow-y-auto overscroll-contain rounded-[var(--radius-outer)] border border-border bg-surface-overlay p-4 text-foreground shadow-modal"
      >
        <div className="grid gap-3">
          <div className="flex items-start justify-between gap-2">
            <h3 className="pt-2 text-sm font-semibold tracking-tight tabular-nums">
              {formatMeetingDate(dateKey)}
            </h3>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close meeting details"
              className="-mt-1 -mr-1.5 text-muted-foreground"
              onClick={() => onOpenChange(false)}
            >
              <X aria-hidden="true" className="size-4" />
            </Button>
          </div>
          <MeetingEntriesCardContent
            entries={entries}
            classTitle={classTitle}
            contacts={contacts}
            legacyContact={legacyContact}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function MobileDetailDrawer({
  open,
  onOpenChange,
  dateKey,
  entries,
  classTitle,
  contacts,
  legacyContact,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dateKey: string | null;
  entries: readonly StudentMeetingEntry[];
  classTitle: string;
  contacts: readonly StudentContactRow[];
  legacyContact: string | null;
}) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[85dvh] rounded-t-[var(--radius-outer)] border-t border-border bg-surface-overlay text-foreground">
        <div className="flex items-center justify-between gap-2 px-4 pt-2 pb-1">
          <DrawerHeader className="p-0 text-left">
            <DrawerTitle className="text-base font-semibold tracking-tight tabular-nums">
              {dateKey ? formatMeetingDate(dateKey) : "Meeting details"}
            </DrawerTitle>
            <DrawerDescription className="sr-only">
              {classTitle} attendance record and beadle contact options
            </DrawerDescription>
          </DrawerHeader>
          <DrawerClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close meeting details"
              className="-mr-1.5 text-muted-foreground"
            >
              <X aria-hidden="true" className="size-5" />
            </Button>
          </DrawerClose>
        </div>

        <div className="overflow-y-auto overscroll-contain px-4 pt-2 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
          {dateKey && entries.length > 0 && (
            <MeetingEntriesCardContent
              entries={entries}
              classTitle={classTitle}
              contacts={contacts}
              legacyContact={legacyContact}
            />
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
