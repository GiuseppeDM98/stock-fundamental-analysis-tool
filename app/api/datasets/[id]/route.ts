// GET /api/datasets/:id — one stored dataset. PATCH — the valuation profile the user chose on it,
// the one field of a dataset that can be corrected. 404 for both "not found" and "another
// user's", so the existence of other users' datasets never leaks.
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getFinancialDataset, setDatasetProfile } from "@/lib/datasets/store";
import { VALUATION_PROFILES } from "@/types/grounding";

const patchSchema = z.object({ profile: z.enum(VALUATION_PROFILES) }).strict();

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const stored = await getFinancialDataset(session.user.id, id);
  if (!stored) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(stored);
}

export async function PATCH(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = patchSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: body.error.issues[0].message }, { status: 400 });
  const { id } = await context.params;
  const written = await setDatasetProfile(session.user.id, id, body.data.profile);
  if (!written) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ profile: body.data.profile });
}
