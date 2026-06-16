import Badges from "./Badges.jsx";
import { getDomClass, getDomLabel, formatPrice } from "../config.js";

export default function PropertyCard({ listing, onClick }) {
  const details = [
    listing.beds != null ? `${listing.beds}bd` : null,
    listing.baths != null ? `${listing.baths}ba` : null,
    listing.sqft ? `${listing.sqft.toLocaleString()}sqft` : null,
    listing.lot_acres ? `${listing.lot_acres.toFixed(1)}ac` : null,
  ]
    .filter(Boolean)
    .join(" / ");

  const addressParts = listing.address.split(",");
  const street = addressParts[0]?.trim() || listing.address;
  const offMarket = ["gone", "Sold", "Pending"].includes(listing.api_status);

  return (
    <div className={`property-card${offMarket ? " off-market" : ""}`} onClick={() => onClick(listing)}>
      <Badges listing={listing} />
      <div className="card-address">{street}</div>
      <div className="card-city">
        {listing.city}, {listing.zip}
      </div>
      <div className={`card-price${listing.oldest_recent_price != null && listing.price < listing.oldest_recent_price ? " price-dropped" : ""}`}>
        {formatPrice(listing.price)}
      </div>
      {details && <div className="card-details">{details}</div>}
      {listing.days_on_market != null && (
        <span className={`card-dom ${getDomClass(listing.days_on_market)}`}>
          {getDomLabel(listing.days_on_market)}
        </span>
      )}
    </div>
  );
}
