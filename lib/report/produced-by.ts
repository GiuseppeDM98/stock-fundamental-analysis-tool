// Who wrote a saved analysis: the app's own API calls, or the /deep-value command, whose text
// is written by agents of a Claude Code session and closed by the same code (2026-12-26). The
// row says it in `aiModel`, so the page can name it and the app never resumes such a run with
// paid calls on another model. Pure.

const COMMAND_PREFIX = "claude-code:";
/** The prefix alone, for a query that must leave the command's rows out. */
export const COMMAND_MODEL_PREFIX = COMMAND_PREFIX;

/** The model a `/deep-value` session ran on, or null for an analysis the app's own API calls made. */
export function producedByCommand(aiModel: string | null | undefined): string | null {
  return aiModel?.startsWith(COMMAND_PREFIX) ? aiModel.slice(COMMAND_PREFIX.length) || "?" : null;
}

/** Whether this app's database is the hosted one, from its URL: there the command needs
 *  `--produzione` to reach the same rows; on a `file:` database (the isolated one) it does not. */
export const commandTargetIsHosted = (databaseUrl: string | undefined): boolean => !(databaseUrl ?? "").startsWith("file:");

/** What the command writes in `aiModel` (and in a research's `servedBy`). */
export const commandModelId = (sessionModel: string) => `${COMMAND_PREFIX}${sessionModel}`;
