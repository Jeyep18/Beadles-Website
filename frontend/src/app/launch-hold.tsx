import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Code2,
  ExternalLink,
  KeyRound,
  LogOut,
  Mail,
  Shield,
  Wrench,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { useAuth } from "@/features/auth/context";
import { getPrivacyContact } from "@/features/classes/model";
import {
  DEVELOPER_GITHUB_HANDLE,
  DEVELOPER_GITHUB_URL,
} from "@/lib/launch-hold";

export function LaunchHoldScreen() {
  const { state, controller } = useAuth();
  const [mascotFailed, setMascotFailed] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const privacyContact = getPrivacyContact();

  const isSignedInNonOperator = state.status === "pending-access";
  const canTryOperatorSignIn =
    state.status === "signed-out" || state.status === "error";

  async function handleOperatorSignIn() {
    if (signingIn) return;
    setSigningIn(true);
    try {
      await controller.signIn();
    } finally {
      setSigningIn(false);
    }
  }

  return (
    <section
      aria-labelledby="launch-hold-heading"
      className="mx-auto my-auto grid w-full max-w-2xl min-w-0 gap-5 py-4 sm:py-8"
    >
      <Card className="min-w-0 gap-5 py-6">
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Badge variant="outline" className="inline-flex items-center gap-1.5">
              <Wrench aria-hidden="true" className="size-3.5" />
              <span>Closed beta ended · Preparing for official release</span>
            </Badge>
            {!mascotFailed && (
              <img
                src="/mascot/kiko-hero.png"
                alt=""
                width={72}
                height={72}
                onError={() => setMascotFailed(true)}
                className="size-14 object-contain select-none sm:size-16"
              />
            )}
          </div>

          <div className="grid gap-2">
            <h1
              id="launch-hold-heading"
              className="text-2xl leading-tight font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Beadles++ is undergoing updates for official release
            </h1>
            <CardDescription className="text-sm leading-relaxed sm:text-base">
              The closed beta test has now concluded. Thank you to every beadle
              and student who helped test Beadles++. Access is temporarily
              paused while final privacy, retention, and release updates are
              completed and verified.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="grid min-w-0 gap-5">
          {isSignedInNonOperator && (
            <Alert>
              <AlertTitle>Access temporarily paused</AlertTitle>
              <AlertDescription className="grid gap-3">
                <p>
                  You are signed in as{" "}
                  <strong className="font-semibold text-foreground [overflow-wrap:anywhere]">
                    {state.email}
                  </strong>
                  . Closed-beta access is paused while official release updates
                  are underway. Please use your class&apos;s regular attendance
                  process in the meantime.
                </p>
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      void controller.signOut();
                    }}
                  >
                    <LogOut aria-hidden="true" className="size-4" />
                    <span>Sign out</span>
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          )}

          <div className="grid gap-3 rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/40 p-4">
            <div className="grid gap-1">
              <h2 className="text-sm font-semibold text-foreground">
                Contact the developer
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Have questions about the closed beta, upcoming official release,
                or a data privacy request? Reach out directly to John Francis
                Espiritu:
              </p>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {privacyContact.value && (
                <a
                  href={`mailto:${privacyContact.value}`}
                  className="flex min-h-11 items-center gap-2.5 rounded-[var(--radius-inner)] border border-border bg-card px-3.5 py-2.5 text-sm font-medium text-foreground transition-colors can-hover:hover:bg-secondary"
                >
                  <Mail
                    aria-hidden="true"
                    className="size-4 shrink-0 text-brand-text"
                  />
                  <span className="min-w-0 truncate">{privacyContact.value}</span>
                </a>
              )}

              <a
                href={DEVELOPER_GITHUB_URL}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-11 items-center justify-between gap-2.5 rounded-[var(--radius-inner)] border border-border bg-card px-3.5 py-2.5 text-sm font-medium text-foreground transition-colors can-hover:hover:bg-secondary"
              >
                <span className="inline-flex min-w-0 items-center gap-2.5">
                  <Code2
                    aria-hidden="true"
                    className="size-4 shrink-0 text-brand-text"
                  />
                  <span className="truncate">{DEVELOPER_GITHUB_HANDLE}</span>
                </span>
                <ExternalLink
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-muted-foreground"
                />
              </a>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
            <Link
              to="/privacy"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand-text underline"
            >
              <Shield aria-hidden="true" className="size-4 shrink-0" />
              <span>Read privacy notice</span>
            </Link>

            {canTryOperatorSignIn && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={signingIn}
                onClick={() => {
                  void handleOperatorSignIn();
                }}
              >
                <KeyRound aria-hidden="true" className="size-4" />
                <span>
                  {signingIn ? "Opening sign-in…" : "Operator preview sign-in"}
                </span>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
