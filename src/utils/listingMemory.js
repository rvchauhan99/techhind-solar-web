/**
 * Last state of each listing, kept for this browser tab only (sessionStorage), so the
 * filters and page come back after opening a form or another screen.
 *
 * - listing-query: listings that keep their filters in the URL (`ListingMemory`)
 * - listing-state: listings that keep them in component state (`useListTableState`, HRMS)
 */
const PREFIX = "listing-query:";
const STATE_PREFIX = "listing-state:";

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

/** @returns {any} saved value, or null when nothing was saved */
export function readListingState(key) {
  try {
    return JSON.parse(sessionStorage.getItem(STATE_PREFIX + key));
  } catch {
    return null;
  }
}

/** Pass null to forget the listing. */
export function saveListingState(key, value) {
  try {
    if (value == null) sessionStorage.removeItem(STATE_PREFIX + key);
    else sessionStorage.setItem(STATE_PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage blocked: the listing just opens with its defaults.
  }
}

/**
 * Before opening a listing from a dashboard card: it must show exactly the card's filters,
 * so everything remembered for that listing is dropped first.
 */
export function presetListingFilters(path, filters) {
  try {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith(`${STATE_PREFIX}${path}#`))
      .forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // Nothing to clear.
  }
  saveListingState(path, { filters });
}

/** Called when the session ends, so the next user does not get these filters. */
export function clearListingQueries() {
  try {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith(PREFIX) || k.startsWith(STATE_PREFIX))
      .forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // Nothing to clear.
  }
}
