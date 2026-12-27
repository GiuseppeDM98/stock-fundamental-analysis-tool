// What the Advisor page says it has in context, counted as the Advisor's prompt receives it:
// open lots only, and finished analyses only (a run in progress or failed is no analysis yet).
import { isDone } from "@/lib/report/run-status";

export function advisorContextCounts(positions: unknown, analyses: unknown): { positions: number; analyses: number } {
  return {
    positions: Array.isArray(positions) ? positions.filter((p: { closedAt?: string | null }) => p.closedAt == null).length : 0,
    analyses: Array.isArray(analyses) ? analyses.filter((a: { runStatus?: string | null }) => isDone(a)).length : 0,
  };
}
