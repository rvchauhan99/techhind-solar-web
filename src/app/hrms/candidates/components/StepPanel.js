"use client";

import FormSection from "@/components/common/FormSection";
import { Button } from "@/components/ui/button";
import { preventEnterSubmit } from "@/lib/preventEnterSubmit";

/** Frame of the current step: what to do, the form, one main button and why it is not ready yet. */
export default function StepPanel({ title, help, children, button, onNext, busy, missing, onHold, canEdit = true, extra }) {
  const why = !canEdit
    ? "You do not have permission for this step."
    : onHold
      ? "On hold. Press Resume to continue."
      : missing;
  return (
    <FormSection variant="card" title={title} description={help}>
      <form
        onKeyDown={preventEnterSubmit}
        onSubmit={(e) => {
          e.preventDefault();
          if (!why && !busy) onNext();
        }}
      >
        <fieldset disabled={onHold || !canEdit} className="min-w-0 space-y-3">
          {children}
        </fieldset>
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <Button type="submit" size="lg" loading={busy} disabled={Boolean(why) || busy}>
            {button}
          </Button>
          {canEdit && !onHold ? extra : null}
          {why ? (
            <span role="status" className="text-sm text-muted-foreground">
              {why}
            </span>
          ) : null}
        </div>
      </form>
    </FormSection>
  );
}
