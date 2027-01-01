import { useContext, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BackendClientContext } from "@/lib/backend-client-context";
import { useOnline } from "@/lib/use-online";
import { loadOperatorOverview, OperatorAccessError } from "./operator-api";
import { useConfirmationFocus } from "./use-confirmation-focus";
import { useOperatorConfirmations, useOperatorNotice } from "./use-operator-confirmations";
import { useOperatorDecisions } from "./use-operator-decisions";

export function useOperatorDesk(userId: string) {
  const client = useContext(BackendClientContext);
  const online = useOnline();
  const [accessDenied, setAccessDenied] = useState(false);
  const notices = useOperatorNotice();
  const confirmations = useOperatorConfirmations(notices);
  const focus = useConfirmationFocus(confirmations);

  const overview = useQuery({
    queryKey: ["operator-overview", userId],
    enabled: Boolean(client),
    gcTime: 0,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    queryFn: async ({ signal }) => {
      try {
        const next = await loadOperatorOverview(client!, signal);
        setAccessDenied(false);
        confirmations.reconcile(next);
        return next;
      } catch (error) {
        if (error instanceof OperatorAccessError) setAccessDenied(true);
        throw error;
      }
    },
  });

  const decisions = useOperatorDecisions({
    client,
    online,
    confirmations,
    notices,
    refresh: () => void overview.refetch(),
  });

  return { available: Boolean(client), online, accessDenied, overview, notices, confirmations, focus, decisions };
}

export type OperatorDesk = ReturnType<typeof useOperatorDesk>;
