import { NextResponse } from "next/server";
import { getGoogleAccessToken } from "@/lib/google-auth";
import type { CalendarEvent } from "@/lib/types";

const CALENDAR_BASE_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const CALENDAR_SCOPES = ["https://www.googleapis.com/auth/calendar.events"] as const;

interface GoogleCalendarDateTime {
  dateTime?: string;
  date?: string;
}

interface GoogleCalendarItem {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: GoogleCalendarDateTime;
  end?: GoogleCalendarDateTime;
}

interface CalendarCreateBody {
  title?: string;
  start?: string;
  end?: string;
  location?: string;
  description?: string;
}

interface CalendarPatchBody extends CalendarCreateBody {
  id?: string;
}

function mapGoogleEvent(item: GoogleCalendarItem): CalendarEvent {
  const fallbackIso = new Date().toISOString();
  return {
    id: item.id,
    title: item.summary || "Busy",
    start: item.start?.dateTime || item.start?.date || fallbackIso,
    end: item.end?.dateTime || item.end?.date || fallbackIso,
    kind: "meeting",
    location: item.location || "",
  };
}

function toGoogleDateTime(value: string): GoogleCalendarDateTime {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return { date: value };
  }
  const parsed = new Date(value);
  return { dateTime: Number.isNaN(parsed.getTime()) ? value : parsed.toISOString() };
}

function buildGoogleEventPayload(body: CalendarCreateBody): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (typeof body.title === "string") payload.summary = body.title;
  if (typeof body.location === "string") payload.location = body.location;
  if (typeof body.description === "string") payload.description = body.description;
  if (typeof body.start === "string") payload.start = toGoogleDateTime(body.start);
  if (typeof body.end === "string") payload.end = toGoogleDateTime(body.end);
  return payload;
}

function authErrorResponse(result: { status: number; error: string; needsReauth: boolean }) {
  return NextResponse.json(
    { error: result.error, needsReauth: result.needsReauth },
    { status: result.status }
  );
}

async function googleErrorResponse(res: Response, fallbackMessage: string) {
  const details = await res.text();
  const needsReauth = res.status === 401 || res.status === 403;
  return NextResponse.json(
    {
      error: needsReauth
        ? "Google Calendar authorization expired or lacks permissions. Please reconnect Google."
        : fallbackMessage,
      details,
      ...(needsReauth ? { needsReauth: true } : {}),
    },
    { status: res.status }
  );
}

export async function GET(req: Request) {
  const authResult = await getGoogleAccessToken(CALENDAR_SCOPES);
  if (!authResult.ok) return authErrorResponse(authResult);

  try {
    const { searchParams } = new URL(req.url);
    const now = new Date();
    const rawMin = searchParams.get("timeMin");
    const rawMax = searchParams.get("timeMax");
    const timeMin =
      rawMin && !Number.isNaN(Date.parse(rawMin))
        ? new Date(rawMin).toISOString()
        : new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
    const timeMax =
      rawMax && !Number.isNaN(Date.parse(rawMax))
        ? new Date(rawMax).toISOString()
        : new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();

    const query = new URLSearchParams({
      timeMin,
      timeMax,
      singleEvents: "true",
      orderBy: "startTime",
    });

    const calendarRes = await fetch(`${CALENDAR_BASE_URL}?${query.toString()}`, {
      headers: { Authorization: `Bearer ${authResult.token}` },
      cache: "no-store",
    });

    if (!calendarRes.ok) {
      return googleErrorResponse(calendarRes, "Failed to fetch calendar from Google");
    }

    const data = (await calendarRes.json()) as { items?: GoogleCalendarItem[] };
    const events = (data.items ?? []).map(mapGoogleEvent);
    return NextResponse.json({ events });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Calendar sync failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authResult = await getGoogleAccessToken(CALENDAR_SCOPES);
  if (!authResult.ok) return authErrorResponse(authResult);

  let body: CalendarCreateBody;
  try {
    body = (await req.json()) as CalendarCreateBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.title?.trim() || !body.start || !body.end) {
    return NextResponse.json(
      { error: "Fields 'title', 'start', and 'end' are required." },
      { status: 400 }
    );
  }

  try {
    const calendarRes = await fetch(CALENDAR_BASE_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${authResult.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(buildGoogleEventPayload({ ...body, title: body.title.trim() })),
    });

    if (!calendarRes.ok) {
      return googleErrorResponse(calendarRes, "Failed to create Google Calendar event");
    }

    const created = (await calendarRes.json()) as GoogleCalendarItem;
    return NextResponse.json({ event: mapGoogleEvent(created) }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to create calendar event";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const authResult = await getGoogleAccessToken(CALENDAR_SCOPES);
  if (!authResult.ok) return authErrorResponse(authResult);

  let body: CalendarPatchBody;
  try {
    body = (await req.json()) as CalendarPatchBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const id = body.id?.trim();
  if (!id) {
    return NextResponse.json({ error: "Field 'id' is required." }, { status: 400 });
  }

  const payload = buildGoogleEventPayload(body);
  if (Object.keys(payload).length === 0) {
    return NextResponse.json({ error: "No updatable fields provided." }, { status: 400 });
  }

  try {
    const calendarRes = await fetch(`${CALENDAR_BASE_URL}/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${authResult.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!calendarRes.ok) {
      return googleErrorResponse(calendarRes, "Failed to update Google Calendar event");
    }

    const updated = (await calendarRes.json()) as GoogleCalendarItem;
    return NextResponse.json({ event: mapGoogleEvent(updated) });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to update calendar event";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const authResult = await getGoogleAccessToken(CALENDAR_SCOPES);
  if (!authResult.ok) return authErrorResponse(authResult);

  const { searchParams } = new URL(req.url);
  let id = searchParams.get("id")?.trim() ?? "";

  if (!id) {
    try {
      const body = (await req.json()) as { id?: string };
      id = body.id?.trim() ?? "";
    } catch {
      // Missing or non-JSON body handled below.
    }
  }

  if (!id) {
    return NextResponse.json({ error: "Event 'id' is required." }, { status: 400 });
  }

  try {
    const calendarRes = await fetch(`${CALENDAR_BASE_URL}/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${authResult.token}` },
    });

    if (!calendarRes.ok) {
      return googleErrorResponse(calendarRes, "Failed to delete Google Calendar event");
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to delete calendar event";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
