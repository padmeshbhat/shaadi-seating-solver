// Lambda #1: Validates wedding math feasibility before parallel solving

import { validateFeasibility } from "../solver/evaluator.js";
import { STRATEGIES } from "../solver/optimizer.js";

export async function handler(event) {
  const {
    weddingId = "winter-shaadi-2026",
    tables = [],
    groups = [],
    previousAssignments = null,
    movePenaltyPerGuest = previousAssignments ? 60 : 0,
  } = event;

  const feasibility = validateFeasibility(tables, groups);

  return {
    weddingId,
    tables,
    groups,
    previousAssignments,
    movePenaltyPerGuest,
    feasibility,
    strategies: feasibility.feasible ? Object.keys(STRATEGIES) : [],
  };
}