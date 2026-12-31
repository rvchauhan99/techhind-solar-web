import SalaryNotice from "./SalaryNotice";
import { rupees } from "./salaryFields";

/** What the Salary Rules did or expect for the salary being typed. */
export default function SalaryRuleNotices({ preview }) {
  if (!preview) return null;
  return (
    <>
      {preview.pf_compulsory ? (
        <SalaryNotice>
          PF can be switched off only from a CTC of {rupees(preview.rules?.pf_optional_from_ctc)} per month, so PF is
          applied here.
        </SalaryNotice>
      ) : null}
      {preview.below_minimum && !preview.error ? (
        <SalaryNotice tone="warning">
          The CTC of {rupees(preview.ctc_per_month)} is below the minimum of {rupees(preview.minimum_ctc)} per month in
          the Salary Rules.
        </SalaryNotice>
      ) : null}
    </>
  );
}
