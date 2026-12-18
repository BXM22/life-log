// Words for an island picture, so the same facts are on screen as text and in the canvas aria-label.
// Pure. Input is the { land, water, unknown } count from islandSummary.
const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

export function islandWords(s) {
  const land = s?.land || 0; const water = s?.water || 0; const unknown = s?.unknown || 0;
  if (!land && !water && !unknown) return 'No days to show yet';
  const parts = [`${days(land)} on land`, `${days(water)} under water`];
  if (unknown) parts.push(`${days(unknown)} not on this phone`);
  return parts.join(', ');
}
