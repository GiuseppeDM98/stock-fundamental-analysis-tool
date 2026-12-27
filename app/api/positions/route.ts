// GET  /api/positions — list current user's positions (newest first)
// POST /api/positions — create a new position
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { quoteWithin } from "@/lib/quote-within";
import { isShare } from "@/lib/report/valuability";
import { tickerSchema } from "@/lib/ticker";

const createSchema = z.object({
  ticker: tickerSchema,
  // ISIN format: 2-letter country code + 9 alphanumeric + 1 check digit (e.g. IT0003128367)
  isin: z.string().regex(/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/, "Expected ISIN format (e.g. IT0003128367)").optional(),
  companyName: z.string().min(1),
  purchasePrice: z.number().positive(),
  shares: z.number().positive(),
  currency: z.string().length(3).toUpperCase(),
  purchasedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD"),
  notes: z.string().optional(),
  capitalGainsTaxRate: z.number().min(0).max(100).optional(),
});

export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const positions = await db.position.findMany({
    where: { userId: session.user.id },
    orderBy: { purchasedAt: "desc" },
  });

  return NextResponse.json(positions);
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: z.infer<typeof createSchema>;
  try {
    body = createSchema.parse(await request.json());
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0].message }, { status: 400 });
    }
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  // The app is for shares: a fund or a currency is refused here, where every way in passes. A
  // quote that does not come, or does not say its type, blocks nothing.
  const quote = await quoteWithin(body.ticker);
  if (quote && !isShare(quote.quoteType)) return NextResponse.json({ error: "not a share" }, { status: 400 });

  const position = await db.position.create({
    data: {
      userId: session.user.id,
      ticker: body.ticker,
      isin: body.isin,
      companyName: body.companyName,
      purchasePrice: body.purchasePrice,
      shares: body.shares,
      currency: body.currency,
      purchasedAt: new Date(body.purchasedAt),
      notes: body.notes,
      capitalGainsTaxRate: body.capitalGainsTaxRate ?? null,
    },
  });

  return NextResponse.json(position, { status: 201 });
}
