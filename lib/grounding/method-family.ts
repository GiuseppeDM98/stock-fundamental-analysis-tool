// Which valuation method a free-text name declares: one list for the gates and for the verdict's
// reliability, so that "EV/EBITDA (peers)" is never a second method beside "EV/EBITDA". Pure.

// The method families of METHOD_LIST (deep-value-prompts.ts), each anchored at the start of
// the declared method and closed by a word boundary: "EV/EBITDA (peers)" and "P/E fwd"
// belong to their family, "Peer EV/EBITDA" to none. A prefix match on the squashed string
// once read "Peer EV/EBITDA" as P/E, and method_distinct passed it against an EV/EBITDA
// primary (2026-10-29).
const METHOD_FAMILIES = [
  ["evebitda", /^ev\s*[/\-_.]?\s*ebitda\b/],
  ["evrab", /^ev\s*[/\-_.]?\s*rab\b/],
  ["residualincome", /^residual[\s\-_]*income\b/],
  ["dcf", /^dcf\b/],
  ["ddm", /^ddm\b/],
  ["sotp", /^sotp\b/],
  ["nav", /^nav\b/],
  ["pe", /^p\s*[/\-_.]?\s*e\b/],
  ["pb", /^p\s*[/\-_.]?\s*b\b/],
] as const;

export type MethodFamily = (typeof METHOD_FAMILIES)[number][0];

/** The family a declared method belongs to, or null when it names none of METHOD_FAMILIES. */
export function methodFamily(method: string): MethodFamily | null {
  const normalized = method.trim().toLowerCase();
  return METHOD_FAMILIES.find(([, pattern]) => pattern.test(normalized))?.[0] ?? null;
}

/** What tells two methods apart: the family, or the name itself for a method outside every
 *  family. Two spellings of one method ("EV/EBITDA", "EV/EBITDA (peers)") are the same. */
export const methodKey = (method: string): string => methodFamily(method) ?? method.trim().toLowerCase();
