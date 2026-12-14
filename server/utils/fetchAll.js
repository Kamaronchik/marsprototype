// Supabase gives at most 1000 rows per request and does not say that it cut the list.
// A sum over such a list is silently too small. fetchAll asks page after page until the end.
//
// Use it for lists of the whole school over a period (payments of a year, attendance of all groups).
// makeQuery must build a NEW query each time and sort it by a unique column (usually id),
// so the pages do not overlap:
//   fetchAll(() => supabase.from('payments').select('amount').gte('paid_at', since).order('id'))
// The answer has the same shape as a normal query: { data, error }.
const PAGE_SIZE = 1000;

const fetchAll = async (makeQuery) => {
  const rows = [];
  for (let start = 0; ; start += PAGE_SIZE) {
    const { data, error } = await makeQuery().range(start, start + PAGE_SIZE - 1);
    if (error) return { data: null, error };
    rows.push(...data);
    if (data.length < PAGE_SIZE) return { data: rows, error: null };
  }
};

module.exports = { fetchAll, PAGE_SIZE };
