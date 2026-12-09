import React from "react";
import { Link } from "react-router-dom";
import PublicNavbar from "../../components/common/PublicNavbar";
import PublicFooter from "../../components/common/PublicFooter";
import Breadcrumbs from "../../components/public/Breadcrumbs";
import ServiceCard from "../../components/public/ServiceCard";
import "./Services.css";

const services = [
  {
    id: "netbanking",
    title: "NetBanking",
    description: "Use the signed-in NexBank dashboard to review your account overview, recent activity, and quick links to core tools.",
    capabilities: [
      "View account summaries and available balances",
      "Review and filter recent transaction activity",
      "Open quick actions for accounts, transfers, and bills"
    ],
    portalLink: "/dashboard",
    portalText: "Explore NetBanking",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <rect x="2.5" y="3.5" width="19" height="13" rx="2" />
        <path d="M8 20.5h8m-4-4v4M6.5 8h4m-4 3h7" />
      </svg>
    )
  },
  {
    id: "account-management",
    title: "Account Management",
    description: "Review your simulated accounts and use supported account details and preferences in one place.",
    capabilities: [
      "View account list, balances, and primary designation",
      "Open account details and recent activity",
      "Manage supported account preferences and nicknames"
    ],
    portalLink: "/accounts",
    portalText: "View account tools",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M3 9.5h18M5 9.5v9m4-9v9m6-9v9m4-9v9M3 21h18M12 3l9 4.5H3L12 3Z" />
      </svg>
    )
  },
  {
    id: "simulated-transfers",
    title: "Simulated Transfers",
    description: "Walk through an in-app transfer flow with a review and authorization step, then view the resulting activity history.",
    capabilities: [
      "Choose an account and saved payee or quick-transfer mode",
      "Explore the in-app Internal, IMPS, and NEFT options",
      "Review transfer history and confirmation details",
      "Transfers are simulated; no funds are sent or settled"
    ],
    portalLink: "/transfers",
    portalText: "Explore transfer tools",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M4 7h15m-4-4 4 4-4 4M20 17H5m4 4-4-4 4-4" />
      </svg>
    )
  },
  {
    id: "beneficiaries",
    title: "Beneficiaries",
    description: "Manage saved payees used by the simulated transfer flow.",
    capabilities: [
      "Add and remove saved payees",
      "Set a per-payee daily transfer limit",
      "New payees have a 30-minute in-app cooling period"
    ],
    portalLink: "/transfers",
    portalText: "Manage saved payees",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <circle cx="9" cy="7" r="3.5" />
        <path d="M2.5 20v-1.5A4.5 4.5 0 0 1 7 14h4a4.5 4.5 0 0 1 4.5 4.5V20m2-13h5m-2.5-2.5v5" />
      </svg>
    )
  },
  {
    id: "bill-payments",
    title: "Bill Payments",
    description: "Explore utility-payment workflows by category and provider, with a record of activity.",
    capabilities: [
      "Choose an available bill category and provider",
      "Enter consumer details, bill information, and an amount",
      "Review recent simulated bill-payment activity",
      "Payments are not submitted to real billers"
    ],
    portalLink: "/bills",
    portalText: "Explore bill payments",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M7 8h10M7 12h3m2 0h5m-10 4h3m2 0h5" />
      </svg>
    )
  },
  {
    id: "statements",
    title: "Statements",
    description: "Browse account transactions and summarize activity for a selected account and date range.",
    capabilities: [
      "Filter by account, date range, cashflow type, and status",
      "Review opening and closing balances, credits, and debits",
      "Download statements as PDF or export CSV",
      "Print the filtered statement"
    ],
    portalLink: "/statements",
    portalText: "Explore statements",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M6 2.5h8l4.5 4.5V21a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1Z" />
        <path d="M14 2.5V8h5m-10 4h6m-6 4h6" />
      </svg>
    )
  }
];

export function ServicesPage() {
  return (
    <div className="nex-services-page">
      <PublicNavbar activePage="services" />

      <main>
        <section className="nex-services-hero">
          <div className="nex-services-hero__container">
            <div className="nex-services-hero__copy">
              <Breadcrumbs items={[{ label: "Services" }]} />
              <span className="nex-services-hero__eyebrow">
                <span aria-hidden="true" />
                Digital banking services
              </span>
              <h1 className="nex-services-hero__title" id="nex-services-title">
                Everyday banking tools, <span>in one place.</span>
              </h1>
              <p className="nex-services-hero__subtitle">
                Explore account tools, transfer workflows, bill payments, and statements in the NexBank customer portal.
              </p>
              <div className="nex-services-hero__actions">
                <Link to="/signin" className="nex-btn nex-btn--primary nex-btn--lg">
                  Sign in to explore <span aria-hidden="true">→</span>
                </Link>
                <a href="#services-grid" className="nex-services-hero__text-link">
                  Browse services <span aria-hidden="true">↓</span>
                </a>
              </div>
            </div>

            <div className="nex-services-hero__visual" aria-hidden="true">
              <div className="nex-services-dashboard">
                <div className="nex-services-dashboard__topbar">
                  <span className="nex-services-dashboard__mark">N</span>
                  <span className="nex-services-dashboard__brand">
                    NexBank <small>YOUR OVERVIEW</small>
                  </span>
                  <span className="nex-services-dashboard__badge">OVERVIEW</span>
                </div>
                <div className="nex-services-dashboard__account">
                  <span>ACCOUNT OVERVIEW</span>
                  <strong>₹ ••,•••</strong>
                  <small>Masked sample balance</small>
                  <div className="nex-services-dashboard__account-footer">
                    <span>Account tools</span>
                    <span>Recent activity</span>
                  </div>
                </div>
                <div className="nex-services-dashboard__quick-actions">
                  <div><span className="nex-services-dashboard__action-icon">↗</span><strong>Transfers</strong></div>
                  <div><span className="nex-services-dashboard__action-icon">▤</span><strong>Bill payments</strong></div>
                  <div><span className="nex-services-dashboard__action-icon">▧</span><strong>Statements</strong><small>View &amp; export</small></div>
                </div>
                <div className="nex-services-dashboard__activity">
                  <div className="nex-services-dashboard__activity-heading">
                    <strong>Recent activity</strong>
                  </div>
                  <div><i /><span>Transfer activity</span></div>
                  <div><i /><span>Bill-payment activity</span></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="nex-services-content" id="services-grid" aria-labelledby="nex-services-grid-title">
          <div className="nex-services-container">
            <div className="nex-services-section-heading">
              <span className="nex-services-section-heading__eyebrow">Services</span>
              <h2 id="nex-services-grid-title">Tools for your NexBank experience</h2>
              <p>Explore the available tools in the signed-in customer portal.</p>
            </div>

            <div className="nex-services-grid">
              {services.map((service) => (
                <article className="nex-services-grid__item" id={`service-${service.id}`} key={service.id}>
                  <ServiceCard {...service} />
                </article>
              ))}
            </div>

            <section className="nex-services-cta" aria-labelledby="nex-services-cta-title">
              <div>
                <span className="nex-services-cta__eyebrow">Access your account</span>
                <h2 id="nex-services-cta-title">See how the tools fit together.</h2>
                <p>Sign in to explore the NexBank dashboard and account tools.</p>
              </div>
              <Link to="/signin" className="nex-btn nex-btn--primary">
                Go to sign in <span aria-hidden="true">→</span>
              </Link>
            </section>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}

export default ServicesPage;
