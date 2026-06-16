import { isNewListing, hasPriceDrop, formatPrice } from "../config.js";

export default function Badges({ listing, priceHistory }) {
  const badges = [];

  if (isNewListing(listing.first_seen_at)) {
    badges.push(
      <span key="new" className="badge badge-new">
        NEW
      </span>
    );
  }

  if (priceHistory) {
    const drop = hasPriceDrop(listing.price, priceHistory);
    if (drop) {
      badges.push(
        <span key="drop" className="badge badge-price-drop">
          PRICE DROP -{formatPrice(drop.delta)}
        </span>
      );
    }
  }

  if (listing.listing_flags && listing.listing_flags.includes("back_on_market")) {
    badges.push(
      <span key="bom" className="badge badge-back-on-market">
        BACK ON MARKET
      </span>
    );
  }

  if (badges.length === 0) return null;
  return <div className="card-badges">{badges}</div>;
}
