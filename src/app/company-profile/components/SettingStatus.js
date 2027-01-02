import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const LOOK = {
    active: { badge: "success", box: "border-emerald-300 bg-emerald-50/50" },
    problem: { badge: "destructive", box: "border-red-300 bg-red-50/50" },
    pending: { badge: "accent", box: "border-amber-300 bg-amber-50/50" },
    off: { badge: "secondary", box: "border-gray-200 bg-white" },
};

/**
 * Saved state of a setting: what it is, whether it works now, and its saved values.
 * @param {"active"|"problem"|"pending"|"off"} state
 * @param {Array<[string, import("react").ReactNode]>} [rows] - Label and value; empty values are left out
 * @param {import("react").ReactNode} [children] - Buttons
 */
export default function SettingStatus({ title, state, label, text, rows = [], children }) {
    const shown = rows.filter(([, value]) => value);
    return (
        <section className={cn("max-w-4xl space-y-4 rounded-lg border p-4", LOOK[state].box)}>
            <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-gray-900">{title}</h3>
                    <Badge variant={LOOK[state].badge}>{label}</Badge>
                </div>
                <p className="text-sm text-gray-700">{text}</p>
            </div>
            {shown.length > 0 && (
                <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                    {shown.map(([name, value]) => (
                        <div key={name} className="min-w-0">
                            <dt className="text-xs text-gray-500">{name}</dt>
                            <dd className="break-words text-sm font-medium text-gray-900">{value}</dd>
                        </div>
                    ))}
                </dl>
            )}
            {children}
        </section>
    );
}
