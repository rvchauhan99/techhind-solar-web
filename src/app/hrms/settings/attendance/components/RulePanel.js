import FormSection from "@/components/common/FormSection";

/** "What this means" card beside the fields. It follows the values on the screen. */
export default function RulePanel({ title, description, children }) {
  return (
    <FormSection variant="card" title={title} description={description} className="lg:sticky lg:top-0">
      {children}
    </FormSection>
  );
}

/** Name on the left, its rule on the right. */
export function RuleRows({ rows }) {
  return (
    <dl className="divide-y divide-border text-sm">
      {rows.map(([name, rule]) => (
        <div key={name} className="grid gap-x-3 gap-y-0.5 py-2 first:pt-0 last:pb-0 sm:grid-cols-[7rem_minmax(0,1fr)]">
          <dt className="font-semibold text-[#1b365d]">{name}</dt>
          <dd className="text-muted-foreground">{rule}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Numbered steps, in the order they happen. */
export function RuleSteps({ steps }) {
  return (
    <ol className="space-y-2 text-sm">
      {steps.map((step, i) => (
        <li key={i} className="flex gap-2">
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#00823b] text-[11px] font-bold text-white">
            {i + 1}
          </span>
          <span className="text-muted-foreground">{step}</span>
        </li>
      ))}
    </ol>
  );
}
