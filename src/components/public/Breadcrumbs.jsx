import React from "react";
import { Link } from "react-router-dom";
import "./publicComponents.css";

/**
 * Breadcrumbs Component for Public Pages
 * 
 * @param {object} props
 * @param {Array<{ label: string, to?: string }>} props.items
 */
export function Breadcrumbs({ items = [] }) {
  if (!items || items.length === 0) return null;

  return (
    <nav className="nex-breadcrumbs" aria-label="Breadcrumbs">
      <ol className="nex-breadcrumbs__list">
        <li className="nex-breadcrumbs__item">
          <Link to="/" className="nex-breadcrumbs__link">
            <svg viewBox="0 0 20 20" fill="currentColor" width="14" height="14">
              <path d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z" />
            </svg>
            <span>Home</span>
          </Link>
        </li>
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={index} className="nex-breadcrumbs__item">
              <span className="nex-breadcrumbs__separator">/</span>
              {isLast || !item.to ? (
                <span className="nex-breadcrumbs__current" aria-current="page">
                  {item.label}
                </span>
              ) : (
                <Link to={item.to} className="nex-breadcrumbs__link">
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export default Breadcrumbs;
