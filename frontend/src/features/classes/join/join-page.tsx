import { clearApplyIntent } from "@/features/apply/apply-intent";
import { useContext, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ClassesContext } from "../context";
import type { ClassesGateway } from "../gateway";
import { readInviteIntent } from "../invite-intent";
import { useClassesData } from "../queries";
import { JoinClassForm, OwnJoinRequestsList } from "./join-form";

export function JoinPage({ userId }: { userId: string }) {
  useEffect(clearApplyIntent, [userId]);
  const gateway = useContext(ClassesContext);
  if (!gateway) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Class access is unavailable.
      </p>
    );
  }
  return <JoinPageBody key={userId} gateway={gateway} userId={userId} />;
}

function JoinPageBody({
  gateway,
  userId,
}: {
  gateway: ClassesGateway;
  userId: string;
}) {
  const [inviteToken, setInviteToken] = useState<string | null>(() =>
    readInviteIntent(),
  );
  const query = useClassesData(userId);
  const ownRequests = (query.data?.requests ?? []).filter(
    (req) => req.user_id === userId,
  );

  return (
    <section className="mx-auto grid w-full max-w-xl min-w-0 gap-5">
      <div className="grid min-w-0 gap-2">
        <div className="flex min-w-0 items-center">
          <Link
            to="/classes"
            aria-label="Back to classes"
            className="inline-flex min-h-11 -ml-2 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-muted-foreground transition-colors can-hover:hover:bg-secondary can-hover:hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Classes</span>
          </Link>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {inviteToken ? "Join via invitation link" : "Join a class"}
        </h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {inviteToken ? "Enter your class list name" : "Class code and name"}
          </CardTitle>
          <CardDescription>
            {inviteToken
              ? "Enter your name as listed on the consented class list. Requesting to join links your optional student account only after your beadle approves the match."
              : "Enter the 6-character code from your beadle and your name as listed on the consented class list. Requesting to join links your optional student account only after beadle approval."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <JoinClassForm
            gateway={gateway}
            userId={userId}
            inviteToken={inviteToken}
            onClearInvite={() => setInviteToken(null)}
          />
        </CardContent>
      </Card>

      <OwnJoinRequestsList
        requests={ownRequests}
        classes={query.data?.classes ?? []}
      />
    </section>
  );
}
