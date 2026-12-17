// Ranks parallel solver outputs and computes minimal-disruption diffs for late RSVPs

export function selectBestCandidate(candidates) {
  if (!candidates || candidates.length === 0) {
    throw new Error("No solver candidates provided to selectBestCandidate.");
  }

  const ranked = [...candidates].sort((a, b) => {
    const hardDiff = a.evaluation.hardViolationsCount - b.evaluation.hardViolationsCount;
    if (hardDiff !== 0) return hardDiff;

    const scoreDiff = a.evaluation.totalScore - b.evaluation.totalScore;
    if (scoreDiff !== 0) return scoreDiff;

    return (a.solveTimeMs || 0) - (b.solveTimeMs || 0);
  });

  const comparison = ranked.map((c) => ({
    strategy: c.strategyUsed,
    totalScore: c.evaluation.totalScore,
    hardConflicts: c.evaluation.hardViolationsCount,
    warmthMatchPercent: c.evaluation.metrics.warmthMatchPercent,
    guestsMoved: c.evaluation.metrics.guestsMoved,
    solveTimeMs: c.solveTimeMs,
  }));

  return {
    winner: ranked[0],
    comparison,
  };
}

export function computePlanDiff(tables, groups, previousAssignments, nextAssignments) {
  if (!previousAssignments) {
    return {
      isReSolve: false,
      newlySeated: [],
      moves: [],
      tablesChanged: [],
      guestsMoved: 0,
      groupsMoved: 0,
      untouchedTablesCount: tables.length,
      summaryText: "Initial seating plan generated.",
    };
  }

  const tableLabelMap = new Map(tables.map((t) => [t.id, t.label]));
  const newlySeated = [];
  const moves = [];
  const changedTablesSet = new Set();

  let guestsMoved = 0;
  let newGuestsTotal = 0;

  for (const group of groups) {
    const oldTableId = previousAssignments[group.id];
    const newTableId = nextAssignments[group.id];

    if (!oldTableId && newTableId) {
      newGuestsTotal += group.size;
      changedTablesSet.add(newTableId);
      newlySeated.push({
        groupId: group.id,
        groupName: group.name,
        size: group.size,
        toTableId: newTableId,
        toLabel: tableLabelMap.get(newTableId) || newTableId,
      });
    } else if (oldTableId && newTableId && oldTableId !== newTableId) {
      guestsMoved += group.size;
      changedTablesSet.add(oldTableId);
      changedTablesSet.add(newTableId);
      moves.push({
        groupId: group.id,
        groupName: group.name,
        size: group.size,
        fromTableId: oldTableId,
        fromLabel: tableLabelMap.get(oldTableId) || oldTableId,
        toTableId: newTableId,
        toLabel: tableLabelMap.get(newTableId) || newTableId,
      });
    }
  }

  const tablesChanged = Array.from(changedTablesSet);
  const untouchedTablesCount = tables.length - tablesChanged.length;

  const summaryText =
    newlySeated.length > 0
      ? `Fitted ${newlySeated.length} late RSVP (${newGuestsTotal} guests). Only ${moves.length} existing families (${guestsMoved} guests) moved — ${untouchedTablesCount} of ${tables.length} tables stayed untouched.`
      : `Re-optimized plan: ${moves.length} families (${guestsMoved} guests) moved — ${untouchedTablesCount} of ${tables.length} tables stayed untouched.`;

  return {
    isReSolve: true,
    newlySeated,
    moves,
    tablesChanged,
    guestsMoved,
    groupsMoved: moves.length,
    untouchedTablesCount,
    summaryText,
  };
}