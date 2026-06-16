import { useState, useEffect, useCallback } from "react";
import { fetchListing, updateListing, deleteListing } from "../api.js";
import { STAGES, getDomClass, getDomLabel, formatPrice } from "../config.js";
import Badges from "./Badges.jsx";

export default function DetailPanel({ listingId, onClose, onUpdate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notes, setNotes] = useState("");
  const [tourDate, setTourDate] = useState("");
  const [tourNotes, setTourNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const d = await fetchListing(listingId);
      setData(d);
      setNotes(d.listing.notes || "");
      setTourDate(d.listing.tour_date || "");
      setTourNotes(d.listing.tour_notes || "");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [listingId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleStageChange(stage) {
    try {
      setSaving(true);
      setError(null);
      await updateListing(listingId, { stage });
      setData((prev) => ({
        ...prev,
        listing: { ...prev.listing, stage },
      }));
      onUpdate();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveNotes() {
    try {
      setSaving(true);
      setError(null);
      await updateListing(listingId, {
        notes,
        tour_date: tourDate || null,
        tour_notes: tourNotes,
      });
      onUpdate();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    try {
      await deleteListing(listingId);
      onClose();
      onUpdate();
    } catch (err) {
      setError(err.message);
    }
  }

  function handleOverlayClick(e) {
    if (e.target === e.currentTarget) onClose();
  }

  if (loading) {
    return (
      <div className="detail-overlay" onClick={handleOverlayClick}>
        <div className="detail-panel">
          <div className="loading">Loading...</div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="detail-overlay" onClick={handleOverlayClick}>
        <div className="detail-panel">
          <button className="detail-close" onClick={onClose}>&times;</button>
          <div className="error-state">
            <p>Failed to load: {error}</p>
            <button onClick={load}>Retry</button>
          </div>
        </div>
      </div>
    );
  }

  const { listing, priceHistory, statusHistory } = data;

  return (
    <div className="detail-overlay" onClick={handleOverlayClick}>
      <div className="detail-panel">
        <button className="detail-close" onClick={onClose}>
          &times;
        </button>

        {error && (
          <div className="error-banner">{error}</div>
        )}

        {listing.image_url && (
          <img
            src={listing.image_url}
            alt={listing.address}
            className="detail-image"
          />
        )}

        <Badges listing={listing} priceHistory={priceHistory} />

        <div className="detail-address">{listing.address}</div>
        <div className="detail-city">
          {listing.city}, {listing.state} {listing.zip}
        </div>

        <div className="detail-price">{formatPrice(listing.price)}</div>

        <div className="detail-links-grid">
          <div className="detail-links-row">
            {listing.listing_url && (
              <a href={listing.listing_url} target="_blank" rel="noopener noreferrer" className="detail-link">
                Zillow &rarr;
              </a>
            )}
            {listing.latitude && listing.longitude && (
              <a href={`https://www.google.com/maps/search/?api=1&query=${listing.latitude},${listing.longitude}`} target="_blank" rel="noopener noreferrer" className="detail-link">
                Google Maps &rarr;
              </a>
            )}
          </div>
          {listing.latitude && listing.longitude && (
            <>
              <div className="detail-links-row">
                <a href={`https://www.google.com/maps/dir/${listing.latitude},${listing.longitude}/Mariposa,+CA`} target="_blank" rel="noopener noreferrer" className="detail-link">
                  Mariposa &rarr;
                </a>
                <a href={`https://www.google.com/maps/dir/${listing.latitude},${listing.longitude}/Groveland,+CA`} target="_blank" rel="noopener noreferrer" className="detail-link">
                  Groveland &rarr;
                </a>
                <a href={`https://www.google.com/maps/dir/${listing.latitude},${listing.longitude}/Oakhurst,+CA`} target="_blank" rel="noopener noreferrer" className="detail-link">
                  Oakhurst &rarr;
                </a>
              </div>
              <div className="detail-links-row">
                <a href={`https://www.google.com/maps/dir/${listing.latitude},${listing.longitude}/37.68547352533823,-119.73166182867305`} target="_blank" rel="noopener noreferrer" className="detail-link">
                  Arch Rock &rarr;
                </a>
                <a href={`https://www.google.com/maps/dir/${listing.latitude},${listing.longitude}/37.80045733567942,-119.87477285109905`} target="_blank" rel="noopener noreferrer" className="detail-link">
                  Big Oak Flat &rarr;
                </a>
                <a href={`https://www.google.com/maps/dir/${listing.latitude},${listing.longitude}/37.505615518876354,-119.63051894240301`} target="_blank" rel="noopener noreferrer" className="detail-link">
                  South Entrance &rarr;
                </a>
              </div>
            </>
          )}
        </div>

        <div className="detail-grid">
          <div className="detail-field">
            <label>Beds</label>
            <span>{listing.beds ?? "—"}</span>
          </div>
          <div className="detail-field">
            <label>Baths</label>
            <span>{listing.baths ?? "—"}</span>
          </div>
          <div className="detail-field">
            <label>Sqft</label>
            <span>{listing.sqft ? listing.sqft.toLocaleString() : "—"}</span>
          </div>
          <div className="detail-field">
            <label>Lot</label>
            <span>
              {listing.lot_acres ? `${listing.lot_acres.toFixed(2)} acres` : "—"}
            </span>
          </div>
          <div className="detail-field">
            <label>Type</label>
            <span>{listing.property_type ?? "—"}</span>
          </div>
          <div className="detail-field">
            <label>Days on Market</label>
            <span>
              {listing.days_on_market != null ? (
                <span
                  className={`card-dom ${getDomClass(listing.days_on_market)}`}
                >
                  {getDomLabel(listing.days_on_market)}
                </span>
              ) : (
                "—"
              )}
            </span>
          </div>
          <div className="detail-field">
            <label>Status</label>
            <span>{listing.api_status}</span>
          </div>
        </div>

        <div className="detail-section">
          <h3>Stage</h3>
          <div className="stage-buttons">
            {STAGES.map((s) => (
              <button
                key={s.key}
                className={`stage-btn ${listing.stage === s.key ? "active" : ""}`}
                style={{ background: s.color }}
                onClick={() => handleStageChange(s.key)}
                disabled={saving}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="detail-section">
          <h3>Notes</h3>
          <textarea
            className="detail-textarea"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Your notes about this property..."
          />
        </div>

        <div className="detail-section">
          <h3>Tour</h3>
          <div style={{ marginBottom: 8 }}>
            <label
              style={{
                fontSize: 12,
                color: "var(--text-secondary)",
                display: "block",
                marginBottom: 4,
              }}
            >
              Tour Date
            </label>
            <input
              type="date"
              className="detail-input"
              value={tourDate}
              onChange={(e) => setTourDate(e.target.value)}
            />
          </div>
          <textarea
            className="detail-textarea"
            value={tourNotes}
            onChange={(e) => setTourNotes(e.target.value)}
            placeholder="What did you see? Would you offer? Why pass?"
          />
        </div>

        <button
          className="btn btn-primary"
          onClick={handleSaveNotes}
          disabled={saving}
          style={{ width: "100%", justifyContent: "center", marginBottom: 12 }}
        >
          {saving ? "Saving..." : "Save Notes"}
        </button>

        {priceHistory && priceHistory.length > 1 && (
          <div className="detail-section">
            <h3>Price History</h3>
            {priceHistory.map((ph, i) => (
              <div key={i} className="history-item">
                <span className="history-value">{formatPrice(ph.price)}</span>
                <span className="history-date">
                  {new Date(ph.recorded_at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}

        {statusHistory && statusHistory.length > 0 && (
          <div className="detail-section">
            <h3>Status History</h3>
            {statusHistory.map((sh, i) => (
              <div key={i} className="history-item">
                <span>{sh.status}</span>
                <span className="history-date">
                  {new Date(sh.recorded_at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="detail-actions">
          {!confirmDelete ? (
            <button
              className="btn btn-danger btn-sm"
              onClick={() => setConfirmDelete(true)}
            >
              Delete Listing
            </button>
          ) : (
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span style={{ fontSize: 13, color: "var(--badge-new)" }}>
                Are you sure?
              </span>
              <button className="btn btn-danger btn-sm" onClick={handleDelete}>
                Yes, Delete
              </button>
              <button
                className="btn btn-sm"
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
