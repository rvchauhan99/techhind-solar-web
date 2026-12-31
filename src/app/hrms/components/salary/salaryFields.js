/**
 * Salary annexure fields. The `ctc_employer_*` columns hold the EMPLOYEE's share (old names).
 * `optional` rows are left out where nothing can be typed and the amount is 0.
 */
export const EARNINGS = [
  { field: "basic_salary_per_month", label: "Basic" },
  { field: "hra_per_month", label: "HRA" },
  { field: "conveyance_allow_per_month", label: "Conveyance" },
  { field: "medical_allow_per_month", label: "Medical", optional: true },
  { field: "other_allow_per_month", label: "Other allowance", optional: true },
];
export const EMPLOYEE_PF = "ctc_employer_pf_contribution_per_month";
export const EMPLOYER_PF = "employer_pf_contribution_per_month";
export const EMPLOYER_CONTRIBUTION = [
  { field: EMPLOYER_PF, label: "Employer PF" },
  { field: "employer_esic_contribution_per_month", label: "Employer ESI" },
  { field: "leave_encashment_per_month", label: "Leave encashment", optional: true },
  { field: "bonus_per_month", label: "Bonus", optional: true },
  { field: "insurance_per_month", label: "Insurance", optional: true },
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

const WAGES = { basic: "Basic", gross: "gross", labour_code: "Labour Code wages" };

/** How each amount is worked out by the Salary Rules, in a few words: { field: text }. */
export function ruleHints(rules, { pf = true, isIntern = false } = {}) {
  if (!rules || isIntern) return {};
  const salary = rules.pct_basis === "ctc" ? "CTC" : "gross";
  const minBasic = num(pf ? rules.min_basic : rules.min_basic_without_pf);
  const pfOf = `${WAGES[rules.pf_wage_base]}, up to ${rupees(rules.pf_wage_ceiling)}`;
  const esiOf = `${WAGES[rules.esi_wage_base]}, if ${rules.esi_limit_inclusive ? "up to" : "below"} ${rupees(rules.esi_wage_ceiling)}`;
  const fixed = (amount) => (num(amount) > 0 ? "Fixed amount" : "");
  return {
    basic_salary_per_month: `${num(rules.basic_pct)}% of ${salary}${minBasic > 0 ? `, minimum ${rupees(minBasic)}` : ""}`,
    hra_per_month: `${num(rules.hra_pct)}% of ${rules.hra_base === "basic" ? "Basic" : salary}`,
    conveyance_allow_per_month:
      rules.conveyance_type === "percent"
        ? `Up to ${num(rules.conveyance_pct)}% of ${salary}, from what is left`
        : fixed(rules.conveyance_amount),
    medical_allow_per_month: fixed(rules.medical_amount),
    other_allow_per_month: "What is left of the gross",
    [EMPLOYER_PF]: pf ? `${num(rules.pf_employer_pct)}% of ${pfOf}` : "PF is off",
    employer_esic_contribution_per_month: `${num(rules.esi_employer_pct)}% of ${esiOf}`,
    leave_encashment_per_month:
      num(rules.leave_encashment_days) > 0
        ? `CTC ÷ ${num(rules.leave_encashment_divisor)} × ${num(rules.leave_encashment_days)}`
        : "",
    bonus_per_month: num(rules.bonus_months) > 0 ? `CTC × ${num(rules.bonus_months)} ÷ 12` : "",
    insurance_per_month: fixed(rules.insurance_amount),
    [EMPLOYEE_PF]: pf ? `${num(rules.pf_employee_pct)}% of ${pfOf}` : "PF is off",
    ctc_employer_esic_contribution_per_month: `${num(rules.esi_employee_pct)}% of ${esiOf}`,
    pt_per_month: "By the state of the branch",
  };
}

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
