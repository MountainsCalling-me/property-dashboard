import { STAGES, SORT_OPTIONS } from "../config.js";

export default function TopBar({
  stats,
  stageFilter,
  onStageFilter,
  search,
  onSearch,
  sort,
  order,
  onSort,
  onAddClick,
  showOffMarket,
  onToggleOffMarket,
  offMarketCount,
  onExportCsv,
  priceDropsOnly,
  onTogglePriceDrops,
  typeFilter,
  onTypeFilter,
  propertyTypes,
  view,
  onViewChange,
}) {
  const stageCounts = {};
  if (stats?.byStage) {
    for (const s of stats.byStage) {
      stageCounts[s.stage] = s.count;
    }
  }

  return (
    <div className="top-bar">
      <div className="top-bar-inner">
        <div className="top-bar-header">
          <h1>Yosemite Property Tracker</h1>
          <div className="top-bar-stats">
            <span className="stat-item">
              <strong>{stats?.total ?? "—"}</strong> properties
            </span>
            {stats?.newLast24h > 0 && (
              <span className="stat-highlight">
                {stats.newLast24h} new in 24h
              </span>
            )}
            {stats?.priceDrops7d > 0 && (
              <button
                className={`btn-price-drops ${priceDropsOnly ? "active" : ""}`}
                onClick={onTogglePriceDrops}
                title={priceDropsOnly ? "Show all listings" : "Filter to price drops only"}
              >
                {stats.priceDrops7d} price drops (7d)
              </button>
            )}
          </div>
        </div>

        <div className="top-bar-controls">
          <div className="stage-chips">
            <button
              className={`stage-chip ${!stageFilter ? "active" : ""}`}
              style={!stageFilter ? { background: "#4b8df8", color: "white" } : {}}
              onClick={() => onStageFilter(null)}
            >
              All
            </button>
            {STAGES.map((s) => (
              <button
                key={s.key}
                className={`stage-chip ${stageFilter === s.key ? "active" : ""}`}
                style={
                  stageFilter === s.key
                    ? { background: s.color, color: "white" }
                    : {}
                }
                onClick={() =>
                  onStageFilter(stageFilter === s.key ? null : s.key)
                }
              >
                {s.label}
                {stageCounts[s.key] ? (
                  <span className="chip-count">{stageCounts[s.key]}</span>
                ) : null}
              </button>
            ))}
          </div>

          <div className="view-toggle">
            <button
              className={view === "table" ? "active" : ""}
              onClick={() => onViewChange("table")}
            >
              Table
            </button>
            <button
              className={view === "map" ? "active" : ""}
              onClick={() => onViewChange("map")}
            >
              Map
            </button>
          </div>

          <input
            type="text"
            className="search-input"
            placeholder="Search address or city..."
            value={search}
            onChange={(e) => onSearch(e.target.value)}
          />

          <select
            className="sort-select"
            value={typeFilter}
            onChange={(e) => onTypeFilter(e.target.value)}
          >
            <option value="">All types</option>
            {(propertyTypes || []).map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          <select
            className="sort-select"
            value={sort}
            onChange={(e) => onSort(e.target.value, order)}
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <button
            className="btn btn-sm"
            onClick={() =>
              onSort(sort, order === "ASC" ? "DESC" : "ASC")
            }
            title="Toggle sort direction"
          >
            {order === "ASC" ? "▲" : "▼"}
          </button>

          {offMarketCount > 0 && (
            <button
              className={`btn btn-sm ${showOffMarket ? "btn-off-market-active" : ""}`}
              onClick={onToggleOffMarket}
              title={showOffMarket ? "Hide off-market listings" : "Show off-market listings"}
            >
              {showOffMarket ? "Hide" : "Show"} off-market ({offMarketCount})
            </button>
          )}

          {onExportCsv && (
            <button className="btn btn-sm" onClick={onExportCsv}>
              Export CSV
            </button>
          )}

          <button className="btn btn-primary btn-sm" onClick={onAddClick}>
            + Add
          </button>
        </div>
      </div>
    </div>
  );
}
