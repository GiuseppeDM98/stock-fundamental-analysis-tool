/**
 * The command line of /deep-value (2026-12-26), launched from the repository root:
 *
 *   npx tsx --tsconfig scripts/tsconfig.scripts.json scripts/deep-value/cli.ts <command> …
 *
 *   prepara [--produzione [--confermato]]
 *   quotazione <T>
 *   scarica <T> "<url>" [--parte statements|market|estimates]
 *   ricerca-prompt <T> profile|statements|market|estimates
 *   profilo <T> <profile> [--dataset <id>]
 *   misura <T> <part> --ms <n> [--ricerche <n>]
 *   ricerca-chiudi <T> --modello <m> [--salta market|estimates]…
 *   avvia <T> <datasetId> --modello <m>
 *   prompt <analysisId> <phase> [--rifai]   (--rifai: start a lens over from lens-blind, whatever it holds)
 *   chiudi <analysisId> <phase> [file…]   (the valuation needs none: the five files of its prompt)
 *   stato [<T>…] [--lotto <N>] [--riusa-dataset]
 *   esporta <analysisId>
 *   confronta <T>
 *   consumo <T> <json | file>
 *
 * Phases: update, valuation, report1, report2, lens-blind:<angle>, lens-reconcile:<angle>,
 * lens-final:<angle>. Stdout is the command's JSON and nothing else; an error goes to stderr
 * with exit code 1.
 *
 * Without `--produzione` every command works on the isolated database outside the repository
 * (target.ts). The database is chosen HERE, before any module of the app is loaded: lib/db.ts
 * reads its URL when it is imported, so `commands` is imported after `useTarget`, and never at
 * the top of this file.
 */
import path from "node:path";
import { REPO_ROOT, useTarget } from "./target";

const VALUE_FLAGS = ["--parte", "--dataset", "--ms", "--ricerche", "--modello", "--salta", "--lotto"] as const;
type ValueFlag = (typeof VALUE_FLAGS)[number];

/** The operands, the flags with a value (`--salta` may repeat) and the bare flags. */
function parseArgs(argv: string[]) {
  const operands: string[] = [];
  const values = new Map<ValueFlag, string[]>();
  const flags = new Set<string>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const valueFlag = VALUE_FLAGS.find((flag) => flag === arg);
    if (valueFlag) {
      const value = argv[++i];
      if (value === undefined || value.startsWith("--")) throw new Error(`${valueFlag} vuole un valore`);
      values.set(valueFlag, [...(values.get(valueFlag) ?? []), value]);
    } else if (arg.startsWith("--")) flags.add(arg);
    else operands.push(arg);
  }
  const one = (flag: ValueFlag) => values.get(flag)?.at(-1);
  const number = (flag: ValueFlag) => (one(flag) === undefined ? undefined : Number(one(flag)));
  return { operands, flags, one, number, all: (flag: ValueFlag) => values.get(flag) ?? [] };
}

async function main(argv: string[]): Promise<object> {
  const args = parseArgs(argv);
  const [command, first, second, ...rest] = args.operands;
  const target = useTarget(argv);
  // Loaded only now: the environment already names this target's database.
  const commands = await import("./commands");
  const ctx = { target, workDir: path.join(REPO_ROOT, "out", "deep-value") };
  const need = (value: string | undefined, what: string): string => value ?? commands.usage(what);

  switch (command) {
    case "prepara":
      return commands.prepara(ctx, { confermato: args.flags.has("--confermato") });
    case "quotazione":
      return commands.quotazione(ctx, need(first, "quotazione <T>"));
    case "scarica":
      return commands.scarica(ctx, need(first, "scarica <T> <url>"), need(second, "scarica <T> <url>"), { parte: args.one("--parte") });
    case "ricerca-prompt":
      return commands.ricercaPrompt(ctx, need(first, "ricerca-prompt <T> <parte>"), need(second, "ricerca-prompt <T> <parte>"));
    case "profilo":
      return commands.profilo(ctx, need(first, "profilo <T> <profilo>"), need(second, "profilo <T> <profilo>"), { dataset: args.one("--dataset") });
    case "misura":
      return commands.misura(ctx, need(first, "misura <T> <parte> --ms <n>"), need(second, "misura <T> <parte> --ms <n>"), { ms: args.number("--ms"), ricerche: args.number("--ricerche") });
    case "ricerca-chiudi":
      return commands.ricercaChiudi(ctx, need(first, "ricerca-chiudi <T> --modello <m>"), { modello: args.one("--modello"), salta: args.all("--salta") });
    case "avvia":
      return commands.avvia(ctx, need(first, "avvia <T> <datasetId> --modello <m>"), need(second, "avvia <T> <datasetId> --modello <m>"), { modello: args.one("--modello") });
    case "prompt":
      return commands.prompt(ctx, need(first, "prompt <analysisId> <fase>"), need(second, "prompt <analysisId> <fase>"), { rifai: args.flags.has("--rifai") });
    case "chiudi":
      return commands.chiudi(ctx, need(first, "chiudi <analysisId> <fase> [file…]"), need(second, "chiudi <analysisId> <fase> [file…]"), rest);
    case "stato":
      return commands.stato(ctx, args.operands.slice(1), { lotto: args.one("--lotto"), riusaDataset: args.flags.has("--riusa-dataset") });
    case "esporta":
      return commands.esporta(ctx, need(first, "esporta <analysisId>"));
    case "confronta":
      return commands.confronta(ctx, need(first, "confronta <T>"));
    case "consumo":
      return commands.consumo(ctx, need(first, "consumo <T> <json>"), need(second, "consumo <T> <json>"));
    default:
      return commands.usage("<comando> …: prepara, quotazione, scarica, ricerca-prompt, profilo, misura, ricerca-chiudi, avvia, prompt, chiudi, stato, esporta, confronta, consumo");
  }
}

main(process.argv.slice(2)).then(
  (result) => {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    // The libSQL client keeps the process alive; everything is written by now.
    process.exit(0);
  },
  (err) => {
    process.stderr.write(`[deep-value] ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
);
