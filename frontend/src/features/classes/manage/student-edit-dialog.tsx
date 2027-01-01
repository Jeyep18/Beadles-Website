import { useId, useState } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ClassesGateway, Enrollment } from "@/features/classes/gateway";
import {
  composeRosterName,
  getPrivacyContact,
  splitRosterName,
} from "@/features/classes/model";
import { useClassCommand } from "@/features/classes/use-command";

export function StudentEditDialog({
  gateway,
  userId,
  classId,
  student,
  rosterRevision,
  open,
  onOpenChange,
}: {
  gateway: ClassesGateway;
  userId: string;
  classId: string;
  student: Enrollment;
  rosterRevision: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const initial = splitRosterName(student.roster_name);
  const [surname, setSurname] = useState(initial.surname);
  const [givenName, setGivenName] = useState(initial.given_name);
  const [editRevision, setEditRevision] = useState<number>();
  const [validationError, setValidationError] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);

  const fieldId = useId();
  const action = useClassCommand(gateway, userId);
  const privacyContact = getPrivacyContact();

  const stale = editRevision !== undefined && editRevision !== rosterRevision;
  const composed = composeRosterName({ surname, given_name: givenName });
  const unchanged = composed === student.roster_name;

  function resetToLatest() {
    const latest = splitRosterName(student.roster_name);
    setSurname(latest.surname);
    setGivenName(latest.given_name);
    setEditRevision(undefined);
    setValidationError("");
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    if (stale) return;
    const trimmedSurname = surname.trim();
    if (!trimmedSurname) {
      setValidationError("Enter the student’s surname.");
      return;
    }
    if (composed.length > 120) {
      setValidationError("Combined name must be 120 characters or fewer.");
      return;
    }
    setValidationError("");
    const result = await action.run("rename_enrollment", {
      class_id: classId,
      enrollment_id: student.id,
      roster_revision: editRevision ?? rosterRevision,
      roster_name: composed,
    });
    if (result) {
      setEditRevision(undefined);
      onOpenChange(false);
    }
  }

  async function handleRemove() {
    const result = await action.run("remove_enrollment", {
      class_id: classId,
      enrollment_id: student.id,
      roster_revision: editRevision ?? rosterRevision,
    });
    if (result) {
      setConfirmRemove(false);
      onOpenChange(false);
    }
  }

  const errorMessage =
    validationError ||
    (action.message && !action.message.startsWith("Saved.")
      ? action.message
      : "");

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit student</DialogTitle>
            <DialogDescription>
              Update how this student appears in the class list, or remove them
              from future meetings.
            </DialogDescription>
          </DialogHeader>

          <form
            className="grid gap-4"
            onSubmit={(event) => void handleSave(event)}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor={`${fieldId}-surname`}>Surname</Label>
                <Input
                  id={`${fieldId}-surname`}
                  value={surname}
                  maxLength={60}
                  required
                  autoComplete="family-name"
                  onChange={(event) => {
                    setSurname(event.target.value);
                    setEditRevision((rev) => rev ?? rosterRevision);
                    setValidationError("");
                  }}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={`${fieldId}-given`}>Given name</Label>
                <Input
                  id={`${fieldId}-given`}
                  value={givenName}
                  maxLength={60}
                  autoComplete="given-name"
                  onChange={(event) => {
                    setGivenName(event.target.value);
                    setEditRevision((rev) => rev ?? rosterRevision);
                    setValidationError("");
                  }}
                />
              </div>
            </div>

            {stale && (
              <Alert variant="warning" role="status" className="grid gap-2.5">
                <AlertDescription className="flex items-start gap-2">
                  <AlertTriangle
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0"
                  />
                  <span>
                    The class list changed while you were editing. Reload the
                    latest name before saving.
                  </span>
                </AlertDescription>
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={resetToLatest}
                  >
                    Load latest name
                  </Button>
                </div>
              </Alert>
            )}

            {errorMessage && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            )}

            <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Button
                type="button"
                variant="ghost"
                className="text-absent can-hover:hover:bg-absent-surface can-hover:hover:text-absent sm:mr-auto"
                disabled={action.busy}
                onClick={() => setConfirmRemove(true)}
              >
                <Trash2 aria-hidden="true" className="size-4" />
                Remove student
              </Button>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  disabled={action.saving}
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={action.busy || stale || unchanged || !surname.trim()}
                >
                  {action.saving ? "Saving…" : "Save changes"}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove student from class?</AlertDialogTitle>
            <AlertDialogDescription>
              <strong className="font-medium text-foreground">
                {student.roster_name}
              </strong>{" "}
              will be removed from the class list and future meetings, and their
              linked student account and class access will be unlinked. Past
              published attendance records, if any, are preserved only until the
              class&apos;s scheduled deletion date (or an owner-audited privacy
              erasure request via{" "}
              {privacyContact.isEmail ? (
                <a
                  href={`mailto:${privacyContact.value}`}
                  className="font-medium text-brand-text underline"
                >
                  {privacyContact.value}
                </a>
              ) : (
                <span className="font-medium text-foreground">
                  {privacyContact.value}
                </span>
              )}
              ).
            </AlertDialogDescription>
          </AlertDialogHeader>
          {errorMessage && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={action.saving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={action.busy}
              onClick={(event) => {
                event.preventDefault();
                void handleRemove();
              }}
            >
              {action.saving ? "Removing…" : "Remove student"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
