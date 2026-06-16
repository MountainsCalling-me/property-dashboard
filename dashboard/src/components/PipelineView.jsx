import { STAGES } from "../config.js";
import PropertyCard from "./PropertyCard.jsx";

export default function PipelineView({ listings, onSelect }) {
  const byStage = {};
  for (const s of STAGES) {
    byStage[s.key] = [];
  }
  for (const l of listings) {
    if (byStage[l.stage]) {
      byStage[l.stage].push(l);
    }
  }

  return (
    <div className="pipeline">
      {STAGES.map((stage) => (
        <div key={stage.key} className="pipeline-column">
          <div
            className="pipeline-column-header"
            style={{ background: stage.color }}
          >
            <span>{stage.label}</span>
            <span className="count">{byStage[stage.key].length}</span>
          </div>
          <div className="pipeline-cards">
            {byStage[stage.key].length === 0 ? (
              <div className="empty-state">No listings</div>
            ) : (
              byStage[stage.key].map((listing) => (
                <PropertyCard
                  key={listing.id}
                  listing={listing}
                  onClick={onSelect}
                />
              ))
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
