import { useNavigate } from "@tanstack/react-router";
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
import type { ClassRecord, ClassesGateway } from "@/features/classes/gateway";
import { useClassCommand } from "@/features/classes/use-command";

export function ArchiveClassDialog({
  gateway,
  userId,
  cls,
  open,
  onOpenChange,
}: {
  gateway: ClassesGateway;
  userId: string;
  cls: ClassRecord;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const archiveAction = useClassCommand(gateway, userId);

  async function handleArchive() {
    const result = await archiveAction.run("archive_class", {
      class_id: cls.id,
      revision: cls.revision,
    });
    if (result) {
      onOpenChange(false);
      await navigate({ to: "/classes" });
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Archive {cls.title}?</AlertDialogTitle>
          <AlertDialogDescription>
            Publish or cancel any draft meetings first. Archiving closes invite
            links and join requests while keeping published attendance available
            as read-only history.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {archiveAction.message &&
          !archiveAction.message.startsWith("Saved.") && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{archiveAction.message}</AlertDescription>
            </Alert>
          )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={archiveAction.saving}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={archiveAction.busy}
            onClick={(event) => {
              event.preventDefault();
              void handleArchive();
            }}
          >
            {archiveAction.saving ? "Archiving..." : "Archive class"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
