import { useState } from "react";
import { addListing } from "../api.js";

const INITIAL = {
  address: "",
  city: "",
  zip: "",
  price: "",
  beds: "",
  baths: "",
  sqft: "",
  lot_acres: "",
  list_date: "",
  url: "",
  notes: "",
};

export default function AddForm({ onClose, onAdd }) {
  const [form, setForm] = useState(INITIAL);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  function set(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    if (!form.address.trim() || !form.city.trim()) {
      setError("Address and City are required.");
      return;
    }

    setSubmitting(true);
    const payload = {
      address: form.address.trim(),
      city: form.city.trim(),
      zip: form.zip.trim() || undefined,
      price: form.price ? Number(form.price) : undefined,
      beds: form.beds ? Number(form.beds) : undefined,
      baths: form.baths ? Number(form.baths) : undefined,
      sqft: form.sqft ? Number(form.sqft) : undefined,
      lot_acres: form.lot_acres ? Number(form.lot_acres) : undefined,
      list_date: form.list_date || undefined,
      url: form.url.trim() || undefined,
      notes: form.notes.trim() || undefined,
    };

    await addListing(payload);
    setSubmitting(false);
    onAdd();
    onClose();
  }

  function handleOverlayClick(e) {
    if (e.target === e.currentTarget) onClose();
  }

  return (
    <div className="modal-overlay" onClick={handleOverlayClick}>
      <div className="modal">
        <h2>Add Property Manually</h2>
        <form onSubmit={handleSubmit}>
          <div className="form-field">
            <label>Address *</label>
            <input
              value={form.address}
              onChange={(e) => set("address", e.target.value)}
              placeholder="123 Pine St"
            />
          </div>

          <div className="form-row">
            <div className="form-field">
              <label>City *</label>
              <input
                value={form.city}
                onChange={(e) => set("city", e.target.value)}
                placeholder="Mariposa"
              />
            </div>
            <div className="form-field">
              <label>Zip</label>
              <input
                value={form.zip}
                onChange={(e) => set("zip", e.target.value)}
                placeholder="95338"
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label>Price</label>
              <input
                type="number"
                value={form.price}
                onChange={(e) => set("price", e.target.value)}
                placeholder="450000"
              />
            </div>
            <div className="form-field">
              <label>List Date</label>
              <input
                type="date"
                value={form.list_date}
                onChange={(e) => set("list_date", e.target.value)}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label>Beds</label>
              <input
                type="number"
                value={form.beds}
                onChange={(e) => set("beds", e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Baths</label>
              <input
                type="number"
                step="0.5"
                value={form.baths}
                onChange={(e) => set("baths", e.target.value)}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label>Sqft</label>
              <input
                type="number"
                value={form.sqft}
                onChange={(e) => set("sqft", e.target.value)}
              />
            </div>
            <div className="form-field">
              <label>Lot Acres</label>
              <input
                type="number"
                step="0.01"
                value={form.lot_acres}
                onChange={(e) => set("lot_acres", e.target.value)}
              />
            </div>
          </div>

          <div className="form-field">
            <label>Listing URL</label>
            <input
              value={form.url}
              onChange={(e) => set("url", e.target.value)}
              placeholder="https://..."
            />
          </div>

          <div className="form-field">
            <label>Notes</label>
            <textarea
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              placeholder="FSBO, heard about from..."
              rows={3}
            />
          </div>

          {error && (
            <div style={{ color: "var(--badge-new)", fontSize: 13, marginBottom: 8 }}>
              {error}
            </div>
          )}

          <div className="form-actions">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Adding..." : "Add Property"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
