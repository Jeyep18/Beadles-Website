import { useContext, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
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
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon" aria-label="Back to classes">
          <Link to="/classes">
            <ArrowLeft className="size-5" aria-hidden="true" />
          </Link>
        </Button>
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
              ? "Enter your name as listed on the official class list so your beadle can link your enrollment."
              : "Enter the 6-character code from your beadle and your name from the official class list."}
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
