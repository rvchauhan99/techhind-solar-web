"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { readListingQuery, saveListingQuery } from "@/utils/listingMemory";

function ListingMemoryInner({ path, getDefaultQuery, children }) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (pathname !== path) return;
    if (search) {
      saveListingQuery(path, search);
      setReady(true);
      return;
    }
    const query = readListingQuery(path) ?? getDefaultQuery?.() ?? "";
    // replace, not push: browser Back must leave the listing in one step.
    if (query) router.replace(`${path}?${query}`);
    else setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, pathname, search, router]);

  return ready ? children : null;
}

/**
 * Remembers a listing's filters. A URL with a query always wins (browser Back, drill-down links);
 * a bare URL (menu, Cancel, page Back) gets the last query of this tab.
 * The page inside must use `useListingQueryState({ remember: true })`.
 *
 * @param {string} path - listing pathname, e.g. "/inquiry"
 * @param {() => string} [getDefaultQuery] - query for the first visit in this tab
 */
export default function ListingMemory(props) {
  return (
    <Suspense fallback={null}>
      <ListingMemoryInner {...props} />
    </Suspense>
  );
}
