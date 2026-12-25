// The scale a dataset or a valuation declares for its monetary figures and shares, as the
// factor that brings a figure back to plain units. Pure: shared by the dataset merge and by
// the valuation, so the two cannot disagree on what "millions" is.
import type { ValuationUnits } from "@/components/report/types";

export const UNIT_SCALE: Record<ValuationUnits, number> = { units: 1, thousands: 1e3, millions: 1e6, billions: 1e9 };
