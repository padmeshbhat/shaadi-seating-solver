// End-to-end local simulation of the initial solve and minimal-disruption Late RSVP pipeline

import { createDemoWedding, LATE_RSVP_DEMO_GROUP } from "../src/data/demoWedding.js";
import { validateFeasibility } from "../src/solver/evaluator.js";
import { solveSeating, STRATEGIES } from "../src/solver/optimizer.js";
import { selectBestCandidate, computePlanDiff } from "../src/solver/diffEngine.js";

function runPipeline(tables, groups, previousAssignments = null) {
  const check = validateFeasibility(tables, groups);
  if (!check.feasible) {
    throw new Error(`Wedding is infeasible: ${check.errors.join(" | ")}`);
  }

  const candidates = Object.keys(STRATEGIES).map((strategy) =>
    solveSeating(tables, groups, {
      strategy,
      previousAssignments,
      movePenaltyPerGuest: previousAssignments ? 60 : 0,
    })
  );

  const { winner, comparison } = selectBestCandidate(candidates);
  const diff = computePlanDiff(tables, groups, previousAssignments, winner.assignments);

  return { winner, comparison, diff, check };
}

console.log("\n========================================================");
console.log("  ACT 1: INITIAL SOLVE (384 Guests across 40 Tables)");
console.log("========================================================");

const wedding = createDemoWedding();
const planV1 = runPipeline(wedding.tables, wedding.groups, null);

console.log("\nStrategy Scoreboard (Plan v1):");
console.table(planV1.comparison);

console.log(`Winner: ${planV1.winner.strategyUsed}`);
console.log(`Hard Conflicts: ${planV1.winner.evaluation.hardViolationsCount}`);
console.log(`Warmth Match: ${planV1.winner.evaluation.metrics.warmthMatchPercent}%`);

const chachaTable = planV1.winner.assignments["G05"];
const taujiTable = planV1.winner.assignments["G06"];
const dadiTable = wedding.tables.find((t) => t.id === planV1.winner.assignments["G03"]);
console.log(`Spot Check -> Ramesh Chacha: ${chachaTable} | Suresh Tauji: ${taujiTable} (Separated: ${chachaTable !== taujiTable})`);
console.log(`Spot Check -> Bride Dadi (Wheelchair): ${dadiTable.label} | Accessible: ${dadiTable.wheelchairAccessible} | Zone: ${dadiTable.zone}`);

console.log("\n========================================================");
console.log("  ACT 2: LATE RSVP RE-SOLVE (+8 Verma Family -> 392/400)");
console.log("========================================================");

const updatedGroups = [...wedding.groups, LATE_RSVP_DEMO_GROUP];
const planV2 = runPipeline(wedding.tables, updatedGroups, planV1.winner.assignments);

console.log("\nStrategy Scoreboard (Plan v2 - Minimal Disruption Mode):");
console.table(planV2.comparison);

console.log(`\nWinner: ${planV2.winner.strategyUsed}`);
console.log(`Hard Conflicts: ${planV2.winner.evaluation.hardViolationsCount}`);
console.log(`Warmth Match: ${planV2.winner.evaluation.metrics.warmthMatchPercent}%`);
console.log(`\nSummary: ${planV2.diff.summaryText}`);

console.log("\nNewly Seated Late RSVP:");
console.table(planV2.diff.newlySeated);

console.log("Existing Families Moved:");
if (planV2.diff.moves.length === 0) {
  console.log("Zero existing families had to move!");
} else {
  console.table(planV2.diff.moves);
}

console.log("Tables Highlighted Yellow on Map:", planV2.diff.tablesChanged.join(", "));
console.log("");