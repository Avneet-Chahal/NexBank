import React from "react";
import { Link } from "react-router-dom";
import "./publicComponents.css";

/**
 * ServiceCard Component for Public Digital Banking Services
 * 
 * @param {object} props
 * @param {React.ReactNode} props.icon
 * @param {string} props.title
 * @param {string} props.description
 * @param {Array<string>} props.capabilities
 * @param {string} [props.speed="24x7 Instant"]
 * @param {string} [props.portalLink="/dashboard"]
 * @param {string} [props.portalText="Access in Portal"]
 */
export function ServiceCard({
  icon,
  title,
  description,
  capabilities = [],
  speed = "24x7 Instant",
  portalLink = "/dashboard",
  portalText = "Access Service"
}) {
  return (
    <div className="nex-service-card">
      <div className="nex-service-card__top">
        <div className="nex-service-card__icon">{icon}</div>
        {speed && <span className="nex-service-card__speed">{speed}</span>}
      </div>

      <h3 className="nex-service-card__title">{title}</h3>
      <p className="nex-service-card__desc">{description}</p>

      {capabilities.length > 0 && (
        <ul className="nex-service-card__cap-list">
          {capabilities.map((cap, i) => (
            <li key={i} className="nex-service-card__cap-item">
              <span className="nex-service-card__cap-bullet" />
              <span>{cap}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="nex-service-card__action">
        <Link to={portalLink} className="nex-service-card__link">
          <span>{portalText}</span>
          <svg viewBox="0 0 20 20" fill="currentColor" width="16" height="16">
            <path fillRule="evenodd" d="M12.293 5.293a1 1 0 011.414 0l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-2.293-2.293a1 1 0 010-1.414z" clipRule="evenodd" />
          </svg>
        </Link>
      </div>
    </div>
  );
}

export default ServiceCard;
