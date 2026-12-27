import { redirect } from "next/navigation";

/** There is one candidate page now; old links to the edit screen open it. */
export default async function HrmsCandidateEditRedirect({ params }) {
  const { id } = await params;
  redirect(`/hrms/candidates/${id}`);
}
