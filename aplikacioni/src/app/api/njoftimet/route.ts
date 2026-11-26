import type { NextRequest } from "next/server";
import { lexoNjoftimet, njoftimIdVlen, shenoNjoftimin } from "@/lib/njoftimet";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });

export async function GET() {
  try {
    const data = await lexoNjoftimet();
    return data ? json(data) : json({ error: "Hyr në llogari." }, 401);
  } catch {
    return json({ error: "Njoftimet nuk mund të lexohen tani." }, 503);
  }
}

export async function PATCH(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin)
    return json({ error: "Origjina nuk lejohet." }, 403);
  const body = await request.json().catch(() => null);
  if (!njoftimIdVlen(body?.id)) return json({ error: "Njoftimi nuk është i vlefshëm." }, 400);
  try {
    const result = await shenoNjoftimin(body.id);
    if (result.status === "hyr") return json({ error: "Hyr në llogari." }, 401);
    if (result.status === "mungon") return json({ error: "Njoftimi nuk u gjet." }, 404);
    return json({ readAt: result.readAt });
  } catch {
    return json({ error: "Leximi nuk u ruajt. Provo përsëri." }, 503);
  }
}
