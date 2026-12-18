// Lambda #2: Parallel worker that runs one seating optimization strategy

import { solveSeating } from "../solver/optimizer.js";

export async function handler(event) {
  const {
    strategy = "BALANCED",
    tables = [],
    groups = [],
    previousAssignments = null,
    movePenaltyPerGuest = previousAssignments ? 60 : 0,
    iterations = 3500,
  } = event;

  return solveSeating(tables, groups, {
    strategy,
    previousAssignments,
    movePenaltyPerGuest,
    iterations,
  });
}