import { auth, clerkClient } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

interface GoogleCalendarItem {
  id: string;
  summary?: string;
  location?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
}

export async function GET() {
  const { userId } = await auth();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const client = await clerkClient();

    let response: unknown;
    try {
      response = await client.users.getUserOauthAccessToken(userId, "oauth_google");
    } catch {
      return NextResponse.json(
        { error: "Could not fetch Google token. Please log out and log back in with Google to grant Calendar permissions." },
        { status: 400 }
      );
    }

    const r = response as { data?: { token?: string }[] } | { token?: string }[];
    const token = Array.isArray(r) ? r[0]?.token : r?.data?.[0]?.token;

    if (!token) {
      return NextResponse.json(
        { error: "No Google OAuth token found. Ensure you logged in with Google." },
        { status: 403 }
      );
    }

    const now = new Date();
    const timeMin = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
    const timeMax = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();

    const calendarRes = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${timeMin}&timeMax=${timeMax}&singleEvents=true&orderBy=startTime`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    if (!calendarRes.ok) {
      const errorText = await calendarRes.text();
      return NextResponse.json(
        { error: "Failed to fetch calendar from Google", details: errorText },
        { status: calendarRes.status }
      );
    }

    const data = (await calendarRes.json()) as { items?: GoogleCalendarItem[] };

    const events = (data.items || []).map((item) => ({
      id: item.id,
      title: item.summary || "Busy",
      start: item.start?.dateTime || item.start?.date || new Date().toISOString(),
      end: item.end?.dateTime || item.end?.date || new Date().toISOString(),
      kind: "meeting",
      location: item.location || "",
    }));

    return NextResponse.json({ events });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Calendar sync failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
