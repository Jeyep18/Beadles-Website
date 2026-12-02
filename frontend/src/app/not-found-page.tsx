import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, BookOpen, Compass } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/features/auth/context";

export function NotFoundPage() {
  const { state } = useAuth();
  const isSignedIn = state.status === "pending-access";
  const [mascotFailed, setMascotFailed] = useState(false);

  return (
    <section
      aria-labelledby="not-found-heading"
      className="mx-auto my-auto grid w-full max-w-md min-w-0 py-8"
    >
      <Card className="min-w-0 py-6">
        <CardContent className="grid justify-items-center gap-4 text-center">
          {!mascotFailed ? (
            <img
              src="/mascot/kiko-error.png"
              alt=""
              width={96}
              height={98}
              onError={() => setMascotFailed(true)}
              className="h-24 w-auto select-none"
            />
          ) : (
            <div className="flex size-12 items-center justify-center rounded-full bg-brand-tint text-brand-text">
              <Compass aria-hidden="true" className="size-6" />
            </div>
          )}

          <div className="grid gap-1.5">
            <Badge variant="secondary" className="mx-auto w-fit tabular-nums">
              404
            </Badge>
            <h1
              id="not-found-heading"
              className="text-2xl font-semibold tracking-tight text-balance"
            >
              Page not found
            </h1>
            <p className="max-w-xs text-sm text-muted-foreground">
              The link you followed may be outdated or the page has moved.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <Button asChild>
              <Link to={isSignedIn ? "/classes" : "/"}>
                <ArrowLeft aria-hidden="true" className="size-4" />
                <span>
                  {isSignedIn ? "Go to classes" : "Return to Beadles++"}
                </span>
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/guide">
                <BookOpen aria-hidden="true" className="size-4" />
                <span>Feature guide</span>
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
