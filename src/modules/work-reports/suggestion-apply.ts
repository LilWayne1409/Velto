export type SuggestionChange = { key: string; current: string; proposed: string };

export function planReportSuggestions(changes: SuggestionChange[]) {
  const ready: SuggestionChange[] = [];
  const conflicts: SuggestionChange[] = [];
  for (const change of changes) {
    if (!change.proposed || change.current === change.proposed) continue;
    if (change.current.length) conflicts.push(change);
    else ready.push(change);
  }
  return { ready, conflicts };
}

export function canReplaceSuggestion(current: string, expected: string, proposed: string, maxLength: number) {
  return current === expected && proposed.length <= maxLength;
}
