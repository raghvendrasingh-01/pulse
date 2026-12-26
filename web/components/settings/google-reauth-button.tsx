"use client";

import * as React from "react";
import { useUser } from "@clerk/nextjs";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/tasks",
];

export function GoogleReauthButton({ onError }: { onError: (message: string) => void }) {
  const { user, isLoaded } = useUser();
  const [isRedirecting, setIsRedirecting] = React.useState(false);

  async function handleReconnect() {
    if (!isLoaded || !user) {
      onError("Please sign in before reconnecting your Google account.");
      return;
    }

    setIsRedirecting(true);
    try {
      const redirectUrl = window.location.href;
      const existingGoogle = user.externalAccounts.find((a) => a.provider === "google");

      const account = existingGoogle
        ? await existingGoogle.reauthorize({
            additionalScopes: GOOGLE_SCOPES,
            redirectUrl,
          })
        : await user.createExternalAccount({
            strategy: "oauth_google",
            additionalScopes: GOOGLE_SCOPES,
            redirectUrl,
          });

      const targetUrl = account.verification?.externalVerificationRedirectURL;
      if (!targetUrl) {
        onError("Clerk did not return a Google verification redirect URL.");
        setIsRedirecting(false);
        return;
      }

      window.location.href = targetUrl.toString();
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Couldn't start Google re-authorization. Please try again.";
      onError(message);
      setIsRedirecting(false);
    }
  }

  return (
    <Button
      size="sm"
      variant="primary"
      disabled={isRedirecting || !isLoaded}
      onClick={() => void handleReconnect()}
    >
      <RefreshCw className={isRedirecting ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
      {isRedirecting ? "Redirecting..." : "Reconnect / Grant Google Permissions"}
    </Button>
  );
}
