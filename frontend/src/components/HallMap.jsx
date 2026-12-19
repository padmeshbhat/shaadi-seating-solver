// 5x8 thermal-zone floor plan showing seat occupancy, constraints, and Late-RSVP highlights

import { useMemo } from "react";

const ZONES = [
  {
    key: "WARM_INDOOR",
    title: "🔥 Warm Indoor Zone (Rows 1–2 · Stage & Heaters)",
    className: "zone-warm",
  },
  {
    key: "SEMI_COVERED",
    title: "⛺ Semi-Covered Zone (Rows 3–4 · Main Lawn)",
    className: "zone-semi",
  },
  {
    key: "DRAUGHTY_EXIT",
    title: "❄️ Draughty Exit Zone (Row 5 · Cold Entrance Gate)",
    className: "zone-cold",
  },
];

export default function HallMap({
  tables = [],
  groups = [],
  assignments = null,
  diff = null,
  tableViolations = {},
  selectedTableId = null,
  onSelectTable,
  searchQuery = "",
}) {
  const familiesByTable = useMemo(() => {
    const map = {};
    if (!assignments) return map;

    for (const group of groups) {
      const tableId = assignments[group.id];
      if (!tableId) continue;
      if (!map[tableId]) map[tableId] = [];
      map[tableId].push(group);
    }
    return map;
  }, [groups, assignments]);

  const changedTablesSet = useMemo(() => new Set(diff?.tablesChanged || []), [diff]);
  const newlySeatedSet = useMemo(
    () => new Set((diff?.newlySeated || []).map((item) => item.groupId)),
    [diff]
  );
  const movedGroupsSet = useMemo(
    () => new Set((diff?.moves || []).map((item) => item.groupId)),
    [diff]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  if (tables.length === 0) {
    return (
      <div className="hall-empty">
        Click <strong>Load 384-Guest Demo</strong> above to render the 40-table winter hall.
      </div>
    );
  }

  return (
    <div className="hall-map">
      <div className="hall-legend">
        <span><i className="dot dot-warm" /> Warm Indoor</span>
        <span><i className="dot dot-semi" /> Semi-Covered</span>
        <span><i className="dot dot-cold" /> Draughty Exit</span>
        <span><i className="dot dot-changed" /> Changed in Late RSVP</span>
        <span>♿ Wheelchair Table</span>
        <span>🎵 Near DJ</span>
      </div>

      {ZONES.map((zone) => {
        const zoneTables = tables
          .filter((t) => t.zone === zone.key)
          .sort((a, b) => a.row - b.row || a.col - b.col);

        if (zoneTables.length === 0) return null;

        return (
          <section key={zone.key} className={`zone-band ${zone.className}`}>
            <div className="zone-header">{zone.title}</div>

            <div className="table-grid">
              {zoneTables.map((table) => {
                const seated = familiesByTable[table.id] || [];
                const usedSeats = seated.reduce((sum, g) => sum + g.size, 0);
                const fillPct = Math.min(100, Math.round((usedSeats / table.capacity) * 100));

                const isChanged = changedTablesSet.has(table.id);
                const hasConflict = (tableViolations?.[table.id] || []).length > 0;
                const isSelected = selectedTableId === table.id;
                const matchesSearch =
                  normalizedQuery.length > 0 &&
                  seated.some(
                    (g) =>
                      g.name.toLowerCase().includes(normalizedQuery) ||
                      g.id.toLowerCase().includes(normalizedQuery)
                  );

                const cardClasses = [
                  "table-card",
                  isChanged ? "table-changed" : "",
                  hasConflict ? "table-conflict" : "",
                  isSelected ? "table-selected" : "",
                  matchesSearch ? "table-search-match" : "",
                ]
                  .filter(Boolean)
                  .join(" ");

                return (
                  <button
                    key={table.id}
                    type="button"
                    className={cardClasses}
                    onClick={() => onSelectTable?.(table.id)}
                  >
                    <div className="table-card-top">
                      <span className="table-id">
                        {table.id}
                        {table.wheelchairAccessible && <span title="Wheelchair Accessible"> ♿</span>}
                        {table.nearDJ && <span title="Near DJ Booth"> 🎵</span>}
                      </span>
                      <span className={`seat-pill ${usedSeats > table.capacity ? "seat-over" : ""}`}>
                        {usedSeats}/{table.capacity}
                      </span>
                    </div>

                    <div className="capacity-track">
                      <div className="capacity-fill" style={{ width: `${fillPct}%` }} />
                    </div>

                    <div className="table-families">
                      {seated.length === 0 ? (
                        <span className="empty-label">Unassigned</span>
                      ) : (
                        seated.map((group) => {
                          const isNew = newlySeatedSet.has(group.id);
                          const isMoved = movedGroupsSet.has(group.id);

                          return (
                            <div
                              key={group.id}
                              className={`family-chip ${isNew ? "chip-new" : ""} ${isMoved ? "chip-moved" : ""}`}
                              title={`${group.name} (${group.size} guests)`}
                            >
                              <span className="family-chip-name">
                                {group.name.replace(" Family", "")}
                              </span>
                              <span className="family-chip-size">{group.size}</span>
                              {isNew && <span className="mini-tag tag-new">NEW</span>}
                              {isMoved && <span className="mini-tag tag-moved">MOVED</span>}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}