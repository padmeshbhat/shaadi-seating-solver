// Feasibility validator and constraint-penalty scorer for seating plans

export function validateFeasibility(tables, groups) {
  const errors = [];

  const totalSeats = tables.reduce((sum, t) => sum + t.capacity, 0);
  const totalGuests = groups.reduce((sum, g) => sum + g.size, 0);
  if (totalGuests > totalSeats) {
    errors.push(`Not enough seats: ${totalGuests} guests need seats, but hall only has ${totalSeats}.`);
  }

  const wheelchairSeats = tables
    .filter((t) => t.wheelchairAccessible)
    .reduce((sum, t) => sum + t.capacity, 0);
  const wheelchairGuests = groups
    .filter((g) => g.needsWheelchair)
    .reduce((sum, g) => sum + g.size, 0);
  if (wheelchairGuests > wheelchairSeats) {
    errors.push(`Not enough wheelchair seats: ${wheelchairGuests} needed, only ${wheelchairSeats} available.`);
  }

  const nonDraughtySeats = tables
    .filter((t) => t.zone !== "DRAUGHTY_EXIT")
    .reduce((sum, t) => sum + t.capacity, 0);
  const elderlyGuests = groups
    .filter((g) => g.hasElderly)
    .reduce((sum, g) => sum + g.size, 0);
  if (elderlyGuests > nonDraughtySeats) {
    errors.push(`Not enough non-draughty seats for elderly guests: ${elderlyGuests} needed, ${nonDraughtySeats} available.`);
  }

  const maxTableCapacity = Math.max(...tables.map((t) => t.capacity), 0);
  for (const group of groups) {
    if (group.size > maxTableCapacity) {
      errors.push(`${group.name} (${group.size} guests) exceeds max table capacity (${maxTableCapacity}).`);
    }
  }

  return {
    feasible: errors.length === 0,
    errors,
    summary: { totalSeats, totalGuests, wheelchairSeats, wheelchairGuests, elderlyGuests },
  };
}

export function evaluatePlan(tables, groups, assignments, options = {}) {
  const {
    previousAssignments = null,
    movePenaltyPerGuest = 0,
    warmthWeight = 1,
    conflictWeight = 1,
    detailed = true,
  } = options;

  const tableMap = new Map(tables.map((t) => [t.id, t]));
  const groupMap = new Map(groups.map((g) => [g.id, g]));
  const tableOccupancy = new Map();

  let hardScore = 0;
  let softScore = 0;
  let moveScore = 0;
  let hardViolationsCount = 0;

  let highPriorityGuests = 0;
  let highPriorityInWarm = 0;
  let guestsMoved = 0;
  let groupsMoved = 0;

  const violations = [];
  const tableViolations = {};

  const addHardViolation = (tableId, message) => {
    hardViolationsCount++;
    if (!detailed) return;
    violations.push(message);
    if (tableId) {
      if (!tableViolations[tableId]) tableViolations[tableId] = [];
      tableViolations[tableId].push(message);
    }
  };

  const checkedFeuds = new Set();
  const checkedAffinities = new Set();

  for (const group of groups) {
    const tableId = assignments[group.id];
    const table = tableMap.get(tableId);

    if (!table) {
      hardScore += 10000;
      addHardViolation(null, `${group.name} is not assigned to a valid table.`);
      continue;
    }

    tableOccupancy.set(tableId, (tableOccupancy.get(tableId) || 0) + group.size);

    if (group.needsWheelchair && !table.wheelchairAccessible) {
      hardScore += 10000;
      addHardViolation(tableId, `${group.name} needs wheelchair access (${table.label} is not accessible).`);
    }

    if (group.hasElderly && table.zone === "DRAUGHTY_EXIT") {
      hardScore += 10000;
      addHardViolation(tableId, `${group.name} has elderly guests seated in the cold Draughty Exit (${table.label}).`);
    }

    if (group.warmthPriority === 3) {
      highPriorityGuests += group.size;
      if (table.zone === "WARM_INDOOR") {
        highPriorityInWarm += group.size;
      } else if (table.zone === "SEMI_COVERED") {
        softScore += 25 * warmthWeight;
      } else {
        softScore += 80 * warmthWeight;
      }
    } else if (group.warmthPriority === 2) {
      if (table.zone === "SEMI_COVERED") softScore += 8 * warmthWeight;
      if (table.zone === "DRAUGHTY_EXIT") softScore += 30 * warmthWeight;
    }

    if (group.hasElderly && table.nearDJ) {
      softScore += 45;
    }

    // Symmetric feud check (deduplicated via sorted pair key)
    for (const rivalId of group.keepApartFrom || []) {
      if (!groupMap.has(rivalId)) continue;
      const pairKey = group.id < rivalId ? `${group.id}|${rivalId}` : `${rivalId}|${group.id}`;
      if (checkedFeuds.has(pairKey)) continue;
      checkedFeuds.add(pairKey);

      if (assignments[rivalId] === tableId) {
        hardScore += 10000 * conflictWeight;
        const rival = groupMap.get(rivalId);
        addHardViolation(tableId, `Conflict at ${table.label}: ${group.name} & ${rival.name} must be kept apart.`);
      }
    }

    // Soft affinity check using Manhattan grid distance
    for (const friendId of group.sitNear || []) {
      if (!groupMap.has(friendId)) continue;
      const pairKey = group.id < friendId ? `${group.id}|${friendId}` : `${friendId}|${group.id}`;
      if (checkedAffinities.has(pairKey)) continue;
      checkedAffinities.add(pairKey);

      const friendTable = tableMap.get(assignments[friendId]);
      if (friendTable) {
        const dist = Math.abs(table.row - friendTable.row) + Math.abs(table.col - friendTable.col);
        if (dist > 1) softScore += dist * 6;
      }
    }

    // Late RSVP re-solve inertia penalty
    if (previousAssignments && previousAssignments[group.id] && previousAssignments[group.id] !== tableId) {
      guestsMoved += group.size;
      groupsMoved += 1;
      moveScore += movePenaltyPerGuest * group.size;
    }
  }

  for (const table of tables) {
    const used = tableOccupancy.get(table.id) || 0;
    if (used > table.capacity) {
      hardScore += 10000 * (used - table.capacity);
      addHardViolation(table.id, `${table.label} is over capacity (${used}/${table.capacity} seats).`);
    }
  }

  const totalScore = hardScore + softScore + moveScore;
  const warmthMatchPercent =
    highPriorityGuests === 0 ? 100 : Math.round((highPriorityInWarm / highPriorityGuests) * 100);

  return {
    totalScore,
    hardScore,
    softScore,
    moveScore,
    hardViolationsCount,
    violations,
    tableViolations,
    metrics: {
      warmthMatchPercent,
      guestsMoved,
      groupsMoved,
    },
  };
}