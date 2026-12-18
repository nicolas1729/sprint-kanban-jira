import { featureType } from './types.js';
import { useEpicName } from './epics.js';
import { toNumber } from './storage.js';
import TicketChips, { TicketProgress } from './TicketChips.jsx';

export default function FeatureCard({ card }) {
  const type = featureType(card.type);
  const epic = useEpicName(card.epic);
  return (
    <div className="feature" style={{ '--type-color': type.color }}>
      <div className="feature-head">
        <span className="feature-type">{type.label}</span>
        <span className="feature-points" title="Points de complexité">
          {card.points ?? 0} pts
        </span>
      </div>
      <div className="feature-title">{card.label}</div>
      {epic && (
        <div className="feature-epic" title="Epic">
          ◆ {epic}
        </div>
      )}
      {/* Seules les informations renseignées sont affichées. */}
      <div className="feature-meta">
        {card.jira && <span className="feature-jira">{card.jira}</span>}
        {card.specVersion && (
          <span title="Version de spec">
            <b>Spec</b> {card.specVersion}
          </span>
        )}
        {card.appVersion && (
          <span title="Version applicative">
            <b>App</b> {card.appVersion}
          </span>
        )}
        {toNumber(card.daysSpent) > 0 && (
          <span title="Jours passés">
            <b>Jours</b> {card.daysSpent}
          </span>
        )}
        <TicketProgress tickets={card.tickets} />
      </div>
      <TicketChips tickets={card.tickets} showStatus />
    </div>
  );
}
