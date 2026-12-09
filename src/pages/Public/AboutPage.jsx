import React from "react";
import { Link } from "react-router-dom";
import PublicNavbar from "../../components/common/PublicNavbar";
import PublicFooter from "../../components/common/PublicFooter";
import Breadcrumbs from "../../components/public/Breadcrumbs";
import "./About.css";

const capabilities = [
  {
    icon: "account",
    number: "01",
    title: "Account workspace",
    description:
      "Explore account summaries, account details, balances, preferences, and recent activity in one customer portal."
  },
  {
    icon: "transfer",
    number: "02",
    title: "Simulated transfers",
    description:
      "Walk through transfer and saved-payee flows, review the details, and see the resulting activity."
  },
  {
    icon: "bill",
    number: "03",
    title: "Bills and statements",
    description:
      "Try a simulated bill-payment flow and explore account statements with filters and PDF or CSV exports."
  },
  {
    icon: "goals",
    number: "04",
    title: "Personal finance tools",
    description:
      "Use budgeting, savings goals, reports, and account insights to explore everyday money-management workflows."
  },
  {
    icon: "insights",
    number: "05",
    title: "NexShield analysis",
    description:
      "Run an on-demand analysis of eligible transaction history to review statistical anomalies. Scores are not fraud probabilities."
  }
];

const technologyLayers = [
  {
    label: "Frontend",
    title: "React + Vite",
    description: "React 18, React Router, and responsive CSS power the public site and customer portal."
  },
  {
    label: "Backend",
    title: "Node.js + Express",
    description: "A JavaScript REST API supports authentication and the application's simulated banking workflows."
  },
  {
    label: "Data",
    title: "MongoDB + Mongoose",
    description: "MongoDB data models support customer accounts, transaction history, payees, and activity records."
  },
  {
    label: "NexShield service",
    title: "Python + FastAPI",
    description: "A separate Python service uses scikit-learn's Isolation Forest for transaction anomaly analysis."
  }
];

function AboutIcon({ name }) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    viewBox: "0 0 24 24",
    "aria-hidden": "true"
  };

  if (name === "account") {
    return (
      <svg {...common}>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 10h18M7 15h4" />
      </svg>
    );
  }

  if (name === "transfer") {
    return (
      <svg {...common}>
        <path d="M4 7h15m-4-4 4 4-4 4M20 17H5m4 4-4-4 4-4" />
      </svg>
    );
  }

  if (name === "bill") {
    return (
      <svg {...common}>
        <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
        <path d="M9 8h6m-6 4h6m-6 4h3" />
      </svg>
    );
  }

  if (name === "goals") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="8.5" />
        <circle cx="12" cy="12" r="4.5" />
        <path d="m12 12 7-7m-3 0h3v3" />
      </svg>
    );
  }

  return (
    <svg {...common}>
      <path d="M4 19V5M4 19h17" />
      <path d="m7 15 4-4 3 2 6-7" />
      <path d="M16 6h4v4" />
    </svg>
  );
}

export function AboutPage() {
  return (
    <div className="nex-about-page">
      <PublicNavbar />
      <main>
        <section className="nex-about-hero" aria-labelledby="nex-about-title">
          <div className="nex-about-hero__glow" aria-hidden="true" />
          <div className="nex-about-hero__inner">
            <div className="nex-about-hero__copy">
              <Breadcrumbs items={[{ label: "About Us" }]} />
              <span className="nex-about-eyebrow">Academic project · full-stack platform</span>
              <h1 id="nex-about-title">
                Digital banking workflows,
                <span> built to be explored.</span>
              </h1>
              <p>
                NexBank is an academic full-stack digital banking project.
                It brings customer-facing tools, backend services, and financial
                data workflows together in one connected platform.
              </p>
              <div className="nex-about-hero__actions">
                <a className="nex-about-button nex-about-button--primary" href="#capabilities">
                  Explore platform capabilities
                </a>
                <a className="nex-about-button nex-about-button--secondary" href="#technology">
                  View the technology
                </a>
              </div>
            </div>

            <div className="nex-about-preview" role="img" aria-label="Illustration of the NexBank platform connecting customer tools, application services, and data">
              <div className="nex-about-preview__header">
                <span className="nex-about-preview__brand"><i aria-hidden="true">N</i> NexBank</span>
                <span className="nex-about-preview__label">PLATFORM WORKFLOW</span>
              </div>
              <div className="nex-about-preview__title">
                <span>CONNECTED PLATFORM</span>
                <strong>From interface to service</strong>
              </div>
              <div className="nex-about-preview__flow">
                <div className="nex-about-preview__node">
                  <span className="nex-about-preview__node-icon"><AboutIcon name="account" /></span>
                  <strong>Customer tools</strong>
                  <small>Accounts · activity</small>
                </div>
                <span className="nex-about-preview__connector" aria-hidden="true" />
                <div className="nex-about-preview__node">
                  <span className="nex-about-preview__node-icon nex-about-preview__node-icon--light"><AboutIcon name="transfer" /></span>
                  <strong>App services</strong>
                  <small>Workflows · API</small>
                </div>
                <span className="nex-about-preview__connector" aria-hidden="true" />
                <div className="nex-about-preview__node">
                  <span className="nex-about-preview__node-icon nex-about-preview__node-icon--light"><AboutIcon name="insights" /></span>
                  <strong>Data tools</strong>
                  <small>Records · analysis</small>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="nex-about-purpose" aria-labelledby="nex-about-purpose-title">
          <div className="nex-about-section__inner nex-about-purpose__grid">
            <div className="nex-about-purpose__copy">
              <span className="nex-about-eyebrow">Purpose &amp; vision</span>
              <h2 id="nex-about-purpose-title">A practical way to learn how digital banking fits together.</h2>
              <p>
                The project brings common banking interfaces and software
                workflows into a single academic project. It is designed to make
                the relationship between the customer experience, API services,
                and financial records easier to understand.
              </p>
            </div>
            <div className="nex-about-vision">
              <span className="nex-about-vision__mark" aria-hidden="true">
                <AboutIcon name="goals" />
              </span>
              <span className="nex-about-vision__label">PROJECT VISION</span>
              <h3>Make complex workflows clear, connected, and safe to explore.</h3>
              <p>
                The project shows how customer-facing tools and application
                services connect across common digital workflows.
              </p>
            </div>
          </div>
        </section>

        <section className="nex-about-capabilities" id="capabilities" aria-labelledby="nex-about-capabilities-title">
          <div className="nex-about-section__inner">
            <div className="nex-about-section__heading">
              <span className="nex-about-eyebrow">Inside the platform</span>
              <h2 id="nex-about-capabilities-title">A connected set of platform capabilities</h2>
              <p>
                Explore the workflows available in NexBank.
              </p>
            </div>
            <div className="nex-about-capabilities__grid">
              {capabilities.map((capability) => (
                <article className="nex-about-capability" key={capability.number}>
                  <div className="nex-about-capability__top">
                    <span className="nex-about-capability__icon">
                      <AboutIcon name={capability.icon} />
                    </span>
                    <span className="nex-about-capability__number">{capability.number}</span>
                  </div>
                  <h3>{capability.title}</h3>
                  <p>{capability.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="nex-about-technology" id="technology" aria-labelledby="nex-about-technology-title">
          <div className="nex-about-section__inner">
            <div className="nex-about-section__heading">
              <span className="nex-about-eyebrow">Technology stack</span>
              <h2 id="nex-about-technology-title">Built across a modern full-stack toolset</h2>
              <p>
                The application combines a React frontend, a Node.js API, a
                MongoDB data layer, and a separate service for NexShield analysis.
              </p>
            </div>
            <div className="nex-about-technology__grid">
              {technologyLayers.map((layer, index) => (
                <article className="nex-about-tech-card" key={layer.label}>
                  <span className="nex-about-tech-card__index">0{index + 1}</span>
                  <span className="nex-about-tech-card__label">{layer.label}</span>
                  <h3>{layer.title}</h3>
                  <p>{layer.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="nex-about-cta" aria-labelledby="nex-about-cta-title">
          <div className="nex-about-cta__copy">
            <span className="nex-about-eyebrow">Explore NexBank</span>
            <h2 id="nex-about-cta-title">Explore the platform.</h2>
            <p>Browse the available tools and learn what NexBank includes.</p>
          </div>
          <div className="nex-about-cta__actions">
            <Link className="nex-about-button nex-about-button--primary" to="/services">
              Explore services
            </Link>
            <Link className="nex-about-button nex-about-button--outline" to="/products">
              View products
            </Link>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}

export default AboutPage;
