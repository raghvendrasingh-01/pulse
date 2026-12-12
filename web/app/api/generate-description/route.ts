import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      title?: string;
      category?: string;
      subtasks?: string[];
    };
    const title = body.title ?? "Task";
    const category = body.category ?? "work";
    const subtasks = Array.isArray(body.subtasks) ? body.subtasks : [];

    const openrouterKey = process.env.OPENROUTER_API_KEY;
    if (!openrouterKey) {
      const subSummary = subtasks.length ? ` Key milestones: ${subtasks.slice(0, 3).join(", ")}.` : "";
      return NextResponse.json({
        description: `Execute "${title}" under ${category} priorities with clear deliverable verification.${subSummary}`,
      });
    }

    const promptText = `
You are Pulse, an AI task planner. Write a concise, 1-2 sentence description for this task based on the title, category, and subtasks.
Task Title: ${title}
Category: ${category}
Subtasks: ${subtasks.join(", ")}

Only return the raw description text. Keep it brief and actionable.
    `.trim();

    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openrouterKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        messages: [{ role: "user", content: promptText }],
      }),
    });

    if (!res.ok) {
      return NextResponse.json({
        description: `Deliver "${title}" (${category}) with structured execution and final quality review.`,
      });
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const description = data.choices?.[0]?.message?.content?.trim() ?? `Complete ${title}.`;

    return NextResponse.json({ description });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to generate description";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
