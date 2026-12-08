import React from "react";
import { Link } from "react-router-dom";
import PublicNavbar from "../../components/common/PublicNavbar";
import PublicFooter from "../../components/common/PublicFooter";
import PageHero from "../../components/public/PageHero";
import "./Terms.css";

const termsSections = [
  {
    title: "1. Introduction and acceptance",
    paragraphs: [
      "These terms describe use of the NexBank website and its educational banking simulation. By using the demo, you acknowledge that its account, balance, and transaction features are simulated."
    ]
  },
  {
    title: "2. Registration and eligibility",
    paragraphs: [
      "Registration creates a profile for use within the demonstration only. It does not open a real bank account or establish a banking relationship. Provide only information you are permitted to use in a demo environment."
    ]
  },
  {
    title: "3. Account access and password security",
    paragraphs: [
      "Use credentials created for this simulation and keep them private. Do not reuse a password from a real financial service or enter real card numbers, PINs, or online-banking credentials."
    ]
  },
  {
    title: "4. Transactions and fund transfers",
    paragraphs: [
      "Transactions and transfers recorded in NexBank update simulated ledger data only. They are not sent to payment networks, financial institutions, or other real-world recipients, and they do not move actual money."
    ]
  },
  {
    title: "5. Utility and bill payments",
    paragraphs: [
      "Utility and bill payment features are demonstrations. A payment recorded in NexBank does not pay a real utility provider or settle an actual bill."
    ]
  },
  {
    title: "6. Fees and charges",
    paragraphs: [
      "Any fee, charge, rate, or amount shown in the demo is illustrative and applies only to the simulation. NexBank does not collect real banking fees or charge a payment method through these features."
    ]
  },
  {
    title: "7. Customer responsibilities",
    paragraphs: [
      "Use the site responsibly, protect your login details, and avoid submitting sensitive real-world financial or identity information. Do not rely on demo balances, statements, or calculations for real financial decisions."
    ]
  },
  {
    title: "8. Privacy and data protection",
    paragraphs: [
      "The application may store profile and simulated ledger information to support its demonstration features. Data handling can depend on the deployment. Do not enter sensitive real-world credentials or financial details; these terms are not a substitute for a deployment-specific privacy notice."
    ]
  },
  {
    title: "9. Availability, suspension, and termination",
    paragraphs: [
      "The demo may be changed, unavailable, or reset as part of its development and operation. Access to a demo profile or its data is not guaranteed, and these events do not represent the closure of a real financial account."
    ]
  },
  {
    title: "10. Disclaimers and limitations",
    paragraphs: [
      "NexBank is an educational banking simulation. It does not provide real banking services, hold actual deposits, execute real payments, or provide financial advice. Information and calculations are provided for demonstration and learning, not as a substitute for a real financial service."
    ]
  },
  {
    title: "11. Contact and support",
    paragraphs: [
      <>
        For questions about the demonstration, use the <Link to="/contact">Contact page</Link> or visit the <Link to="/help">Help Centre</Link>.
      </>
    ]
  }
];

export function TermsPage() {
  return (
    <div className="nex-terms-page">
      <PublicNavbar />
      <PageHero
        badge="Educational Simulation"
        title="Terms & Conditions"
        subtitle="Guidance for using the NexBank demonstration platform."
        breadcrumbs={[
          { label: "Terms & Conditions" }
        ]}
      />

      <main className="nex-terms-main">
        <div className="nex-terms-container">
          <aside className="nex-terms-notice" aria-label="Important simulation notice">
            <strong>Important:</strong> NexBank is an educational banking simulation. It is not a real bank, does not provide real banking services, and does not hold actual deposits.
          </aside>

          <article className="nex-terms-card">
            {termsSections.map((section) => (
              <section className="nex-terms-section" key={section.title}>
                <h2>{section.title}</h2>
                {section.paragraphs.map((paragraph, index) => (
                  <p key={`${section.title}-${index}`}>{paragraph}</p>
                ))}
              </section>
            ))}

            <nav className="nex-terms-actions" aria-label="Continue to account access">
              <Link className="nex-terms-button nex-terms-button--primary" to="/register">
                Back to Registration
              </Link>
              <Link className="nex-terms-button nex-terms-button--secondary" to="/signin">
                Return to Login
              </Link>
            </nav>
          </article>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

export default TermsPage;
