import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import type { NoticePanel } from "./use-operator-confirmations";
import type { OperatorDesk } from "./use-operator-desk";

export function Panel({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Card className="gap-3">
      <CardHeader>
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="grid min-w-0 gap-3">{children}</CardContent>
    </Card>
  );
}

export function PanelNotice({ desk, panel }: { desk: OperatorDesk; panel: NoticePanel }) {
  const { notice, noticeRef } = desk.notices;
  if (notice?.panel !== panel) return null;
  return (
    <Alert ref={noticeRef} tabIndex={-1} role={notice.tone === "success" ? "status" : "alert"} variant={notice.tone}>
      {notice.text}
    </Alert>
  );
}
