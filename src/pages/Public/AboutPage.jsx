import React from "react";
import { Link } from "react-router-dom";
import PublicNavbar from "../../components/common/PublicNavbar";
import PublicFooter from "../../components/common/PublicFooter";
import PageHero from "../../components/public/PageHero";
import "./About.css";

/**
 * NexBank Institutional About Page
 * 
 * Provides:
 * - Institutional Mission, Vision & Guiding Principles
 * - 4 Core Pillars of NexBank
 * - Engineering & High-Availability Technology Architecture
 * - Milestone Metrics & Institutional Numbers (Simulator Context)
 * - Transparent Regulatory & Educational Banking Simulator Disclaimer
 * - Direct CTAs to open an account or contact support
 */
export function AboutPage() {
  const CORE_PILLARS = [
    {
      icon: "🛡️",
      title: "Uncompromising Security",
      desc: "Architected around strict zero-trust standards, cryptographic hashing, and automated fraud monitoring to protect customer funds and privacy at every turn."
    },
    {
      icon: "⚡",
      title: "Real-Time Ledger Precision",
      desc: "Every transaction, transfer, and balance calculation is processed synchronously on authoritative double-entry principles, ensuring absolute financial accuracy."
    },
    {
      icon: "🌐",
      title: "Radical Transparency",
      desc: "Zero hidden maintenance fees, no surprise penal charges, and transparent interest calculators. What you see is precisely what you receive."
    },
    {
      icon: "🤝",
      title: "Customer-First Support",
      desc: "Dedicated 24/7 ticket resolution desk, rapid response escalation workflows, and proactive suspicious activity alerts designed for total peace of mind."
    }
  ];

  const MILESTONES = [
    { metric: "99.98%", label: "Platform Uptime SLA", sub: "Continuous high-availability banking services" },
    { metric: "₹0", label: "Hidden Maintenance Fees", sub: "True zero-balance digital savings accounts" },
    { metric: "< 3 Min", label: "Instant Onboarding", sub: "Frictionless paperless registration & setup" },
    { metric: "24 / 7", label: "Instant Clearing", sub: "Continuous IMPS & internal settlement engine" }
  ];

  const LEADERSHIP_VALUES = [
    {
      title: "Integrity Above Growth",
      desc: "We never compromise customer data security or financial correctness for short-term vanity metrics. Every line of code is verified for reliability."
    },
    {
      title: "Financial Literacy for All",
      desc: "We build intuitive budget trackers, expense analytics, and goal calculators to help users master their personal finances effortlessly."
    },
    {
      title: "Engineered for Reliability",
      desc: "Built on resilient modern web technologies, modular React component architecture, and hardened backend APIs designed to scale seamlessly."
    }
  ];

  return (
    <div className="nex-about-page">
      <PublicNavbar />

      <PageHero
        badge="Institutional Overview"
        title="Pioneering the Next Era of Digital Banking"
        subtitle="NexBank was founded on a singular conviction: banking should be transparent, instantaneous, secure, and accessible to everyone without punitive fees or bureaucratic hurdles."
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "About Us" }
        ]}
      />

      <main className="nex-about-main">
        {/* Section 1: Mission & Vision */}
        <section className="nex-about-section">
          <div className="nex-about-container">
            <div className="nex-about-grid">
              <div className="nex-about-text-col">
                <span className="nex-badge nex-badge--primary">Our Mission</span>
                <h2 className="nex-about-heading">Transforming Daily Banking Into an Empowering Experience</h2>
                <p className="nex-about-lead">
                  Modern banking has long been burdened by opaque fee schedules, complex branch processes, and legacy technology bottlenecks. NexBank re-imagines digital retail banking from first principles.
                </p>
                <p className="nex-about-p">
                  By pairing high-performance cloud infrastructure with intuitive design inspired by leading global and Indian financial institutions, we deliver instantaneous fund transfers, authoritative real-time balances, and intelligent financial insights.
                </p>
                <div className="nex-about-highlights">
                  <div className="nex-highlight-item">
                    <span className="nex-highlight-check">✓</span>
                    <span>100% digital self-service banking with zero branch visits required</span>
                  </div>
                  <div className="nex-highlight-item">
                    <span className="nex-highlight-check">✓</span>
                    <span>Integrated budgeting, expense categorisation, and goal savings</span>
                  </div>
                  <div className="nex-highlight-item">
                    <span className="nex-highlight-check">✓</span>
                    <span>State-of-the-art tokenised authentication and transaction tracking</span>
                  </div>
                </div>
              </div>

              <div className="nex-about-card-col">
                <div className="nex-mission-card">
                  <div className="nex-mission-card-header">
                    <div className="nex-mission-logo-chip">NexBank</div>
                    <span className="nex-mission-year">Est. 2026</span>
                  </div>
                  <blockquote className="nex-mission-quote">
                    &ldquo;Our vision is to build the most dependable, delightfully transparent digital banking platform — where every customer commands total control over their financial future.&rdquo;
                  </blockquote>
                  <div className="nex-mission-footer">
                    <strong>The NexBank Engineering & Product Team</strong>
                    <span>Digital Core Architecture</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Core Pillars */}
        <section className="nex-about-section nex-about-section--alt">
          <div className="nex-about-container">
            <div className="nex-section-header">
              <span className="nex-badge nex-badge--primary">Guiding Principles</span>
              <h2 className="nex-section-title">The Four Pillars of NexBank</h2>
              <p className="nex-section-subtitle">
                Every feature, API endpoint, and ledger entry is governed by these unyielding architectural foundations.
              </p>
            </div>

            <div className="nex-pillars-grid">
              {CORE_PILLARS.map((pillar, index) => (
                <div key={index} className="nex-pillar-card">
                  <div className="nex-pillar-icon">{pillar.icon}</div>
                  <h3 className="nex-pillar-title">{pillar.title}</h3>
                  <p className="nex-pillar-desc">{pillar.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 3: Key Metrics */}
        <section className="nex-about-section">
          <div className="nex-about-container">
            <div className="nex-metrics-banner">
              <div className="nex-metrics-grid">
                {MILESTONES.map((item, idx) => (
                  <div key={idx} className="nex-metric-cell">
                    <div className="nex-metric-value">{item.metric}</div>
                    <div className="nex-metric-label">{item.label}</div>
                    <div className="nex-metric-sub">{item.sub}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Architecture & Engineering */}
        <section className="nex-about-section nex-about-section--alt">
          <div className="nex-about-container">
            <div className="nex-section-header">
              <span className="nex-badge nex-badge--primary">Engineering Excellence</span>
              <h2 className="nex-section-title">Built with Enterprise-Grade Technology</h2>
              <p className="nex-section-subtitle">
                A decoupled, modern full-stack web architecture engineered for deterministic reliability, speed, and defense-in-depth security.
              </p>
            </div>

            <div className="nex-tech-grid">
              <div className="nex-tech-card">
                <div className="nex-tech-tag">Frontend Architecture</div>
                <h3>React &amp; Vite Platform</h3>
                <p>
                  High-speed single page application powered by React 18, React Router DOM v7, Context API state management, and optimized CSS design tokens delivering sub-second page transitions.
                </p>
              </div>

              <div className="nex-tech-card">
                <div className="nex-tech-tag">Backend Services</div>
                <h3>Express &amp; Node.js Engine</h3>
                <p>
                  RESTful microservices handling user authentication, double-entry financial transactions, categorized ledger entries, and automated support ticket routing with robust input sanitation.
                </p>
              </div>

              <div className="nex-tech-card">
                <div className="nex-tech-tag">Data Persistence</div>
                <h3>MongoDB Atlas Database</h3>
                <p>
                  ACID-compliant document schema models with index-optimized lookups, strict validation rules, and automated timestamping for auditable ledger records and user state.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 5: Institutional Values */}
        <section className="nex-about-section">
          <div className="nex-about-container">
            <div className="nex-section-header">
              <span className="nex-badge nex-badge--primary">Our Ethos</span>
              <h2 className="nex-section-title">How We Build and Govern</h2>
            </div>

            <div className="nex-values-grid">
              {LEADERSHIP_VALUES.map((val, idx) => (
                <div key={idx} className="nex-value-card">
                  <div className="nex-value-number">0{idx + 1}</div>
                  <h3 className="nex-value-title">{val.title}</h3>
                  <p className="nex-value-desc">{val.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 6: Regulatory & Educational Simulator Notice */}
        <section className="nex-about-section">
          <div className="nex-about-container">
            <div className="nex-simulator-notice">
              <div className="nex-notice-icon">ℹ️</div>
              <div className="nex-notice-body">
                <h4>Transparency &amp; Educational Simulator Notice</h4>
                <p>
                  NexBank is a full-stack digital banking web application and design showcase. All account balances, deposit calculators, interest rates, transactions, branch addresses, and payment rails operate within a simulated sandbox environment. No actual banking license or live financial clearing network is represented.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 7: Bottom CTA */}
        <section className="nex-about-section nex-about-section--cta">
          <div className="nex-about-container">
            <div className="nex-about-cta-banner">
              <h2>Join the Future of Digital Banking</h2>
              <p>Experience seamless accounts, zero balance maintenance, and real-time expense tracking today.</p>
              <div className="nex-about-cta-actions">
                <Link to="/register" className="nex-btn nex-btn--primary">
                  Open Digital Account
                </Link>
                <Link to="/contact" className="nex-btn nex-btn--outline" style={{ background: "white" }}>
                  Contact Our Team
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}

export default AboutPage;
