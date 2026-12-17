// Greedy seeding + Simulated Annealing solver supporting parallel strategies

import { evaluatePlan } from "./evaluator.js";

export const STRATEGIES = {
  WARMTH_FIRST: { name: "WARMTH_FIRST", warmthWeight: 2.0, conflictWeight: 1.0, seed: 101 },
  CONFLICT_FIRST: { name: "CONFLICT_FIRST", warmthWeight: 1.0, conflictWeight: 2.0, seed: 202 },
  BALANCED: { name: "BALANCED", warmthWeight: 1.2, conflictWeight: 1.2, seed: 303 },
};

// Mulberry32 deterministic PRNG for reproducible runs across Lambda workers
function createRng(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildInitialPlan(tables, groups, previousAssignments, strategyName) {
  const assignments = {};
  const tableUsed = new Map(tables.map((t) => [t.id, 0]));
  const unseated = [];

  for (const group of groups) {
    const oldTableId = previousAssignments?.[group.id];
    if (oldTableId && tableUsed.has(oldTableId)) {
      assignments[group.id] = oldTableId;
      tableUsed.set(oldTableId, tableUsed.get(oldTableId) + group.size);
    } else {
      unseated.push(group);
    }
  }

  // Place most-constrained families first
  unseated.sort((a, b) => {
    const difficulty = (g) => {
      let score = 0;
      if (g.needsWheelchair) score += 1000;
      if (g.hasElderly) score += 300;
      score += (g.keepApartFrom?.length || 0) * (strategyName === "CONFLICT_FIRST" ? 250 : 120);
      score += g.warmthPriority * (strategyName === "WARMTH_FIRST" ? 80 : 30);
      score += g.size * 15;
      return score;
    };
    return difficulty(b) - difficulty(a);
  });

  for (const group of unseated) {
    let bestTableId = tables[0].id;
    let bestCost = Infinity;

    for (const table of tables) {
      let cost = 0;
      const newUsed = tableUsed.get(table.id) + group.size;

      if (newUsed > table.capacity) cost += 10000 * (newUsed - table.capacity);
      if (group.needsWheelchair && !table.wheelchairAccessible) cost += 10000;
      if (group.hasElderly && table.zone === "DRAUGHTY_EXIT") cost += 10000;

      for (const rivalId of group.keepApartFrom || []) {
        if (assignments[rivalId] === table.id) cost += 10000;
      }

      if (group.warmthPriority === 3 && table.zone !== "WARM_INDOOR") cost += 40;
      if (group.hasElderly && table.nearDJ) cost += 45;
      cost += (table.capacity - newUsed) * 0.5;

      if (cost < bestCost) {
        bestCost = cost;
        bestTableId = table.id;
      }
    }

    assignments[group.id] = bestTableId;
    tableUsed.set(bestTableId, tableUsed.get(bestTableId) + group.size);
  }

  return assignments;
}

function findConflictedGroupIds(tables, groups, assignments) {
  const tableMap = new Map(tables.map((t) => [t.id, t]));
  const used = new Map();

  for (const g of groups) {
    const tid = assignments[g.id];
    used.set(tid, (used.get(tid) || 0) + g.size);
  }

  const badIds = [];
  for (const g of groups) {
    const tid = assignments[g.id];
    const t = tableMap.get(tid);
    const overfilled = t && (used.get(tid) || 0) > t.capacity;
    const badWheelchair = g.needsWheelchair && t && !t.wheelchairAccessible;
    const badElderly = g.hasElderly && t && t.zone === "DRAUGHTY_EXIT";
    const hasFeud = (g.keepApartFrom || []).some((r) => assignments[r] === tid);

    if (overfilled || badWheelchair || badElderly || hasFeud) {
      badIds.push(g.id);
    }
  }
  return badIds;
}

export function solveSeating(tables, groups, options = {}) {
  const startTime = Date.now();
  const {
    strategy = "BALANCED",
    previousAssignments = null,
    movePenaltyPerGuest = previousAssignments ? 60 : 0,
    iterations = 3500,
  } = options;

  const profile = STRATEGIES[strategy] || STRATEGIES.BALANCED;
  const rng = createRng(profile.seed);

  const fastEvalOptions = {
    previousAssignments,
    movePenaltyPerGuest,
    warmthWeight: profile.warmthWeight,
    conflictWeight: profile.conflictWeight,
    detailed: false,
  };

  let current = buildInitialPlan(tables, groups, previousAssignments, profile.name);
  let currentScore = evaluatePlan(tables, groups, current, fastEvalOptions).totalScore;

  let best = { ...current };
  let bestScore = currentScore;

  let temperature = 400;
  const coolingRate = 0.9985;

  for (let i = 0; i < iterations; i++) {
    let groupA;
    if (currentScore >= 10000 && rng() < 0.5) {
      const badIds = findConflictedGroupIds(tables, groups, current);
      if (badIds.length > 0) {
        const pickedId = badIds[Math.floor(rng() * badIds.length)];
        groupA = groups.find((g) => g.id === pickedId);
      }
    }
    if (!groupA) {
      groupA = groups[Math.floor(rng() * groups.length)];
    }

    const oldTableA = current[groupA.id];
    let groupB = null;
    let oldTableB = null;

    if (rng() < 0.6) {
      const targetTable = tables[Math.floor(rng() * tables.length)];
      if (targetTable.id === oldTableA) continue;
      current[groupA.id] = targetTable.id;
    } else {
      groupB = groups[Math.floor(rng() * groups.length)];
      oldTableB = current[groupB.id];
      if (groupA.id === groupB.id || oldTableA === oldTableB) continue;
      current[groupA.id] = oldTableB;
      current[groupB.id] = oldTableA;
    }

    const nextScore = evaluatePlan(tables, groups, current, fastEvalOptions).totalScore;
    const delta = nextScore - currentScore;
    const accept = delta <= 0 || rng() < Math.exp(-delta / Math.max(temperature, 0.5));

    if (accept) {
      currentScore = nextScore;
      if (currentScore < bestScore) {
        bestScore = currentScore;
        best = { ...current };
      }
    } else {
      current[groupA.id] = oldTableA;
      if (groupB) current[groupB.id] = oldTableB;
    }

    temperature *= coolingRate;
  }

  // Re-evaluate winner on neutral weights for fair comparison across strategies
  const finalEvaluation = evaluatePlan(tables, groups, best, {
    previousAssignments,
    movePenaltyPerGuest,
    warmthWeight: 1,
    conflictWeight: 1,
    detailed: true,
  });

  return {
    strategyUsed: profile.name,
    assignments: best,
    evaluation: finalEvaluation,
    solveTimeMs: Date.now() - startTime,
  };
}