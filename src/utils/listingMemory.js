/**
 * Last query string of each listing, kept for this browser tab only (sessionStorage).
 * The menu links to a listing without a query, so this is what brings the filters back.
 */
const PREFIX = "listing-query:";

/** @returns {string|null} saved query without "?", or null when the listing was never opened */
export function readListingQuery(path) {
  try {
    return sessionStorage.getItem(PREFIX + path);
  } catch {
    return null;
  }
}

export function saveListingQuery(path, query) {
  try {
    sessionStorage.setItem(PREFIX + path, query || "");
  } catch {
    // Storage blocked: filters still live in the URL.
  }
}

/** Called when the session ends, so the next user does not get these filters. */
export function clearListingQueries() {
  try {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // Nothing to clear.
  }
}
