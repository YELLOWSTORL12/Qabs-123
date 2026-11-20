/**
 * Synthetic, offline identity-conflict rehearsal. Not a migration tool.
 * Accepts fixtures supplied by the caller; never reads or writes a database.
 * Results contain array positions only, not email addresses, IDs or credentials.
 */
export function planAccountRehearsal(source, destination) {
  if (!Array.isArray(source) || !Array.isArray(destination)) throw new TypeError('fixtures_required');
  const normalize = (row) => {
    if (!row || typeof row.id !== 'string' || !row.id.trim() || typeof row.email !== 'string' || !row.email.trim())
      throw new TypeError('invalid_fixture');
    return { id: row.id.trim(), email: row.email.trim().toLowerCase() };
  };
  const src = source.map(normalize), dst = destination.map(normalize);
  const occurrences = (rows, field) => {
    const m = new Map();
    rows.forEach((row, i) => m.set(row[field], [...(m.get(row[field]) || []), i]));
    return m;
  };
  const srcEmails = occurrences(src, 'email'), srcIds = occurrences(src, 'id');
  const dstEmails = occurrences(dst, 'email'), dstIds = occurrences(dst, 'id');
  if ([...dstEmails.values(), ...dstIds.values()].some(indices => indices.length > 1))
    throw new Error('ambiguous_destination');
  const rows = src.map((row, sourceIndex) => {
    if (srcEmails.get(row.email).length > 1 || srcIds.get(row.id).length > 1)
      return { sourceIndex, status: 'source_conflict' };
    const byEmail = dstEmails.get(row.email)?.[0], byId = dstIds.get(row.id)?.[0];
    if (byEmail === undefined && byId === undefined) return { sourceIndex, status: 'candidate_only' };
    if (byEmail !== undefined && byId !== undefined && byEmail === byId)
      return { sourceIndex, status: 'same_identity_candidate', destinationIndex: byEmail };
    return { sourceIndex, status: 'manual_identity_review' };
  });
  return { rows, conflicts: rows.filter(r => r.status.endsWith('conflict') || r.status === 'manual_identity_review').length };
}
