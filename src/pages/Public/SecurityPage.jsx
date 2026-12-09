import React from "react";
import { Link } from "react-router-dom";
import PublicNavbar from "../../components/common/PublicNavbar";
import PublicFooter from "../../components/common/PublicFooter";
import Breadcrumbs from "../../components/public/Breadcrumbs";
import "./Security.css";

const securityPillars = [
  {
    number: "01",
    title: "Password hashing",
    icon: "lock",
    description:
      "When a password is saved, the User model hashes it with bcrypt. Sign-in compares the submitted password with the stored hash; the plaintext password is not returned in regular user responses.",
    detail: "bcrypt · hashed before storage"
  },
  {
    number: "02",
    title: "Signed-in sessions",
    icon: "key",
    description:
      "After sign-in, the server issues a signed JSON Web Token (JWT) and verifies it on protected routes. JWTs are signed, not encrypted. Their lifetime is configurable and defaults to 24 hours.",
    detail: "JWT · signature verified server-side"
  },
  {
    number: "03",
    title: "Account ownership checks",
    icon: "account",
    description:
      "Protected account and statement routes scope records to the signed-in user. Transaction update routes also check that the transaction belongs to that user before allowing changes.",
    detail: "Protected routes · user-scoped records"
  },
  {
    number: "04",
    title: "NexShield anomaly analysis",
    icon: "chart",
    description:
      "NexShield uses an Isolation Forest to analyze eligible completed transaction history, looking at patterns such as amount, frequency, and available timing data. Transaction classes with too little history are left unscored.",
    detail: "On-demand · historical pattern analysis"
  }
];

const safetyTips = [
  {
    title: "Protect your credentials",
    description:
      "NexBank is an educational simulation. Do not enter a password, one-time code, account number, or card detail that you use with a real financial service."
  },
  {
    title: "Use unique passwords",
    description:
      "Choose a long, unique password for each service. A reputable password manager can help you create and keep track of them."
  },
  {
    title: "Keep codes private",
    description:
      "Never share your password, PIN, or one-time verification code with someone who asks for it, even if they claim to be support."
  },
  {
    title: "Check before signing in",
    description:
      "Go to the website using a trusted bookmark or by entering its address yourself. Check the address carefully before entering any credentials."
  },
  {
    title: "Secure your device",
    description:
      "Keep your browser and operating system updated, use a screen lock, and sign out when using a shared device."
  },
  {
    title: "Review activity",
    description:
      "Check account and transaction activity periodically. If something in your NexBank demo account looks unfamiliar, use the official Help or Contact page."
  }
];

function SecurityIcon({ name }) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    viewBox: "0 0 24 24",
    "aria-hidden": "true"
  };

  if (name === "lock") {
    return (
      <svg {...common}>
        <rect x="4" y="10" width="16" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
      </svg>
    );
  }

  if (name === "key") {
    return (
      <svg {...common}>
        <circle cx="8" cy="15" r="4" />
        <path d="m11 12 8-8 2 2-2 2 2 2-3 3-2-2-2 2" />
      </svg>
    );
  }

  if (name === "account") {
    return (
      <svg {...common}>
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5 20a7 7 0 0 1 14 0M18 5l1.5 1.5L22 4" />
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

function SecurityPage() {
  return (
    <div className="nex-security-page">
      <PublicNavbar activePage="security" />
      <main>
        <section className="nex-security-hero" aria-labelledby="security-page-title">
          <div className="nex-security-hero__glow" aria-hidden="true" />
          <div className="nex-security-hero__inner">
            <div className="nex-security-hero__copy">
              <Breadcrumbs items={[{ label: "Security" }]} />
              <span className="nex-security-eyebrow">Security overview</span>
              <h1 id="security-page-title">
                Security practices,
                <span> explained clearly.</span>
              </h1>
              <p>
                Learn how NexBank handles passwords, sign-ins, account ownership,
                and transaction pattern analysis—plus practical ways to protect
                your information.
              </p>
              <div className="nex-security-hero__actions">
                <a className="nex-security-button nex-security-button--primary" href="#security-controls">
                  Explore security controls
                </a>
                <Link className="nex-security-button nex-security-button--secondary" to="/help">
                  Help &amp; FAQs
                </Link>
              </div>
            </div>

            <div className="nex-security-overview" aria-label="NexBank security implementation overview">
              <div className="nex-security-overview__top">
                <div>
                  <span className="nex-security-overview__eyebrow">NEXBANK</span>
                  <h2>Security overview</h2>
                </div>
                <span className="nex-security-overview__mark" aria-hidden="true">
                  <SecurityIcon name="lock" />
                </span>
              </div>
              <div className="nex-security-overview__rows">
                <div className="nex-security-overview__row">
                  <span className="nex-security-overview__row-icon"><SecurityIcon name="lock" /></span>
                  <span><strong>Password storage</strong><small>bcrypt hash</small></span>
                  <span className="nex-security-overview__tag">HASHED</span>
                </div>
                <div className="nex-security-overview__row">
                  <span className="nex-security-overview__row-icon"><SecurityIcon name="key" /></span>
                  <span><strong>Protected access</strong><small>Signed JWT</small></span>
                  <span className="nex-security-overview__tag">VERIFIED</span>
                </div>
                <div className="nex-security-overview__row">
                  <span className="nex-security-overview__row-icon"><SecurityIcon name="account" /></span>
                  <span><strong>Account records</strong><small>User-scoped queries</small></span>
                  <span className="nex-security-overview__tag">SCOPED</span>
                </div>
                <div className="nex-security-overview__row">
                  <span className="nex-security-overview__row-icon"><SecurityIcon name="chart" /></span>
                  <span><strong>NexShield</strong><small>Historical analysis</small></span>
                  <span className="nex-security-overview__tag">ON-DEMAND</span>
                </div>
              </div>
              <p className="nex-security-overview__note">
                An overview of implemented application behavior—not a certification or security guarantee.
              </p>
            </div>
          </div>
        </section>

        <section className="nex-security-section nex-security-controls" id="security-controls" aria-labelledby="security-controls-title">
          <div className="nex-security-section__heading">
            <span className="nex-security-eyebrow">How it works</span>
            <h2 id="security-controls-title">Security controls, without the guesswork</h2>
            <p>
              These are the safeguards present in the current NexBank application,
              described in plain language.
            </p>
          </div>
          <div className="nex-security-controls__grid">
            {securityPillars.map((pillar) => (
              <article className="nex-security-control-card" key={pillar.number}>
                <div className="nex-security-control-card__top">
                  <span className="nex-security-control-card__icon">
                    <SecurityIcon name={pillar.icon} />
                  </span>
                  <span className="nex-security-control-card__number">{pillar.number}</span>
                </div>
                <h3>{pillar.title}</h3>
                <p>{pillar.description}</p>
                <span className="nex-security-control-card__detail">{pillar.detail}</span>
              </article>
            ))}
          </div>
        </section>

        <section className="nex-security-section nex-security-safety" id="safety-tips" aria-labelledby="safety-tips-title">
          <div className="nex-security-section__heading">
            <span className="nex-security-eyebrow">Your security checklist</span>
            <h2 id="safety-tips-title">Simple habits that make a difference</h2>
            <p>
              Practical guidance for using NexBank and protecting your accounts
              elsewhere.
            </p>
          </div>
          <div className="nex-security-safety__grid">
            {safetyTips.map((tip, index) => (
              <article className="nex-security-tip" key={tip.title}>
                <span className="nex-security-tip__number">{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <h3>{tip.title}</h3>
                  <p>{tip.description}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="nex-security-contact" aria-labelledby="security-contact-title">
          <div>
            <span className="nex-security-eyebrow">Need a hand?</span>
            <h2 id="security-contact-title">Questions about NexBank?</h2>
            <p>Find answers or get in touch through the public help pages.</p>
          </div>
          <div className="nex-security-contact__actions">
            <Link className="nex-security-button nex-security-button--primary" to="/help">
              Visit Help &amp; FAQs
            </Link>
            <Link className="nex-security-button nex-security-button--outline" to="/contact">
              Contact NexBank
            </Link>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}

export default SecurityPage;
