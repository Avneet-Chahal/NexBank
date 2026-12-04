import React, { useState } from "react";
import PublicNavbar from "../../components/common/PublicNavbar";
import PublicFooter from "../../components/common/PublicFooter";
import PageHero from "../../components/public/PageHero";
import ContactForm from "../../components/public/ContactForm";
import "./Contact.css";

/**
 * NexBank Contact Us & Branch Locator Page
 * 
 * Provides:
 * - Live contact enquiry form wired to POST /api/tickets/inquiry
 * - Customer care contact coordinates (demo toll-free & email)
 * - Sample Branch & ATM Locator with city filtering
 */
export function ContactPage() {
  const [selectedCity, setSelectedCity] = useState("all");

  const SAMPLE_BRANCHES = [
    {
      id: "BR-DEL-01",
      city: "New Delhi",
      name: "Connaught Place Flagship Branch & ATM",
      address: "14 Barakhamba Road, Connaught Place, New Delhi - 110001",
      ifsc: "NXBK0001001",
      micr: "110884001",
      timings: "09:30 AM – 04:30 PM (Mon-Sat, 2nd & 4th Sat Off)",
      phone: "+91 11 2345 6789",
      services: ["24x7 Cash Deposit ATM", "Forex Desk", "Locker Facility", "Priority Lounge"]
    },
    {
      id: "BR-MUM-02",
      city: "Mumbai",
      name: "Bandra Kurla Complex (BKC) Branch",
      address: "Tower 3, G Block, Bandra Kurla Complex, Mumbai - 400051",
      ifsc: "NXBK0002001",
      micr: "400884002",
      timings: "09:30 AM – 04:30 PM (Mon-Sat)",
      phone: "+91 22 4567 8901",
      services: ["24x7 Cash Deposit ATM", "Corporate Banking", "Wealth Management", "Forex Desk"]
    },
    {
      id: "BR-BLR-03",
      city: "Bengaluru",
      name: "MG Road Technology Centre Branch",
      address: "88 MG Road, Near Trinity Metro, Bengaluru - 560001",
      ifsc: "NXBK0003001",
      micr: "560884003",
      timings: "09:30 AM – 04:30 PM (Mon-Sat)",
      phone: "+91 80 3456 7890",
      services: ["24x7 Cash Deposit ATM", "Startup Banking Desk", "Locker Facility"]
    },
    {
      id: "BR-HYD-04",
      city: "Hyderabad",
      name: "HITEC City Cyber Towers Branch",
      address: "Plot 12, Phase 2, HITEC City, Madhapur, Hyderabad - 500081",
      ifsc: "NXBK0004001",
      micr: "500884004",
      timings: "09:30 AM – 04:30 PM (Mon-Sat)",
      phone: "+91 40 2345 6781",
      services: ["24x7 Cash Deposit ATM", "Forex Desk", "Priority Lounge"]
    },
    {
      id: "BR-CHE-05",
      city: "Chennai",
      name: "Anna Salai Metro Branch",
      address: "450 Anna Salai, Teynampet, Chennai - 600018",
      ifsc: "NXBK0005001",
      micr: "600884005",
      timings: "09:30 AM – 04:30 PM (Mon-Sat)",
      phone: "+91 44 2856 7892",
      services: ["24x7 Cash Deposit ATM", "Locker Facility", "Retail Banking"]
    }
  ];

  const filteredBranches = selectedCity === "all"
    ? SAMPLE_BRANCHES
    : SAMPLE_BRANCHES.filter((b) => b.city.toLowerCase() === selectedCity.toLowerCase());

  return (
    <div className="nex-contact-page">
      <PublicNavbar activePage="contact" />

      {/* Page Hero */}
      <PageHero
        badge="24x7 Client Assistance"
        title="Get in Touch with NexBank"
        subtitle="Have a question about our banking products, technical portal assistance, or need branch support? Our customer care specialists are here to assist you."
        breadcrumbs={[{ label: "Contact Us" }]}
      />

      <main className="nex-contact-content">
        <div className="nex-contact-container">

          {/* Top Form & Info Grid */}
          <div className="nex-contact-main-grid">
            
            {/* Left: Contact Enquiry Form */}
            <div className="nex-contact-form-column">
              <div className="nex-column-header">
                <span className="nex-section-badge">Send an Inquiry</span>
                <h2 className="nex-column-title">Submit a Customer Request</h2>
                <p className="nex-column-desc">
                  Fill out the form below. Your message will be routed to our specialized support queue and acknowledged with a reference tracking ID.
                </p>
              </div>

              <ContactForm />
            </div>

            {/* Right: Direct Contact Details & Hotlines */}
            <div className="nex-contact-info-column">
              <div className="nex-info-card">
                <h3 className="nex-info-card__title">Direct Contact Channels</h3>
                <p className="nex-info-card__desc">
                  Prefer direct communication? Connect through our dedicated support helplines.
                </p>

                <div className="nex-info-list">
                  <div className="nex-info-item">
                    <div className="nex-info-item__icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                      </svg>
                    </div>
                    <div>
                      <span className="nex-info-item__lbl">Toll-Free Helpline (Demo)</span>
                      <strong className="nex-info-item__val">1800-NEX-BANK (1800-639-2265)</strong>
                      <span className="nex-info-item__note">24 hours a day, 7 days a week</span>
                    </div>
                  </div>

                  <div className="nex-info-item">
                    <div className="nex-info-item__icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                        <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                        <polyline points="22,6 12,13 2,6" />
                      </svg>
                    </div>
                    <div>
                      <span className="nex-info-item__lbl">Official Support Email</span>
                      <strong className="nex-info-item__val">support@nexbank.com</strong>
                      <span className="nex-info-item__note">Response within 24 business hours</span>
                    </div>
                  </div>

                  <div className="nex-info-item">
                    <div className="nex-info-item__icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                        <circle cx="12" cy="10" r="3" />
                      </svg>
                    </div>
                    <div>
                      <span className="nex-info-item__lbl">Corporate Head Office (Demo)</span>
                      <strong className="nex-info-item__val">NexBank Central Towers</strong>
                      <span className="nex-info-item__note">Level 12, Barakhamba Road, Connaught Place, New Delhi - 110001</span>
                    </div>
                  </div>
                </div>

                <div className="nex-grievance-box">
                  <h4 className="nex-grievance-title">Grievance Redressal Desk</h4>
                  <p className="nex-grievance-desc">
                    In compliance with Reserve Bank of India (RBI) Ombudsman guidelines, customer complaints receive senior review if unresolved after 48 hours.
                  </p>
                  <span className="nex-grievance-email">grievance-officer@nexbank.com</span>
                </div>
              </div>
            </div>

          </div>

          {/* Section 2: Sample Branch & ATM Locator */}
          <div className="nex-locator-section">
            <div className="nex-section-header">
              <span className="nex-section-badge">Physical Touchpoints</span>
              <h2 className="nex-section-title">Branch &amp; 24x7 ATM Locator</h2>
              <p className="nex-section-desc">
                Find sample demonstration branches and cash deposit kiosks across key metropolitan banking circles.
              </p>
            </div>

            {/* City Filter Pills */}
            <div className="nex-city-pills">
              {["all", "New Delhi", "Mumbai", "Bengaluru", "Hyderabad", "Chennai"].map((city) => (
                <button
                  key={city}
                  type="button"
                  className={`nex-city-pill ${selectedCity === city ? "nex-city-pill--active" : ""}`}
                  onClick={() => setSelectedCity(city)}
                >
                  {city === "all" ? "All Major Cities" : city}
                </button>
              ))}
            </div>

            {/* Branches List */}
            <div className="nex-branches-grid">
              {filteredBranches.map((branch) => (
                <div key={branch.id} className="nex-branch-card">
                  <div className="nex-branch-card__top">
                    <span className="nex-branch-city">{branch.city}</span>
                    <span className="nex-branch-ifsc">{branch.ifsc}</span>
                  </div>

                  <h3 className="nex-branch-name">{branch.name}</h3>
                  <p className="nex-branch-address">{branch.address}</p>

                  <div className="nex-branch-meta">
                    <div className="nex-meta-row">
                      <span className="nex-meta-lbl">Working Hours:</span>
                      <span className="nex-meta-val">{branch.timings}</span>
                    </div>
                    <div className="nex-meta-row">
                      <span className="nex-meta-lbl">Direct Phone:</span>
                      <span className="nex-meta-val">{branch.phone}</span>
                    </div>
                  </div>

                  <div className="nex-branch-services">
                    {branch.services.map((svc, i) => (
                      <span key={i} className="nex-service-tag">{svc}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <p className="nex-locator-disclaimer">
              *Notice: Branch names, IFSC codes, and addresses are fictionalized demonstration mockups for full-stack academic simulation.
            </p>
          </div>

        </div>
      </main>

      <PublicFooter />
    </div>
  );
}

export default ContactPage;
