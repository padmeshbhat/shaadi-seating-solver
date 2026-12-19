// Main dashboard orchestrating AWS Step Functions solves, Late-RSVP diffs, and DynamoDB history

import { useMemo, useState } from "react";
import {
  fetchDemoWedding,
  solveWeddingPlan,
  fetchPlanHistory,
  clearPlanHistory,
} from "./api";
import HallMap from "./components/HallMap";
import "./App.css";

export default function App() {
  const [wedding, setWedding] = useState(null);
  const [lateRsvpSample, setLateRsvpSample] = useState(null);
  const [activePlan, setActivePlan] = useState(null);
  const [history, setHistory] = useState([]);

  const [selectedTableId, setSelectedTableId] = useState("T1");
  const [searchQuery, setSearchQuery] = useState("");
  const [loadingAction, setLoadingAction] = useState("");
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState(
    "Step 1: Load the 384-guest winter wedding demo from AWS."
  );

  const displayedTables = activePlan?.tables || wedding?.tables || [];
  const displayedGroups = activePlan?.groups || wedding?.groups || [];

  const totalSeats = useMemo(
    () => displayedTables.reduce((sum, t) => sum + t.capacity, 0),
    [displayedTables]
  );
  const totalGuests = useMemo(
    () => displayedGroups.reduce((sum, g) => sum + g.size, 0),
    [displayedGroups]
  );

  const hasLateRsvpInView = useMemo(
    () =>
      Boolean(
        lateRsvpSample && displayedGroups.some((g) => g.id === lateRsvpSample.id)
      ),
    [displayedGroups, lateRsvpSample]
  );

  const selectedTable = useMemo(
    () => displayedTables.find((t) => t.id === selectedTableId) || null,
    [displayedTables, selectedTableId]
  );

  const selectedTableFamilies = useMemo(() => {
    if (!selectedTable || !activePlan?.assignments) return [];
    return displayedGroups.filter(
      (g) => activePlan.assignments[g.id] === selectedTable.id
    );
  }, [selectedTable, displayedGroups, activePlan]);

  const groupNameMap = useMemo(
    () => new Map(displayedGroups.map((g) => [g.id, g.name])),
    [displayedGroups]
  );

  async function refreshHistory(weddingId) {
    const res = await fetchPlanHistory(weddingId);
    setHistory(res.plans || []);
  }

  async function handleLoadDemo() {
    setError("");
    setLoadingAction("demo");
    try {
      const data = await fetchDemoWedding();
      setWedding(data.wedding);
      setLateRsvpSample(data.lateRsvpSample);
      setActivePlan(null);
      setSelectedTableId("T1");

      await refreshHistory(data.wedding.weddingId);
      setStatusMsg(
        "Loaded 40 tables & 89 families (384/400 seats). Click 'Solve on AWS' to run Step Functions."
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingAction("");
    }
  }

  async function handleInitialSolve() {
    if (!wedding) return;
    setError("");
    setLoadingAction("solve");
    try {
      const result = await solveWeddingPlan({
        weddingId: wedding.weddingId,
        tables: wedding.tables,
        groups: wedding.groups,
        previousAssignments: null,
        movePenaltyPerGuest: 0,
      });

      setActivePlan({
        ...result,
        tables: wedding.tables,
        groups: wedding.groups,
      });

      await refreshHistory(wedding.weddingId);
      setStatusMsg(
        `Plan v${result.version} solved by ${result.strategyUsed} with ${result.evaluation.hardViolationsCount} hard conflicts. Saved to DynamoDB.`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingAction("");
    }
  }

  async function handleLateRsvp() {
    if (!wedding || !activePlan?.assignments || !lateRsvpSample) return;
    setError("");
    setLoadingAction("lateRsvp");
    try {
      const baseGroups = wedding.groups;
      const updatedGroups = baseGroups.some((g) => g.id === lateRsvpSample.id)
        ? baseGroups
        : [...baseGroups, lateRsvpSample];

      const result = await solveWeddingPlan({
        weddingId: wedding.weddingId,
        tables: wedding.tables,
        groups: updatedGroups,
        previousAssignments: activePlan.assignments,
        movePenaltyPerGuest: 60,
      });

      setActivePlan({
        ...result,
        tables: wedding.tables,
        groups: updatedGroups,
      });

      const vermaTableId = result.assignments?.[lateRsvpSample.id];
      if (vermaTableId) setSelectedTableId(vermaTableId);

      await refreshHistory(wedding.weddingId);
      setStatusMsg(result.diff?.summaryText || `Late RSVP seated in Plan v${result.version}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingAction("");
    }
  }

  async function handleResetHistory() {
    if (!wedding) return;
    setError("");
    setLoadingAction("reset");
    try {
      await clearPlanHistory(wedding.weddingId);
      setHistory([]);
      setActivePlan(null);
      setStatusMsg("Cleared DynamoDB plan history. Ready for a fresh Plan v1 run.");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingAction("");
    }
  }

  function handleSelectVersion(plan) {
    setActivePlan(plan);
    setError("");
    setStatusMsg(
      `Viewing saved DynamoDB snapshot Plan v${plan.version} (${plan.strategyUsed}).`
    );
  }

  const isBusy = loadingAction !== "";
  const metrics = activePlan?.evaluation?.metrics;
  const hardConflicts = activePlan?.evaluation?.hardViolationsCount;

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div>
          <span className="eyebrow">AWS Serverless · Step Functions + Lambda + DynamoDB</span>
          <h1>Shaadi Seating Solver</h1>
          <p className="subtitle">
            {wedding ? wedding.title : "400-Guest Winter Wedding Constraint & Minimal-Disruption Optimizer"}
          </p>
        </div>

        <div className="action-bar">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleLoadDemo}
            disabled={isBusy}
          >
            {loadingAction === "demo" ? "Loading..." : "1. Load 384-Guest Demo"}
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={handleInitialSolve}
            disabled={isBusy || !wedding}
          >
            {loadingAction === "solve" ? "Running 3 Parallel Lambdas..." : "2. Solve on AWS"}
          </button>

          <button
            type="button"
            className="btn btn-accent"
            onClick={handleLateRsvp}
            disabled={isBusy || !activePlan?.assignments || hasLateRsvpInView}
            title="Injects +8 Verma Family (wheelchair + elderly + feud with Ramesh Chacha)"
          >
            {loadingAction === "lateRsvp"
              ? "Re-Optimizing Ripple..."
              : "3. +8 Verma Late RSVP"}
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleResetHistory}
            disabled={isBusy || !wedding || history.length === 0}
          >
            {loadingAction === "reset" ? "Clearing..." : "Reset History"}
          </button>
        </div>
      </header>

      {error && <div className="banner banner-error">⚠️ {error}</div>}
      {!error && statusMsg && <div className="banner banner-info">{statusMsg}</div>}

      <section className="kpi-row">
        <div className="kpi-card">
          <span className="kpi-label">Hall Occupancy</span>
          <strong className="kpi-value">
            {totalGuests} / {totalSeats || 400}
          </strong>
          <span className="kpi-sub">
            {displayedGroups.length} families ·{" "}
            {totalSeats ? Math.round((totalGuests / totalSeats) * 100) : 0}% full
          </span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Hard Conflicts</span>
          <strong
            className={`kpi-value ${
              hardConflicts === 0 ? "text-ok" : hardConflicts > 0 ? "text-bad" : ""
            }`}
          >
            {activePlan ? hardConflicts : "—"}
          </strong>
          <span className="kpi-sub">Capacity · Wheelchair · Elderly · Feuds</span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Priority Warmth Match</span>
          <strong className="kpi-value">
            {metrics ? `${metrics.warmthMatchPercent}%` : "—"}
          </strong>
          <span className="kpi-sub">High-priority guests in Warm Indoor</span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Minimal-Disruption Ripple</span>
          <strong className="kpi-value">
            {activePlan?.diff?.isReSolve
              ? `${activePlan.diff.untouchedTablesCount}/${displayedTables.length} Untouched`
              : activePlan
              ? `v${activePlan.version} Initial`
              : "—"}
          </strong>
          <span className="kpi-sub">
            {activePlan?.diff?.isReSolve
              ? `${activePlan.diff.groupsMoved} families (${activePlan.diff.guestsMoved} guests) moved`
              : "Trigger Late RSVP to test ripple"}
          </span>
        </div>
      </section>

      {activePlan?.diff?.isReSolve && (
        <section className="diff-panel">
          <div className="diff-header">
            <h2>✨ Late RSVP Minimal-Disruption Report (Plan v{activePlan.version})</h2>
            <span className="diff-pill">
              {activePlan.diff.tablesChanged.length} tables highlighted yellow
            </span>
          </div>
          <p className="diff-summary">{activePlan.diff.summaryText}</p>

          <div className="diff-lists">
            <div>
              <h3>Newly Seated Late RSVP</h3>
              {activePlan.diff.newlySeated.map((item) => (
                <div key={item.groupId} className="move-row move-new">
                  <strong>{item.groupName}</strong> ({item.size} guests) →{" "}
                  <button
                    type="button"
                    className="table-link"
                    onClick={() => setSelectedTableId(item.toTableId)}
                  >
                    {item.toLabel}
                  </button>
                </div>
              ))}
            </div>

            <div>
              <h3>Existing Families Shifted ({activePlan.diff.moves.length})</h3>
              {activePlan.diff.moves.length === 0 ? (
                <p className="muted">Zero existing families had to move.</p>
              ) : (
                activePlan.diff.moves.map((m) => (
                  <div key={m.groupId} className="move-row">
                    <strong>{m.groupName}</strong> ({m.size}) :{" "}
                    <button
                      type="button"
                      className="table-link"
                      onClick={() => setSelectedTableId(m.fromTableId)}
                    >
                      {m.fromLabel}
                    </button>{" "}
                    →{" "}
                    <button
                      type="button"
                      className="table-link"
                      onClick={() => setSelectedTableId(m.toTableId)}
                    >
                      {m.toLabel}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      )}

      <main className="workspace">
        <section className="map-column">
          <div className="map-toolbar">
            <h2>5 × 8 Winter Hall Floor Plan</h2>
            <input
              type="search"
              className="search-input"
              placeholder="Search family (e.g. Chacha, Verma, Dadi)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <HallMap
            tables={displayedTables}
            groups={displayedGroups}
            assignments={activePlan?.assignments || null}
            diff={activePlan?.diff || null}
            tableViolations={activePlan?.evaluation?.tableViolations || {}}
            selectedTableId={selectedTableId}
            onSelectTable={setSelectedTableId}
            searchQuery={searchQuery}
          />
        </section>

        <aside className="side-column">
          <div className="side-card">
            <div className="side-card-head">
              <h3>{selectedTable ? selectedTable.label : "Table Inspector"}</h3>
              {selectedTable && (
                <span className="zone-tag">{selectedTable.zone.replace("_", " ")}</span>
              )}
            </div>

            {selectedTable ? (
              <>
                <div className="table-meta">
                  <span>Capacity: {selectedTable.capacity}</span>
                  <span>{selectedTable.wheelchairAccessible ? "♿ Accessible" : "Standard"}</span>
                  <span>{selectedTable.nearDJ ? "🎵 Near DJ" : "Quiet"}</span>
                </div>

                {selectedTableFamilies.length === 0 ? (
                  <p className="muted">No families assigned to this table yet.</p>
                ) : (
                  <div className="inspector-list">
                    {selectedTableFamilies.map((g) => (
                      <div key={g.id} className="inspector-family">
                        <div className="inspector-family-top">
                          <strong>{g.name}</strong>
                          <span>{g.size} guests</span>
                        </div>
                        <div className="inspector-tags">
                          <span>{g.side} Side</span>
                          <span>Warmth P{g.warmthPriority}</span>
                          {g.hasElderly && <span>👴 Elderly</span>}
                          {g.needsWheelchair && <span>♿ Wheelchair</span>}
                        </div>
                        {g.keepApartFrom?.length > 0 && (
                          <div className="inspector-rule rule-feud">
                            Keep apart from:{" "}
                            {g.keepApartFrom.map((id) => groupNameMap.get(id) || id).join(", ")}
                          </div>
                        )}
                        {g.sitNear?.length > 0 && (
                          <div className="inspector-rule rule-near">
                            Sit near:{" "}
                            {g.sitNear.map((id) => groupNameMap.get(id) || id).join(", ")}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="muted">Click any table on the hall map to inspect its families.</p>
            )}
          </div>

          {activePlan?.comparison?.length > 0 && (
            <div className="side-card">
              <h3>⚡ 3 Parallel AWS Lambda Strategies</h3>
              <table className="score-table">
                <thead>
                  <tr>
                    <th>Strategy</th>
                    <th>Score</th>
                    <th>Warmth</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {activePlan.comparison.map((row, idx) => (
                    <tr key={row.strategy} className={idx === 0 ? "winner-row" : ""}>
                      <td>
                        {idx === 0 && "🏆 "}
                        {row.strategy}
                      </td>
                      <td>{row.totalScore}</td>
                      <td>{row.warmthMatchPercent}%</td>
                      <td>{row.solveTimeMs}ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {activePlan.executionArn && (
                <div className="arn-box" title={activePlan.executionArn}>
                  <strong>Step Functions Execution:</strong>{" "}
                  <code>{activePlan.executionArn.split(":").pop()}</code>
                </div>
              )}
            </div>
          )}

          <div className="side-card">
            <h3>🗄️ DynamoDB Version History ({history.length})</h3>
            {history.length === 0 ? (
              <p className="muted">No saved versions yet. Run "Solve on AWS" to create Plan v1.</p>
            ) : (
              <div className="history-list">
                {history.map((plan) => {
                  const isActive = activePlan?.versionKey === plan.versionKey;
                  return (
                    <button
                      key={plan.versionKey}
                      type="button"
                      className={`history-item ${isActive ? "history-active" : ""}`}
                      onClick={() => handleSelectVersion(plan)}
                    >
                      <div>
                        <strong>Plan v{plan.version}</strong> · {plan.strategyUsed}
                      </div>
                      <span className="history-meta">
                        {plan.groups?.length || 0} families ·{" "}
                        {plan.evaluation?.hardViolationsCount ?? 0} conflicts
                        {plan.diff?.isReSolve ? ` · ${plan.diff.groupsMoved} moved` : " · Initial"}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
