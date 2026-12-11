/**
 * utils/mongooseLean.js — Applies select/sort/limit/lean to Mongoose queries
 * while staying compatible with minimal unit-test mocks that resolve directly.
 */
async function execQuery(query, { select, sort, skip, limit, lean = true } = {}) {
  if (!query) return query;
  let q = query;
  if (select && typeof q.select === 'function') q = q.select(select);
  if (sort && typeof q.sort === 'function') q = q.sort(sort);
  if (skip && typeof q.skip === 'function') q = q.skip(skip);
  if (limit && typeof q.limit === 'function') q = q.limit(limit);
  if (lean && typeof q.lean === 'function') q = q.lean();
  return q;
}

module.exports = { execQuery };
