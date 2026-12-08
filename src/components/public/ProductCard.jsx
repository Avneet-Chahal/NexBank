import React from "react";
import { Link } from "react-router-dom";
import "./publicComponents.css";

/**
 * ProductCard Component for Public Banking Products
 * 
 * @param {object} props
 * @param {string} props.title
 * @param {string} [props.tag] - e.g. "Most Popular", "Zero Balance", "High Return"
 * @param {string} props.highlight - e.g. "4.50% APY", "Zero Minimum Balance", "₹10,000 Min"
 * @param {string} props.description
 * @param {Array<string>} props.features - Key feature list
 * @param {string} [props.eligibility] - Eligibility summary
 * @param {string} [props.ctaText="Open Account"]
 * @param {string} [props.ctaLink="/register"]
 * @param {boolean} [props.featured=false]
 */
export function ProductCard({
  title,
  tag,
  highlight,
  description,
  features = [],
  eligibility,
  ctaText = "Open Account",
  ctaLink = "/register",
  featured = false
}) {
  return (
    <div className={`nex-prod-card ${featured ? "nex-prod-card--featured" : ""}`}>
      {tag && <div className="nex-prod-card__tag">{tag}</div>}

      <div className="nex-prod-card__header">
        <h3 className="nex-prod-card__title">{title}</h3>
        {highlight && <div className="nex-prod-card__highlight">{highlight}</div>}
      </div>

      <p className="nex-prod-card__desc">{description}</p>

      {features.length > 0 && (
        <ul className="nex-prod-card__features">
          {features.map((feat, idx) => (
            <li key={idx} className="nex-prod-card__feature-item">
              <svg viewBox="0 0 20 20" fill="#10B981" width="16" height="16">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
              <span>{feat}</span>
            </li>
          ))}
        </ul>
      )}

      {eligibility && (
        <div className="nex-prod-card__eligibility">
          <span className="nex-prod-card__eligibility-label">Eligibility:</span>
          <span>{eligibility}</span>
        </div>
      )}

      <div className="nex-prod-card__footer">
        <Link to={ctaLink} className={`nex-btn ${featured ? "nex-btn--primary" : "nex-btn--outline"}`}>
          <span>{ctaText}</span>
          <svg viewBox="0 0 20 20" fill="currentColor" width="16" height="16">
            <path fillRule="evenodd" d="M10.293 3.293a1 1 0 011.414 0l6 6a1 1 0 010 1.414l-6 6a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-4.293-4.293a1 1 0 010-1.414z" clipRule="evenodd" />
          </svg>
        </Link>
      </div>
    </div>
  );
}

export default ProductCard;
