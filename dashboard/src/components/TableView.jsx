import { useState } from "react";
import Badges from "./Badges.jsx";
import { STAGES, getDomClass, getDomLabel, formatPrice } from "../config.js";
import { updateListing } from "../api.js";

const STAGE_MAP = Object.fromEntries(STAGES.map((s) => [s.key, s]));

const COLUMNS = [
  { key: "address", label: "Address" },
  { key: "city", label: "City" },
  { key: "zip", label: "Zip" },
  { key: "price", label: "Price" },
  { key: "days_on_market", label: "DOM" },
  { key: "beds", label: "Beds" },
  { key: "baths", label: "Baths" },
  { key: "sqft", label: "Sqft" },
  { key: "lot_acres", label: "Acres" },
  { key: "property_type", label: "Type" },
  { key: "stage", label: "Stage" },
];

export default function TableView({ listings, sort, order, onSort, onSelect, onUpdate }) {
  const [selected, setSelected] = useState(new Set());
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState(null);

  function handleSort(key) {
    if (sort === key) {
      onSort(key, order === "ASC" ? "DESC" : "ASC");
    } else {
      onSort(key, key === "price" || key === "days_on_market" ? "ASC" : "DESC");
    }
  }

  function sortIndicator(key) {
    if (sort !== key) return "";
    return order === "ASC" ? " ▲" : " ▼";
  }

  function toggleOne(id, e) {
    e.stopPropagation();
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (selected.size === listings.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(listings.map((l) => l.id)));
    }
  }

  const BULK_CONFIRM_THRESHOLD = 5;

  async function bulkSetStage(stage) {
    const stageLabel = STAGE_MAP[stage]?.label || stage;
    if (selected.size > BULK_CONFIRM_THRESHOLD) {
      if (!window.confirm(`Move ${selected.size} listings to "${stageLabel}"?`)) return;
    }
    try {
      setApplying(true);
      setError(null);
      await Promise.all(
        [...selected].map((id) => updateListing(id, { stage }))
      );
      setSelected(new Set());
      onUpdate();
    } catch (err) {
      setError(err.message);
    } finally {
      setApplying(false);
    }
  }

  return (
    <>
      {error && (
        <div className="error-banner">{error}</div>
      )}
      {selected.size > 0 && (
        <div className="bulk-bar">
          <span className="bulk-count">{selected.size} selected</span>
          <span className="bulk-label">Move to:</span>
          {STAGES.map((s) => (
            <button
              key={s.key}
              className="bulk-stage-btn"
              style={{ background: s.color }}
              onClick={() => bulkSetStage(s.key)}
              disabled={applying}
            >
              {s.label}
            </button>
          ))}
          <button className="btn btn-sm" onClick={() => setSelected(new Set())} disabled={applying}>
            Cancel
          </button>
        </div>
      )}
      <div className="table-wrapper">
        <table className="listings-table">
          <thead>
            <tr>
              <th style={{ width: 40 }}>
                <input
                  type="checkbox"
                  checked={selected.size === listings.length && listings.length > 0}
                  onChange={toggleAll}
                  className="bulk-checkbox"
                />
              </th>
              <th style={{ width: 30 }}></th>
              {COLUMNS.map((col) => (
                <th key={col.key} onClick={() => handleSort(col.key)}>
                  {col.label}
                  {sortIndicator(col.key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {listings.map((l) => (
              <tr key={l.id} onClick={() => onSelect(l)} className={["gone", "Sold", "Pending"].includes(l.api_status) ? "off-market" : ""}>
                <td onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    checked={selected.has(l.id)}
                    onChange={(e) => toggleOne(l.id, e)}
                    className="bulk-checkbox"
                  />
                </td>
                <td>
                  <Badges listing={l} />
                </td>
                <td className="table-address" title={l.address}>
                  {l.address.split(",")[0]}
                </td>
                <td>{l.city}</td>
                <td>{l.zip}</td>
                <td className={`table-price${l.oldest_recent_price != null && l.price < l.oldest_recent_price ? " price-dropped" : ""}`}>
                  {formatPrice(l.price)}
                </td>
                <td>
                  {l.days_on_market != null && (
                    <span
                      className={`card-dom ${getDomClass(l.days_on_market)}`}
                    >
                      {getDomLabel(l.days_on_market)}
                    </span>
                  )}
                </td>
                <td>{l.beds ?? "—"}</td>
                <td>{l.baths ?? "—"}</td>
                <td>{l.sqft ? l.sqft.toLocaleString() : "—"}</td>
                <td>{l.lot_acres ? l.lot_acres.toFixed(1) : "—"}</td>
                <td>{l.property_type ?? "—"}</td>
                <td>
                  <span className="table-stage-badge" style={{ background: STAGE_MAP[l.stage]?.color || "var(--text-muted)" }}>
                    {STAGE_MAP[l.stage]?.label || l.stage}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
