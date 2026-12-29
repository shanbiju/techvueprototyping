/**
 * Finds synced cases whose folder is no longer on the drive.
 *
 * Returns nothing unless the scan saw everything: an unplugged drive, an unreadable folder or
 * a file still being copied must never look like a deletion.
 */
export function findRemovedCases(syncedPaths, currentCases, { watchRoot, scannedTops, complete }) {
  if (!complete || currentCases.length === 0) return [];
  const current = new Set(currentCases.map((c) => c.folder_path));
  const prefixes = scannedTops.map((top) => `${watchRoot.replace(/\\+$/, '')}\\${top}\\`);
  return syncedPaths.filter((p) => !current.has(p) && prefixes.some((prefix) => p.startsWith(prefix)));
}
