"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

// This thin Client Component wrapper is needed because `ssr: false`
// is not allowed in Server Components (Next.js 15+).
const FloatingNotificationWidget = dynamic(
    () => import("./FloatingNotificationWidget"),
    { ssr: false }
);

export default function FloatingNotificationWidgetLoader() {
    // Candidates fill the careers pages without a login: staff notifications do not belong there.
    if (usePathname()?.startsWith("/careers")) return null;
    return <FloatingNotificationWidget />;
}
