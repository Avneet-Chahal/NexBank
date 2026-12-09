import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import PublicNavbar from "../../components/common/PublicNavbar";
import PublicFooter from "../../components/common/PublicFooter";
import Breadcrumbs from "../../components/public/Breadcrumbs";
import FAQAccordion from "../../components/public/FAQAccordion";
import "./Help.css";

const FAQ_DATA = [
  {
    id: "accounts-overview",
    category: "Accounts",
    question: "Where can I view account details and balances?",
    answer:
      "Sign in and open the Accounts area to review your demo account list, details, balances, and supported preferences. All balances shown in NexBank are simulated."
  },
  {
    id: "accounts-academic",
    category: "Accounts",
    question: "Is NexBank a real bank?",
    answer:
      "No. NexBank is an academic full-stack banking simulation, not a licensed bank. It does not accept deposits or provide live banking services."
  },
  {
    id: "transactions-history",
    category: "Transactions",
    question: "Where can I review transaction history?",
    answer:
      "Review recent activity in the customer portal or open Statements to filter by account, date range, type, and status. Statements can be exported as CSV or PDF."
  },
  {
    id: "transactions-real",
    category: "Transactions",
    question: "Do transaction records represent real payments?",
    answer:
      "No. Transactions in NexBank are demo records. They do not represent real card purchases, deposits, or payments settled through a financial institution."
  },
  {
    id: "transfers-real",
    category: "Transfers",
    question: "Are transfers sent to real bank accounts?",
    answer:
      "No. The transfer screens demonstrate an in-app workflow and show simulated history. No funds are sent or settled through real banking networks."
  },
  {
    id: "transfers-beneficiaries",
    category: "Transfers",
    question: "Can I save and reuse beneficiaries?",
    answer:
      "Yes. You can manage saved payees in the Transfers area and select them during a simulated transfer. Saving a payee does not initiate a payment."
  },
  {
    id: "cards-virtual",
    category: "Cards",
    question: "Are NexBank cards physical or usable for real purchases?",
    answer:
      "No. The Cards area displays virtual card records for the academic simulation. No physical cards are issued and no real card network is connected."
  },
  {
    id: "cards-controls",
    category: "Cards",
    question: "What card controls can I try in the demo?",
    answer:
      "The Cards area includes freeze and unfreeze controls, plus supported channel and spending-limit settings. These controls affect demo card records only; they do not control a real payment card."
  },
  {
    id: "budgets-tracking",
    category: "Budgets",
    question: "How does the Budget Planner track spending?",
    answer:
      "A budget is associated with a category and month. Its spent amount is calculated from eligible expense transactions in that category and month, and the page shows the remaining amount and progress."
  },
  {
    id: "budgets-edit",
    category: "Budgets",
    question: "Can I change or remove a budget?",
    answer:
      "Yes. In Budget Planner, you can create or update a category budget for a month and remove a budget. These are planning tools using NexBank demo data."
  },
  {
    id: "goals-purpose",
    category: "Savings Goals",
    question: "What can I track with Savings Goals?",
    answer:
      "Create a goal with a name, target amount, and target date, then review its saved amount and progress in the customer portal."
  },
  {
    id: "goals-contributions",
    category: "Savings Goals",
    question: "Are savings-goal contributions real deposits?",
    answer:
      "No. Contributions allocate demo account funds to update goal progress and require a connected account ledger. If that ledger is unavailable, the contribution cannot be processed."
  },
  {
    id: "security-passwords",
    category: "Security",
    question: "How does NexBank handle passwords and sign-ins?",
    answer:
      "Passwords are hashed with bcrypt before storage. The server signs and verifies JWTs for protected routes; JWTs are signed, not encrypted. Their lifetime is configurable and defaults to 24 hours."
  },
  {
    id: "security-nexshield",
    category: "Security",
    question: "Does NexShield block suspicious transactions?",
    answer:
      "No. NexShield provides on-demand anomaly analysis of eligible transaction history. Its scores are not fraud probabilities and do not block, reject, or alter transactions; records with too little comparable history may remain unscored."
  },
  {
    id: "support-contact",
    category: "Support",
    question: "How can I submit a support inquiry?",
    answer:
      "Use the Contact Us form to submit a question about the NexBank demo. When the support service accepts it, the form displays the reference returned by the support-ticket workflow."
  },
  {
    id: "support-channels",
    category: "Support",
    question: "Can I call a support number or visit a branch?",
    answer:
      "No. NexBank is an academic simulation and does not provide live customer care, phone support, or branch services. Use Help & FAQs or the Contact Us form for demo questions; no response-time guarantee is offered."
  }
];

const CATEGORIES = [
  { key: "all", label: "All topics" },
  { key: "Accounts", label: "Accounts" },
  { key: "Transactions", label: "Transactions" },
  { key: "Transfers", label: "Transfers" },
  { key: "Cards", label: "Cards" },
  { key: "Budgets", label: "Budgets" },
  { key: "Savings Goals", label: "Savings goals" },
  { key: "Security", label: "Security" },
  { key: "Support", label: "Support" }
];

export function HelpPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredFaqs = useMemo(
    () =>
      FAQ_DATA.filter((item) => {
        const matchesCategory =
          selectedCategory === "all" || item.category === selectedCategory;
        const matchesSearch =
          !normalizedQuery ||
          item.question.toLowerCase().includes(normalizedQuery) ||
          item.answer.toLowerCase().includes(normalizedQuery) ||
          item.category.toLowerCase().includes(normalizedQuery);

        return matchesCategory && matchesSearch;
      }),
    [normalizedQuery, selectedCategory]
  );

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedCategory("all");
  };

  return (
    <div className="nex-help-page">
      <PublicNavbar activePage="help" />
      <main>
        <section className="nex-help-hero" aria-labelledby="nex-help-title">
          <div className="nex-help-hero__glow" aria-hidden="true" />
          <div className="nex-help-hero__inner">
            <div className="nex-help-hero__copy">
              <Breadcrumbs items={[{ label: "Help & FAQs" }]} />
              <span className="nex-help-eyebrow">Help Centre</span>
              <h1 id="nex-help-title">
                Help, made
                <span> easy to find.</span>
              </h1>
              <p>
                Clear answers about NexBank accounts, simulated activity,
                customer tools, and how NexBank works.
              </p>
              <div className="nex-help-hero__actions">
                <Link className="nex-help-button nex-help-button--primary" to="/contact">
                  Contact Us
                </Link>
                <Link className="nex-help-button nex-help-button--secondary" to="/signin">
                  Sign In
                </Link>
              </div>
            </div>

            <div className="nex-help-hero-card" aria-label="Help centre information">
              <div className="nex-help-hero-card__top">
                <span className="nex-help-hero-card__eyebrow">NEXBANK · HELP CENTRE</span>
                <span className="nex-help-hero-card__mark" aria-hidden="true">?</span>
              </div>
              <h2>Find the right next step.</h2>
              <div className="nex-help-hero-card__topics">
                <div><span>01</span><strong>Search answers</strong><small>Explore common questions</small></div>
                <div><span>02</span><strong>Choose a topic</strong><small>Filter by platform area</small></div>
                <div><span>03</span><strong>Contact the team</strong><small>Use the support inquiry form</small></div>
              </div>
            </div>
          </div>
        </section>

        <section className="nex-help-content" aria-label="Searchable help questions">
          <div className="nex-help-container">
            <div className="nex-help-search-card">
              <label className="nex-help-search-label" htmlFor="nex-help-search">
                Search Help &amp; FAQs
              </label>
              <div className="nex-help-search-box">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  width="20"
                  height="20"
                  className="nex-search-icon"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m16 16 4 4" />
                </svg>
                <input
                  id="nex-help-search"
                  type="search"
                  className="nex-help-search-input"
                  placeholder="Search accounts, transfers, cards, security..."
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="nex-search-clear-btn"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                )}
              </div>

              <div className="nex-help-category-group" role="group" aria-label="Filter FAQs by category">
                {CATEGORIES.map((category) => (
                  <button
                    key={category.key}
                    type="button"
                    className={`nex-cat-pill ${selectedCategory === category.key ? "nex-cat-pill--active" : ""}`}
                    onClick={() => setSelectedCategory(category.key)}
                    aria-pressed={selectedCategory === category.key}
                  >
                    {category.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="nex-help-status-row">
              <p className="nex-help-count" role="status" aria-live="polite">
                {filteredFaqs.length} {filteredFaqs.length === 1 ? "answer" : "answers"}
                {normalizedQuery ? ` for "${searchQuery.trim()}"` : ""}
                {selectedCategory !== "all" ? ` in ${selectedCategory}` : ""}
              </p>
              {(searchQuery || selectedCategory !== "all") && (
                <button
                  type="button"
                  className="nex-reset-filters-btn"
                  onClick={resetFilters}
                >
                  Clear search and filters
                </button>
              )}
            </div>

            <FAQAccordion items={filteredFaqs} />

            <section className="nex-help-contact-cta" aria-labelledby="nex-help-contact-title">
              <div className="nex-help-contact-cta__copy">
                <span className="nex-help-eyebrow">Still need help?</span>
                <h2 id="nex-help-contact-title">We can help with NexBank.</h2>
                <p>
                  Send a support inquiry through Contact Us, or sign in to
                  explore the customer tools.
                </p>
              </div>
              <div className="nex-help-contact-cta__actions">
                <Link className="nex-help-button nex-help-button--primary" to="/contact">
                  Contact Us
                </Link>
                <Link className="nex-help-button nex-help-button--outline" to="/signin">
                  Sign In
                </Link>
              </div>
            </section>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}

export default HelpPage;
