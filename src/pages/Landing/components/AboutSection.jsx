import React from "react";

/**
 * AboutSection Component ("About Us")
 * 
 * Overview of the platform's implemented tools and technical layers.
 */
export function AboutSection() {
  const stats = [
    {
      id: "users",
      value: "01",
      label: "Customer tools",
      detail: "Accounts, preferences, and activity"
    },
    {
      id: "volume",
      value: "02",
      label: "Transfer workflows",
      detail: "Saved payees and in-app review"
    },
    {
      id: "uptime",
      value: "03",
      label: "Planning tools",
      detail: "Budgets, goals, and statements"
    },
    {
      id: "rating",
      value: "04",
      label: "Technology layers",
      detail: "React, Node.js, MongoDB, NexShield"
    }
  ];

  return (
    <section className="about-section" id="about">
      <div className="about-section__container">
        
        {/* Header */}
        <div className="section-header">
          <span className="section-header__eyebrow">ABOUT NEXBANK</span>
          <h2 className="section-header__title">
            A practical way to explore digital banking
          </h2>
          <p className="section-header__description">
            NexBank is an academic full-stack project that connects customer-facing tools, API workflows, and financial data concepts in one place.
          </p>
        </div>

        {/* 4 Stat Cards */}
        <div className="about-stats-grid">
          {stats.map((stat) => (
            <div key={stat.id} className="about-stat-card">
              <span className="about-stat-card__value">{stat.value}</span>
              <span className="about-stat-card__label">{stat.label}</span>
              <span className="about-stat-card__detail">{stat.detail}</span>
            </div>
          ))}
        </div>

        {/* Pillars Banner */}
        <div className="about-pillars-card">
          <div className="about-pillar-item">
            <div className="about-pillar-item__icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
              </svg>
            </div>
            <div>
              <h3 className="about-pillar-item__title">Technology First</h3>
              <p className="about-pillar-item__desc">Frontend and backend components connect customer interfaces with API-driven workflows.</p>
            </div>
          </div>

          <div className="about-pillar-item">
            <div className="about-pillar-item__icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 00-3-3.87" />
                <path d="M16 3.13a4 4 0 010 7.75" />
              </svg>
            </div>
            <div>
              <h3 className="about-pillar-item__title">Customer Centric</h3>
              <p className="about-pillar-item__desc">Explore account tools, simulated transfers, and the application's implemented security controls.</p>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
}

export default AboutSection;
