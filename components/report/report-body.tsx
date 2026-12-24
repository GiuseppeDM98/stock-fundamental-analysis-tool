import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

// Canonical Markdown report renderer — the single place the `prose` class
// string lives (previously duplicated near-identically in 2 components with
// a violet/sky accent inconsistency between them). Uses the `report` named
// typography variant (tailwind.config.ts) for equity-research-style section
// dividers on every `## N. Title` heading the AI emits. In print app/print.css swaps the
// variant's text colours for dark ones, so this component goes inside `.print-report`.
//
// On a phone a table wider than the card scrolls inside its own box and a long address in the
// text breaks (in a cell it widens the table), so the page itself never moves sideways. The box carries the table's own margins (they would
// not collapse with the paragraphs' from inside it).
const components: Components = {
  table: ({ node: _node, ...props }) => (
    <div className="report-table my-[1.8em] overflow-x-auto print:overflow-visible">
      <table {...props} className="my-0!" />
    </div>
  ),
};

export default function ReportBody({ markdown }: { markdown: string }) {
  return (
    <div className="prose prose-invert prose-report prose-sm max-w-none break-words">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{markdown}</ReactMarkdown>
    </div>
  );
}
