// A finished analysis that could not value its stock, as the server saves it: invented, round
// figures. Not itself a test file.
import type { DeepValueResult } from "@/components/report/types";
import type { SavedAnalysis } from "@/types/analysis";

const attempt = (intrinsic: number) => ({ fairValue: intrinsic, intrinsic });

/** Five valuations from 4 to 9 around a base of 6 (83% apart), a second method at 7 (17% away). */
export const NOT_VALUABLE_RESULT: DeepValueResult = {
  method: "DCF",
  sector: "Industrials",
  currency: "EUR",
  units: "millions",
  bull: attempt(8),
  base: attempt(6),
  bear: attempt(4),
  crossCheck: { method: "EV/EBITDA", intrinsicPerShare: 7, reconciliation: "Lontani." },
  contract: 4,
  run: {
    samples: [4, 5, 6, 7.5, 9].map((base) => ({ method: "DCF", bear: base - 2, base, bull: base + 2 })),
    failedGates: [],
    profile: "operating",
    unvaluable: ["samples_disagree"],
  },
};

export function notValuable(overrides: Partial<SavedAnalysis> = {}): SavedAnalysis {
  return {
    id: "nv1",
    ticker: "NVAL",
    companyName: "Cormorano Test SpA",
    reportMd: "",
    resultJson: JSON.stringify(NOT_VALUABLE_RESULT),
    mosPercent: 0,
    currency: "EUR",
    valuationMethod: "DCF",
    fairValueBear: null,
    fairValueBase: null,
    fairValueBull: null,
    runStatus: "done",
    createdAt: "2026-10-10T00:00:00.000Z",
    ...overrides,
  };
}
