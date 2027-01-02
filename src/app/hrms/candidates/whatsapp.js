import { toastErrorFromApi, toastInfo } from "@/utils/toast";
import * as hrmsService from "@/services/hrmsService";
import { formatDateTime, fullName } from "./candidateView";

/** Open WhatsApp with the interview form link, or with the interview time once the form is filled. */
export async function openWhatsApp(row) {
  const mobile = String(row?.mobile || "").replace(/\D/g, "");
  if (!mobile) {
    toastInfo("Mobile number missing");
    return;
  }
  const position = row.position_title || row.position?.title || "the open role";
  let text = `Hi ${fullName(row)}, thank you for applying for ${position}.`;
  if (row.is_form_filled) {
    const next = (row.interview_schedules || []).find((s) => s.status === "scheduled");
    if (next) text = `Hi ${fullName(row)}, your interview for ${position} is scheduled on ${formatDateTime(next.scheduled_at)}.${next.meet_link ? ` Meeting link: ${next.meet_link}` : ""}${next.mode === "in_person" && next.location ? ` Address: ${next.location}.` : ""} Please confirm.`;
  } else {
    try {
      const res = await hrmsService.getCandidateFormLink({ candidate_id: row.id, site_url: window.location.origin });
      const url = (res?.result ?? res?.data ?? res)?.url;
      if (url) text += ` Please complete the interview form: ${url}`;
    } catch (err) {
      toastErrorFromApi(err, "Could not load the form link");
      return;
    }
  }
  const phone = mobile.length === 10 ? `91${mobile}` : mobile;
  window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
}
