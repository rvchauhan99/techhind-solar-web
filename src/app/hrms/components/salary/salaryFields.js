/** Salary annexure fields. The `ctc_employer_*` columns hold the EMPLOYEE's share (old names). */
export const EARNINGS = [
  { field: "basic_salary_per_month", label: "Basic" },
  { field: "hra_per_month", label: "HRA" },
  { field: "conveyance_allow_per_month", label: "Conveyance" },
  { field: "medical_allow_per_month", label: "Medical" },
  { field: "other_allow_per_month", label: "Other allowance" },
];
export const EMPLOYEE_PF = "ctc_employer_pf_contribution_per_month";
export const EMPLOYER_PF = "employer_pf_contribution_per_month";
export const EMPLOYER_CONTRIBUTION = [
  { field: EMPLOYER_PF, label: "Employer PF" },
  { field: "employer_esic_contribution_per_month", label: "Employer ESI" },
];
export const DEDUCTIONS = [
  { field: EMPLOYEE_PF, label: "Employee PF" },
  { field: "ctc_employer_esic_contribution_per_month", label: "Employee ESI" },
  { field: "pt_per_month", label: "Professional tax" },
];
export const COMPONENTS = [...EARNINGS, ...EMPLOYER_CONTRIBUTION, ...DEDUCTIONS];

export const labelOf = (field) => COMPONENTS.find((c) => c.field === field)?.label || field;

export const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export const rupees = (v) => `₹ ${num(v).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** "2026-08" as "Aug 2026". */
export function monthLabel(key) {
  const m = String(key || "").match(/^(\d{4})-(\d{2})/);
  if (!m) return "";
  return new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
}

/** Gross, CTC and take-home of a saved or calculated annexure. */
export function salaryTotals(row) {
  if (!row) return { gross: 0, employer: 0, deductions: 0, ctc: 0, net: 0 };
  const gross = num(row.total_a);
  const employer = num(row.total_b);
  return {
    gross,
    employer,
    deductions: num(row.total_c),
    ctc: gross + employer,
    net: num(row.net_take_home),
  };
}
