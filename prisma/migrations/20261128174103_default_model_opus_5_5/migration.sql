-- The default model becomes Claude Opus 5.5 (2026-11-28). SQLite cannot alter a column
-- default, so the table is rebuilt: apply it to Turso in one batch with foreign keys off
-- (AGENTS.md, Prisma 7 + Turso), never one statement per request, or dropping "User"
-- cascades to every child row.
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "watchlistEmail" TEXT,
    "watchlistEnabled" BOOLEAN NOT NULL DEFAULT true,
    "lastManualWatchlistRun" DATETIME,
    "aiModel" TEXT NOT NULL DEFAULT 'claude-opus-5-5',
    "aiEffort" TEXT NOT NULL DEFAULT 'high',
    "aiThinkingEnabled" BOOLEAN NOT NULL DEFAULT true
);
INSERT INTO "new_User" ("aiEffort", "aiModel", "aiThinkingEnabled", "createdAt", "email", "id", "lastManualWatchlistRun", "passwordHash", "watchlistEmail", "watchlistEnabled") SELECT "aiEffort", "aiModel", "aiThinkingEnabled", "createdAt", "email", "id", "lastManualWatchlistRun", "passwordHash", "watchlistEmail", "watchlistEnabled" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
-- Rows still on the old default move with it: the stored value wins over the code, so a
-- row left on Opus 4.8 would never see the new default. A user who had chosen Opus 4.8 on
-- purpose cannot be told apart from one who never chose, and picks it again from the gear.
UPDATE "User" SET "aiModel" = 'claude-opus-5-5' WHERE "aiModel" = 'claude-opus-4-8';
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
