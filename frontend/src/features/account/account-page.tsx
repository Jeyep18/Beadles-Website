import { useContext, useEffect, useId, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowLeftRight,
  BookOpen,
  Check,
  Copy,
  Info,
  LogOut,
  Monitor,
  Moon,
  Plus,
  Shield,
  Sun,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";
import { useAuth } from "@/features/auth/context";
import { ClassesContext } from "@/features/classes/context";
import type { BeadleContact, ClassesGateway } from "@/features/classes/gateway";
import {
  type ContactKind,
  contactKindLabels,
} from "@/features/classes/model";
import { useClassesData } from "@/features/classes/queries";
import { useClassCommand } from "@/features/classes/use-command";
import { type ThemePreference, useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const MAX_CONTACTS = 5;

const CONTACT_KINDS: readonly ContactKind[] = [
  "facebook",
  "messenger",
  "mobile",
  "email",
  "other",
];

const THEME_OPTIONS: ReadonlyArray<{
  value: ThemePreference;
  label: string;
  icon: typeof Monitor;
}> = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

interface ContactDraftRow {
  localId: string;
  kind: ContactKind;
  value: string;
  visible: boolean;
}

function contactInputConfig(kind: ContactKind): {
  placeholder: string;
  type: "url" | "tel" | "email" | "text";
  inputMode: "url" | "tel" | "email" | "text";
} {
  switch (kind) {
    case "facebook":
      return {
        placeholder: "https://facebook.com/username",
        type: "url",
        inputMode: "url",
      };
    case "messenger":
      return {
        placeholder: "https://m.me/username",
        type: "url",
        inputMode: "url",
      };
    case "mobile":
      return {
        placeholder: "0917 123 4567",
        type: "tel",
        inputMode: "tel",
      };
    case "email":
      return {
        placeholder: "name@adnu.edu.ph",
        type: "email",
        inputMode: "email",
      };
    case "other":
      return {
        placeholder: "Group chat name or office hours",
        type: "text",
        inputMode: "text",
      };
  }
}

function normalizeContactValue(kind: ContactKind, raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (kind === "facebook" || kind === "messenger") {
    if (!/^https?:\/\//i.test(trimmed)) {
      return `https://${trimmed}`;
    }
  }
  return trimmed;
}

function validateContactRow(kind: ContactKind, raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return "Enter a contact detail or remove this row.";
  }
  if (trimmed.length > 200) {
    return "Keep contact details under 200 characters.";
  }
  switch (kind) {
    case "facebook": {
      const candidate = normalizeContactValue(kind, trimmed);
      try {
        const url = new URL(candidate);
        const host = url.hostname.toLowerCase();
        const validHost =
          host === "facebook.com" ||
          host.endsWith(".facebook.com") ||
          host === "fb.com" ||
          host.endsWith(".fb.com");
        if (!validHost || url.pathname.replace(/\//g, "").length === 0) {
          return "Enter a facebook.com profile link, such as https://facebook.com/username.";
        }
        return null;
      } catch {
        return "Enter a facebook.com profile link, such as https://facebook.com/username.";
      }
    }
    case "messenger": {
      const candidate = normalizeContactValue(kind, trimmed);
      try {
        const url = new URL(candidate);
        const host = url.hostname.toLowerCase();
        const validMessenger =
          host === "m.me" ||
          host === "www.m.me" ||
          ((host === "messenger.com" || host === "www.messenger.com") &&
            url.pathname.startsWith("/t/"));
        if (!validMessenger || url.pathname.replace(/\//g, "").length === 0) {
          return "Enter an m.me link, such as https://m.me/username.";
        }
        return null;
      } catch {
        return "Enter an m.me link, such as https://m.me/username.";
      }
    }
    case "mobile": {
      const digits = trimmed.replace(/[\s()-]/g, "");
      if (!/^(09\d{9}|\+639\d{9}|639\d{9})$/.test(digits)) {
        return "Enter a Philippine mobile number starting with 09 or +639.";
      }
      return null;
    }
    case "email": {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        return "Enter a valid email address, such as name@adnu.edu.ph.";
      }
      return null;
    }
    case "other":
      return null;
  }
}

function toDraftRows(contacts: readonly BeadleContact[]): ContactDraftRow[] {
  return [...contacts]
    .sort((a, b) => a.position - b.position)
    .slice(0, MAX_CONTACTS)
    .map((item) => ({
      localId: item.id,
      kind: item.kind,
      value: item.value,
      visible: item.visible,
    }));
}

function ApprovedContactsCard({
  gateway,
  userId,
  savedContacts,
}: {
  gateway: ClassesGateway;
  userId: string;
  savedContacts: readonly BeadleContact[];
}) {
  const cmd = useClassCommand(gateway, userId);
  const [editedRows, setEditedRows] = useState<ContactDraftRow[] | null>(null);
  const [showValidation, setShowValidation] = useState(false);

  const rows = editedRows ?? toDraftRows(savedContacts);

  function updateRows(next: ContactDraftRow[]) {
    setEditedRows(next);
  }

  function handleAddRow() {
    if (rows.length >= MAX_CONTACTS) return;
    setShowValidation(false);
    updateRows([
      ...rows,
      {
        localId: crypto.randomUUID(),
        kind: "messenger",
        value: "",
        visible: true,
      },
    ]);
  }

  function handleRemoveRow(localId: string) {
    updateRows(rows.filter((row) => row.localId !== localId));
  }

  function handleChangeRow(
    localId: string,
    patch: Partial<Omit<ContactDraftRow, "localId">>,
  ) {
    updateRows(
      rows.map((row) => (row.localId === localId ? { ...row, ...patch } : row)),
    );
  }

  const rowErrors = rows.map((row) => validateContactRow(row.kind, row.value));
  const hasValidationErrors = rowErrors.some((err) => err !== null);

  async function handleSave() {
    setShowValidation(true);
    if (hasValidationErrors) return;

    const contactsPayload = rows.map((row) => ({
      kind: row.kind,
      value: normalizeContactValue(row.kind, row.value),
      visible: row.visible,
    }));

    const result = await cmd.run(
      "set_contacts",
      { contacts: contactsPayload },
      () => {
        toast.success("Approved contacts saved.");
      },
    );
    if (result) {
      setShowValidation(false);
      setEditedRows(null);
    }
  }

  return (
    <Card className="gap-4 py-5">
      <CardHeader className="gap-1">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base leading-snug font-semibold tracking-tight">
            Approved contacts
          </h2>
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {rows.length}/{MAX_CONTACTS}
          </span>
        </div>
        <CardDescription>
          Choose how linked students in your classes can contact you about
          attendance marks.
        </CardDescription>
      </CardHeader>

      <CardContent className="grid gap-4">
        {rows.length === 0 ? (
          <div className="rounded-[var(--radius-inner)] border border-border-subtle bg-background/60 px-3.5 py-3 text-sm text-muted-foreground">
            No contact channels saved yet. Add up to 5 channels and toggle which
            ones appear to students.
          </div>
        ) : (
          <ul className="grid gap-3" aria-label="Contact channels">
            {rows.map((row, index) => {
              const inputCfg = contactInputConfig(row.kind);
              const errorText = showValidation ? (rowErrors[index] ?? null) : null;
              const switchId = `contact-visible-${row.localId}`;
              const inputId = `contact-value-${row.localId}`;
              const errorId = `contact-error-${row.localId}`;

              return (
                <li
                  key={row.localId}
                  className="grid gap-2 rounded-[var(--radius-inner)] border border-border-subtle bg-background/60 p-3"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <Select
                      value={row.kind}
                      onValueChange={(value) =>
                        handleChangeRow(row.localId, {
                          kind: value as ContactKind,
                        })
                      }
                    >
                      <SelectTrigger
                        aria-label={`Contact ${index + 1} type`}
                        className="min-h-11 w-full bg-card data-[size=default]:h-11 sm:w-40"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CONTACT_KINDS.map((kind) => (
                          <SelectItem key={kind} value={kind}>
                            {contactKindLabels[kind]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <div className="min-w-0 flex-1">
                      <Label htmlFor={inputId} className="sr-only">
                        {contactKindLabels[row.kind]} details for contact{" "}
                        {index + 1}
                      </Label>
                      <Input
                        id={inputId}
                        type={inputCfg.type}
                        inputMode={inputCfg.inputMode}
                        placeholder={inputCfg.placeholder}
                        maxLength={200}
                        value={row.value}
                        aria-invalid={Boolean(errorText)}
                        aria-describedby={errorText ? errorId : undefined}
                        onChange={(event) =>
                          handleChangeRow(row.localId, {
                            value: event.target.value,
                          })
                        }
                        className="text-base [@media(pointer:fine)]:text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 pl-0.5">
                      <Switch
                        id={switchId}
                        checked={row.visible}
                        onCheckedChange={(checked) =>
                          handleChangeRow(row.localId, { visible: checked })
                        }
                        className="relative min-h-0 before:absolute before:-inset-3"
                      />
                      <Label
                        htmlFor={switchId}
                        className="inline-flex min-h-11 cursor-pointer items-center text-xs font-medium text-muted-foreground select-none"
                      >
                        Show to students
                      </Label>
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRemoveRow(row.localId)}
                      aria-label={`Remove contact ${index + 1}`}
                      className="text-muted-foreground can-hover:hover:text-absent"
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                    </Button>
                  </div>

                  {errorText && (
                    <p
                      id={errorId}
                      role="alert"
                      className="flex items-center gap-1.5 text-xs font-medium text-absent"
                    >
                      <AlertCircle
                        aria-hidden="true"
                        className="size-3.5 shrink-0"
                      />
                      <span>{errorText}</span>
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={rows.length >= MAX_CONTACTS || cmd.busy}
            onClick={handleAddRow}
          >
            <Plus aria-hidden="true" className="size-4" />
            <span>Add contact</span>
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={cmd.busy}
            onClick={() => void handleSave()}
          >
            Save contacts
          </Button>
        </div>

        {cmd.message && (
          <p role="status" className="text-xs text-muted-foreground">
            {cmd.message}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export function AccountPage({
  userId,
  email,
}: {
  userId: string;
  email: string;
}) {
  const { controller } = useAuth();
  const { preference, setThemePreference } = useTheme();
  const gateway = useContext(ClassesContext);
  const { data } = useClassesData(userId);

  const accountRefId = useId();
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "manual">(
    "idle",
  );
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  async function handleCopyReference() {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(userId);
      setCopyStatus("copied");
      toast.success("Account reference copied.");
      copyTimerRef.current = window.setTimeout(() => {
        setCopyStatus("idle");
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      setCopyStatus("manual");
      toast.error(
        "Automatic copy unavailable. Select and copy your account reference.",
      );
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

  const showContactsCard = Boolean(
    gateway &&
      data &&
      (data.canCreate ||
        data.classes.some((cls) => cls.main_beadle_id === userId)),
  );

  return (
    <section
      className="mx-auto grid w-full max-w-2xl gap-5"
      aria-labelledby="account-heading"
    >
      <div className="grid gap-1">
        <h1 id="account-heading">Account</h1>
        <p className="text-sm text-muted-foreground">
          Manage your verified university account, contact channels, and
          appearance.
        </p>
      </div>

      <Card className="gap-4 py-5">
        <CardHeader className="gap-1">
          <h2 className="text-base leading-snug font-semibold tracking-tight">
            University account
          </h2>
          <CardDescription>
            Verified @adnu.edu.ph Google account used for class access.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/50 px-3.5 py-2.5">
            <p className="break-all text-sm font-medium text-foreground">
              {email}
            </p>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor={accountRefId} className="text-xs text-muted-foreground">
              Account reference
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id={accountRefId}
                readOnly
                value={userId}
                onFocus={(event) => event.currentTarget.select()}
                className="font-mono text-base tabular-nums [@media(pointer:fine)]:text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => void handleCopyReference()}
                aria-label={
                  copyStatus === "copied"
                    ? "Account reference copied"
                    : "Copy account reference"
                }
                className="shrink-0"
              >
                {copyStatus === "copied" ? (
                  <Check
                    aria-hidden="true"
                    className="size-4 text-[var(--present)]"
                  />
                ) : (
                  <Copy aria-hidden="true" className="size-4" />
                )}
              </Button>
            </div>
            {copyStatus === "manual" && (
              <p role="status" className="text-xs text-muted-foreground">
                Automatic copy unavailable. Select and copy the reference field
                above.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {showContactsCard && gateway && data && (
        <ApprovedContactsCard
          key={userId}
          gateway={gateway}
          userId={userId}
          savedContacts={data.contacts ?? []}
        />
      )}

      <Card className="gap-4 py-5">
        <CardHeader className="gap-1">
          <h2 className="text-base leading-snug font-semibold tracking-tight">
            Appearance
          </h2>
          <CardDescription>
            Match your device setting or choose light or dark mode.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div
            role="group"
            aria-label="Appearance"
            className="grid grid-cols-3 gap-1 rounded-[var(--radius-inner)] bg-secondary p-1"
          >
            {THEME_OPTIONS.map((option) => {
              const Icon = option.icon;
              const active = preference === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setThemePreference(option.value)}
                  className={cn(
                    "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[calc(var(--radius-inner)-3px)] px-3 py-2 text-sm font-medium select-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    active
                      ? "bg-card text-foreground shadow-raised"
                      : "text-muted-foreground can-hover:hover:text-foreground",
                  )}
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="gap-4 py-5">
        <CardHeader className="gap-1">
          <h2 className="text-base leading-snug font-semibold tracking-tight">
            Information and session
          </h2>
          <CardDescription>
            Review privacy terms, read the guide, or switch accounts.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/privacy">
                <Shield aria-hidden="true" className="size-4" />
                <span>Privacy notice</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/guide">
                <BookOpen aria-hidden="true" className="size-4" />
                <span>Feature guide</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/about">
                <Info aria-hidden="true" className="size-4" />
                <span>About Beadle</span>
              </Link>
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleSwitchAccount()}
            >
              <ArrowLeftRight aria-hidden="true" className="size-4" />
              <span>Switch account</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
              className="text-absent can-hover:hover:bg-absent-surface can-hover:hover:text-absent"
            >
              <LogOut aria-hidden="true" className="size-4" />
              <span>Sign out</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
