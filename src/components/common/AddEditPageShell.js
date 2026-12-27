"use client";

import Container from "@/components/container";
import { cn } from "@/lib/utils";
import { usePageHeader } from "@/components/layout/nav/NavContext";

/**
 * Standard shell for add/edit form pages. The title and the back-to-list link are shown in the
 * global top bar (breadcrumb + back arrow), so the page starts directly with its form.
 *
 * @param {string} title - Page title (e.g. "Add New Inquiry", "Edit Order - 1234")
 * @param {string} listHref - Link to list page (e.g. "/inquiry", "/order"); `backHref` is accepted as an alias
 * @param {string} listLabel - Label for the list (e.g. "Inquiry", "Order")
 * @param {React.ReactNode} children - Form or page content
 * @param {string} [className] - Optional class for the container
 */
export default function AddEditPageShell({
  title,
  listHref,
  backHref,
  listLabel,
  children,
  className,
}) {
  usePageHeader({ title, crumb: title, backHref: listHref || backHref, backLabel: listLabel });

  return (
    <Container className={cn("flex flex-col gap-2 min-h-full flex-1", className)}>
      <div className="flex-1 min-h-0 flex flex-col">{children}</div>
    </Container>
  );
}
