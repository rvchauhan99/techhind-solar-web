/**
 * Normalize a paginated list API envelope into `{ items, total, pages, meta }`.
 * Handles both `{ result: { data, meta } }` and `{ data, meta }` shapes.
 */
export function normalizePagedResponse(res, limit) {
  const payload = res?.result ?? res?.data ?? res;
  const rows = Array.isArray(payload) ? payload : payload?.data ?? [];
  const items = Array.isArray(rows) ? rows : [];
  const meta = Array.isArray(payload) ? null : payload?.meta ?? null;
  const size = Number(limit) || items.length || 1;
  const total = Number(meta?.total ?? items.length);
  const pages = Number(meta?.pages ?? Math.ceil(total / size));
  return { items, total, pages, meta };
}
