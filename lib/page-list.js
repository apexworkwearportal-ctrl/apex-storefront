// Page numbers for a pager, with gaps: 1 2 3 4 … 28 / 1 … 15 16 17 … 28 / 1 … 25 26 27 28.
// Short lists (7 pages or fewer) show every number. "…" marks a gap.
export function pageList(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  let from;
  let to;
  if (current <= 3) { from = 1; to = 4; }
  else if (current >= total - 2) { from = total - 3; to = total; }
  else { from = current - 1; to = current + 1; }
  const out = [];
  if (from > 1) out.push(1);
  if (from === 3) out.push(2); else if (from > 3) out.push("…"); // a gap never hides just one page
  for (let i = from; i <= to; i++) out.push(i);
  if (to === total - 2) out.push(total - 1); else if (to < total - 2) out.push("…");
  if (to < total) out.push(total);
  return out;
}
