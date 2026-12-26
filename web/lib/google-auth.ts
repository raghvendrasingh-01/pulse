import "server-only";
import { auth, clerkClient } from "@clerk/nextjs/server";

export const GOOGLE_OAUTH_SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/tasks",
] as const;

export type GoogleAccessTokenResult =
  | { ok: true; token: string; userId: string }
  | { ok: false; status: number; error: string; needsReauth: boolean };

interface TokenEntry {
  token?: string;
  scopes?: string[];
}

function extractTokenEntry(response: unknown): TokenEntry | null {
  if (Array.isArray(response)) {
    const first = response[0];
    return typeof first === "object" && first !== null ? (first as TokenEntry) : null;
  }
  if (typeof response === "object" && response !== null && "data" in response) {
    const data = (response as { data?: unknown }).data;
    if (Array.isArray(data)) {
      const first = data[0];
      return typeof first === "object" && first !== null ? (first as TokenEntry) : null;
    }
  }
  return null;
}

function hasScopeMatch(granted: string[], required: string): boolean {
  const normalized = granted.flatMap((s) => s.split(/\s+/)).filter(Boolean);
  if (normalized.includes(required)) return true;
  if (
    required === "https://www.googleapis.com/auth/calendar.events" &&
    normalized.includes("https://www.googleapis.com/auth/calendar")
  ) {
    return true;
  }
  return false;
}

export async function getGoogleAccessToken(
  requiredScopes?: readonly string[]
): Promise<GoogleAccessTokenResult> {
  const { userId } = await auth();

  if (!userId) {
    return {
      ok: false,
      status: 401,
      error: "Unauthorized. Please sign in to access Google integrations.",
      needsReauth: false,
    };
  }

  try {
    const client = await clerkClient();

    let response: unknown = null;
    try {
      response = await client.users.getUserOauthAccessToken(userId, "google");
    } catch {
      try {
        response = await client.users.getUserOauthAccessToken(userId, "oauth_google");
      } catch {
        return {
          ok: false,
          status: 403,
          error:
            "No Google OAuth token found. Reconnect Google and grant Calendar & Tasks permissions.",
          needsReauth: true,
        };
      }
    }

    let entry = extractTokenEntry(response);

    if (!entry?.token) {
      try {
        const fallback = await client.users.getUserOauthAccessToken(userId, "oauth_google");
        entry = extractTokenEntry(fallback);
      } catch {
        // Keep entry null so we return a clean 403 reauth error below.
      }
    }

    if (!entry?.token) {
      return {
        ok: false,
        status: 403,
        error:
          "No Google OAuth access token found. Connect your Google account and grant Calendar & Tasks permissions.",
        needsReauth: true,
      };
    }

    if (
      requiredScopes &&
      requiredScopes.length > 0 &&
      Array.isArray(entry.scopes) &&
      entry.scopes.length > 0
    ) {
      const missing = requiredScopes.filter((scope) => !hasScopeMatch(entry.scopes!, scope));
      if (missing.length > 0) {
        return {
          ok: false,
          status: 403,
          error:
            "Missing required Google permissions. Please reconnect Google to grant Calendar & Tasks access.",
          needsReauth: true,
        };
      }
    }

    return { ok: true, token: entry.token, userId };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to verify Google authorization.";
    return {
      ok: false,
      status: 500,
      error: message,
      needsReauth: false,
    };
  }
}
