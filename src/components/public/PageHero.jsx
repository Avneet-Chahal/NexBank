import React from "react";
import Breadcrumbs from "./Breadcrumbs";
import "./publicComponents.css";

/**
 * PageHero Component for Public Banking Pages
 * 
 * @param {object} props
 * @param {string} props.badge - Pill badge text (e.g. "Banking Products", "Enterprise Security")
 * @param {string} props.title - Primary heading
 * @param {string} props.subtitle - Descriptive subtext
 * @param {Array<{ label: string, to?: string }>} [props.breadcrumbs] - Breadcrumb navigation list
 * @param {React.ReactNode} [props.actions] - Optional quick action buttons
 */
export function PageHero({ badge, title, subtitle, breadcrumbs, actions }) {
  return (
    <section className="nex-page-hero">
      <div className="nex-page-hero__glow" />
      <div className="nex-page-hero__container">
        {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}

        {badge && (
          <div className="nex-page-hero__badge">
            <span className="nex-page-hero__badge-dot" />
            <span>{badge}</span>
          </div>
        )}

        <h1 className="nex-page-hero__title">{title}</h1>
        {subtitle && <p className="nex-page-hero__subtitle">{subtitle}</p>}

        {actions && <div className="nex-page-hero__actions">{actions}</div>}
      </div>
    </section>
  );
}

export default PageHero;
