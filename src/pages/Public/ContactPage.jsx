import React from "react";
import { Link } from "react-router-dom";
import PublicNavbar from "../../components/common/PublicNavbar";
import PublicFooter from "../../components/common/PublicFooter";
import Breadcrumbs from "../../components/public/Breadcrumbs";
import ContactForm from "../../components/public/ContactForm";
import "./Contact.css";

function ContactPage() {
  return (
    <div className="nex-contact-page">
      <PublicNavbar activePage="contact" />
      <main>
        <section className="nex-contact-hero" aria-labelledby="nex-contact-title">
          <div className="nex-contact-hero__glow" aria-hidden="true" />
          <div className="nex-contact-hero__inner">
            <div className="nex-contact-hero__copy">
              <Breadcrumbs items={[{ label: "Contact" }]} />
              <span className="nex-contact-eyebrow">NexBank Support</span>
              <h1 id="nex-contact-title">
                How can we help?
                <span> We are listening.</span>
              </h1>
              <p>
                Send a question, report a technical issue, or share feedback
                about NexBank using the support inquiry form.
              </p>
              <div className="nex-contact-hero__actions">
                <a className="nex-contact-button nex-contact-button--primary" href="#contact-form">
                  Send an inquiry
                </a>
                <Link className="nex-contact-button nex-contact-button--secondary" to="/help">
                  Browse Help &amp; FAQs
                </Link>
              </div>
            </div>

            <div className="nex-contact-flow" aria-label="How a support inquiry works">
              <div className="nex-contact-flow__header">
                <span className="nex-contact-flow__eyebrow">SUPPORT · INQUIRIES</span>
                <span className="nex-contact-flow__icon" aria-hidden="true">?</span>
              </div>
              <h2>A simple path to the support queue</h2>
              <div className="nex-contact-flow__steps">
                <div className="nex-contact-flow__step">
                  <span>01</span>
                  <div><strong>Share your question</strong><small>Use the contact form</small></div>
                </div>
                <div className="nex-contact-flow__step">
                  <span>02</span>
                  <div><strong>Ticket is registered</strong><small>Through the existing support workflow</small></div>
                </div>
                <div className="nex-contact-flow__step">
                  <span>03</span>
                  <div><strong>Keep the reference</strong><small>Shown after successful submission</small></div>
                </div>
              </div>
              <p className="nex-contact-flow__note">
                Please do not include passwords, verification codes, or real financial details.
              </p>
            </div>
          </div>
        </section>

        <section className="nex-contact-content" aria-labelledby="nex-contact-form-title">
          <div className="nex-contact-container">
            <div className="nex-contact-section-heading">
              <span className="nex-contact-eyebrow">Get in touch</span>
              <h2 id="nex-contact-form-title">Send a support inquiry</h2>
              <p>
                Share enough detail for the team to understand your question.
                Do not share passwords, verification codes, or sensitive financial details.
              </p>
            </div>

            <div className="nex-contact-main-grid">
              <section className="nex-contact-form-panel" id="contact-form" aria-label="Support inquiry form">
                <ContactForm />
              </section>

              <aside className="nex-contact-info" aria-labelledby="nex-contact-info-title">
                <span className="nex-contact-info__eyebrow">Support information</span>
                <h3 id="nex-contact-info-title">How support works</h3>
                <p>
                  Contact requests use NexBank's existing support-ticket workflow.
                  A reference is displayed only after the request is accepted.
                </p>

                <div className="nex-contact-info__item">
                  <span className="nex-contact-info__number">01</span>
                  <div>
                    <strong>Use the form</strong>
                    <span>This is the public contact channel for NexBank questions and feedback.</span>
                  </div>
                </div>
                <div className="nex-contact-info__item">
                  <span className="nex-contact-info__number">02</span>
                  <div>
                    <strong>Keep the reference ID</strong>
                    <span>The form shows the ticket reference returned by the support service.</span>
                  </div>
                </div>

                <Link className="nex-contact-info__help-link" to="/help">
                  Visit Help &amp; FAQs <span aria-hidden="true">→</span>
                </Link>
              </aside>
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}

export default ContactPage;
