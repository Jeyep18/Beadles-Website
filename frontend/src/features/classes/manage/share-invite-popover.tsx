import { useEffect, useId, useRef, useState } from "react";
import { Check, Copy, Link2, RefreshCw, Share2, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { ClassesGateway, Invite } from "@/features/classes/gateway";
import { createInviteToken } from "@/features/classes/policy";
import { useClassCommand } from "@/features/classes/use-command";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 unambiguous chars
const DEFAULT_EXPIRES_HOURS = 168; // 7 days

function createShortCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (byte) => CODE_ALPHABET[byte & 31]).join("");
}

function formatShortCode(code: string): string {
  return `${code.slice(0, 3)}-${code.slice(3)}`;
}

function formatExpiry(iso: string): string {
  return new Date(iso).toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

interface GeneratedInvite {
  id: string | null;
  token: string;
  code: string;
  expiresAt: string | null;
}

export function ShareInvitePopover({
  gateway,
  userId,
  classId,
  invites,
  disabled = false,
}: {
  gateway: ClassesGateway;
  userId: string;
  classId: string;
  invites: Invite[];
  disabled?: boolean;
}) {
  const action = useClassCommand(gateway, userId);
  const [open, setOpen] = useState(false);
  const [generated, setGenerated] = useState<GeneratedInvite | null>(null);
  const [copied, setCopied] = useState(false);
  const [manualFallback, setManualFallback] = useState(false);
  const [now] = useState(() => Date.now());
  const pendingDraft = useRef<{ token: string; code: string } | null>(null);
  const copyTimer = useRef<number | undefined>(undefined);
  const fallbackInputRef = useRef<HTMLInputElement>(null);
  const linkInputId = useId();

  useEffect(() => {
    return () => {
      window.clearTimeout(copyTimer.current);
    };
  }, []);

  const activeInvites = invites
    .filter((inv) => !inv.revoked_at && Date.parse(inv.expires_at) > now)
    .sort((a, b) => Date.parse(b.expires_at) - Date.parse(a.expires_at));

  const latestActive = activeInvites[0] ?? null;

  // Keep local generated invite only while it has not been revoked in server data
  const visibleGenerated =
    generated &&
    (!generated.id ||
      !invites.some((inv) => inv.id === generated.id && inv.revoked_at))
      ? generated
      : null;

  const inviteUrl = visibleGenerated
    ? `${window.location.origin}/#join=${visibleGenerated.token}`
    : null;

  const revocableInviteId = visibleGenerated?.id ?? latestActive?.id ?? null;

  async function generateInvite() {
    if (disabled || action.busy) return;
    const draft = pendingDraft.current ?? {
      token: createInviteToken(),
      code: createShortCode(),
    };
    pendingDraft.current = draft;
    setManualFallback(false);
    setCopied(false);

    const result = await action.run("create_invite", {
      class_id: classId,
      token: draft.token,
      expires_hours: DEFAULT_EXPIRES_HOURS,
      code: draft.code,
    });

    if (result) {
      pendingDraft.current = null;
      setGenerated({
        id: result.id ?? null,
        token: draft.token,
        code: draft.code,
        expiresAt: result.expires_at ?? null,
      });
    }
  }

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (
      nextOpen &&
      !disabled &&
      !visibleGenerated &&
      !latestActive &&
      !action.busy
    ) {
      void generateInvite();
    }
  }

  async function handleCopyLink() {
    if (!inviteUrl) return;
    if (!navigator.clipboard) {
      setManualFallback(true);
      window.setTimeout(() => fallbackInputRef.current?.select(), 0);
      return;
    }
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setManualFallback(false);
      setCopied(true);
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setManualFallback(true);
      window.setTimeout(() => fallbackInputRef.current?.select(), 0);
    }
  }

  async function handleRevoke() {
    if (!revocableInviteId || action.busy) return;
    const result = await action.run("revoke_invite", {
      invite_id: revocableInviteId,
    });
    if (result) {
      setGenerated(null);
      setCopied(false);
      setManualFallback(false);
    }
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              disabled={disabled}
              aria-label="Share class"
            >
              <Share2 aria-hidden="true" className="size-4" />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent sideOffset={6}>Share class</TooltipContent>
      </Tooltip>

      <PopoverContent
        align="center"
        collisionPadding={16}
        sideOffset={8}
        className="w-[min(22rem,calc(100vw-2rem))] rounded-[var(--radius-outer)] border-border bg-surface-overlay p-4 shadow-modal"
      >
        <div className="grid gap-3.5">
          <PopoverHeader>
            <PopoverTitle className="flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground">
              <Link2 aria-hidden="true" className="size-4 text-primary" />
              Share class access
            </PopoverTitle>
            <PopoverDescription className="text-xs leading-relaxed">
              Share privately with classmates. Each request still requires your
              approval.
            </PopoverDescription>
          </PopoverHeader>

          {visibleGenerated && inviteUrl ? (
            <div className="grid gap-3">
              <div className="flex items-center justify-between gap-3 rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/55 px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    Class code
                  </p>
                  <p className="font-mono text-lg font-semibold tracking-widest text-foreground tabular-nums select-all">
                    {formatShortCode(visibleGenerated.code)}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {visibleGenerated.expiresAt
                    ? `Expires ${formatExpiry(visibleGenerated.expiresAt)}`
                    : "7 days"}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  className="flex-1"
                  onClick={() => void handleCopyLink()}
                >
                  {copied ? (
                    <Check aria-hidden="true" className="size-4" />
                  ) : (
                    <Copy aria-hidden="true" className="size-4" />
                  )}
                  {copied ? "Link copied" : "Copy link"}
                </Button>
              </div>
              <span role="status" className="sr-only">
                {copied ? "Invite link copied to clipboard." : ""}
              </span>

              {manualFallback && (
                <div className="grid gap-1.5">
                  <label
                    htmlFor={linkInputId}
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Automatic copy unavailable. Select and copy the link below:
                  </label>
                  <Input
                    ref={fallbackInputRef}
                    id={linkInputId}
                    readOnly
                    value={inviteUrl}
                    className="font-mono text-base [@media(pointer:fine)]:text-xs"
                    onFocus={(event) => event.currentTarget.select()}
                  />
                </div>
              )}

              <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-2.5">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={action.busy}
                  onClick={() => void generateInvite()}
                >
                  <RefreshCw aria-hidden="true" className="size-3.5" />
                  New link
                </Button>
                {revocableInviteId && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-absent can-hover:hover:bg-absent-surface can-hover:hover:text-absent"
                    disabled={action.busy}
                    onClick={() => void handleRevoke()}
                  >
                    <Trash2 aria-hidden="true" className="size-3.5" />
                    Revoke link
                  </Button>
                )}
              </div>
            </div>
          ) : latestActive ? (
            <div className="grid gap-3">
              <div className="rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/45 px-3.5 py-2.5 text-xs text-muted-foreground">
                <p className="font-medium text-foreground">
                  An invite link is currently active
                </p>
                <p className="mt-0.5 tabular-nums">
                  Expires {formatExpiry(latestActive.expires_at)} (Manila time).
                  Generate a new link to copy a fresh URL and code.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  className="flex-1"
                  disabled={action.busy}
                  onClick={() => void generateInvite()}
                >
                  {action.saving ? "Generating…" : "Generate new link"}
                </Button>
                <Button
                  variant="outline"
                  className="text-absent can-hover:hover:bg-absent-surface can-hover:hover:text-absent"
                  disabled={action.busy}
                  onClick={() => void handleRevoke()}
                >
                  Revoke link
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid gap-3">
              <p className="text-sm text-muted-foreground">
                {action.saving
                  ? "Creating invite link and class code…"
                  : "No active invite link yet."}
              </p>
              {!action.saving && (
                <Button disabled={action.busy} onClick={() => void generateInvite()}>
                  Generate invite link
                </Button>
              )}
            </div>
          )}

          {action.message &&
            !action.message.startsWith("Saved.") && (
              <Alert variant="destructive" role="alert" className="py-2.5 text-xs">
                {action.message}
              </Alert>
            )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
