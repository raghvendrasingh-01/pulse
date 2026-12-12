import { NextResponse } from "next/server";

interface ManualSubtaskPayload {
  title: string;
}

type ContentBlock =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export async function POST(req: Request) {
  try {
    const formData = await req.formData();

    const title = String(formData.get("title") || "");
    const description = String(formData.get("description") || "");
    const category = String(formData.get("category") || "other");
    const difficulty = String(formData.get("difficulty") || "medium");
    const deadline = String(formData.get("deadline") || "");
    const estimate = Number(formData.get("estimate") || 60);
    const manualSubtasksRaw = String(formData.get("manualSubtasks") || "[]");

    const files = formData.getAll("files") as File[];

    let attachedText = "";
    const imageUrls: string[] = [];

    for (const file of files) {
      const buffer = Buffer.from(await file.arrayBuffer());
      if (file.type === "application/pdf") {
        try {
          const g = globalThis as unknown as {
            DOMMatrix?: unknown;
            Path2D?: unknown;
          };
          if (typeof g.DOMMatrix === "undefined") {
            g.DOMMatrix = class DOMMatrix {};
          }
          if (typeof g.Path2D === "undefined") {
            g.Path2D = class Path2D {};
          }
          const pdfParseModule = await import("pdf-parse");
          const pdfParseFn = (
            pdfParseModule as unknown as { default?: (b: Buffer) => Promise<{ text: string }> }
          ).default;
          if (typeof pdfParseFn === "function") {
            const pdfData = await pdfParseFn(buffer);
            attachedText += `\n--- PDF Content (${file.name}) ---\n${pdfData.text.substring(0, 5000)}\n`;
          }
        } catch {
          attachedText += `\n--- PDF Attached (${file.name}) ---\n`;
        }
      } else if (file.type.startsWith("image/")) {
        const base64 = buffer.toString("base64");
        imageUrls.push(`data:${file.type};base64,${base64}`);
      }
    }

    const openrouterKey = process.env.OPENROUTER_API_KEY;
    if (!openrouterKey) {
      return NextResponse.json(deterministicFallback(title, difficulty, estimate));
    }

    let parsedManual: ManualSubtaskPayload[] = [];
    try {
      parsedManual = JSON.parse(manualSubtasksRaw) as ManualSubtaskPayload[];
    } catch {
      parsedManual = [];
    }

    const promptText = `
You are Pulse, an AI task analyzer. Analyze this new task and provide concise insights.
Task Title: ${title}
Description: ${description || "None"}
Category: ${category}
Difficulty: ${difficulty}
Estimated Time: ${estimate} mins
Deadline: ${deadline}
${parsedManual.length > 0 ? `Existing Manual Subtasks:\n${JSON.stringify(parsedManual)}` : ""}

${attachedText ? `Attached Text Documents:\n${attachedText}` : ""}

Provide a JSON response strictly matching this structure:
{
  "complexity": "Short description of complexity",
  "risks": "Potential risks or 'None'",
  "missingInfo": "What is missing or 'None'",
  "recommendation": "One sentence actionable recommendation",
  "subtasks": [
    {"title": "Subtask 1", "estimateMin": 15}
  ]
}
Keep it very concise. Only output valid JSON.`;

    const content: ContentBlock[] = [{ type: "text", text: promptText }];
    for (const img of imageUrls) {
      content.push({ type: "image_url", image_url: { url: img } });
    }

    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openrouterKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        response_format: { type: "json_object" },
        messages: [{ role: "user", content }],
      }),
    });

    if (!res.ok) {
      return NextResponse.json(deterministicFallback(title, difficulty, estimate));
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const resultText = data.choices?.[0]?.message?.content;
    if (!resultText) {
      return NextResponse.json(deterministicFallback(title, difficulty, estimate));
    }
    const parsed = JSON.parse(resultText) as Record<string, unknown>;
    return NextResponse.json(parsed);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Analysis failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

function deterministicFallback(title: string, difficulty: string, estimate: number) {
  const step1 = Math.max(15, Math.round(estimate * 0.2));
  const step2 = Math.max(20, Math.round(estimate * 0.55));
  const step3 = Math.max(15, Math.round(estimate * 0.25));
  return {
    complexity: `${difficulty.charAt(0).toUpperCase() + difficulty.slice(1)} scope (~${Math.round(estimate / 60 * 10) / 10}h)`,
    risks: difficulty === "hard" ? "High cognitive load — protect an uninterrupted morning block." : "None",
    missingInfo: "None",
    recommendation: `Lock the first ${step1}m scoping sprint for "${title}" today to preserve deadline slack.`,
    subtasks: [
      { title: "Scope & outline deliverables", estimateMin: step1 },
      { title: "Execute core implementation", estimateMin: step2 },
      { title: "Review & finalize", estimateMin: step3 },
    ],
  };
}
