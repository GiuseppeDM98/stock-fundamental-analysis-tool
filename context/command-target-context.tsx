"use client";

/**
 * Whether this app runs on the hosted database (2026-12-26). The /deep-value command writes
 * to an isolated file unless it is given `--produzione`: a line that tells the owner how to
 * resume a run of the command must carry the flag exactly when the row it stands on is on the
 * hosted database, or the command would look for the run where it is not, find none and start
 * a whole new analysis. Only the server knows which database it reads (the root layout says
 * so here); without a provider, as in a component test, the app is taken as the isolated one.
 */
import { createContext, useContext, type ReactNode } from "react";

const CommandTargetContext = createContext(false);

export function CommandTargetProvider({ hosted, children }: { hosted: boolean; children: ReactNode }) {
  return <CommandTargetContext.Provider value={hosted}>{children}</CommandTargetContext.Provider>;
}

/** The flag a `/deep-value` line for this app's rows ends with: `--produzione`, or nothing. */
export function useCommandTargetFlag(): string {
  return useContext(CommandTargetContext) ? " --produzione" : "";
}
