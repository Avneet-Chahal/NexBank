import React, { useState } from "react";
import "./publicComponents.css";

/**
 * FAQAccordion Component
 * 
 * Accessible accordion item component with animated toggle and keyboard navigation.
 * 
 * @param {object} props
 * @param {Array<{ id: string, question: string, answer: string, category?: string }>} props.items
 */
export function FAQAccordion({ items = [] }) {
  const [openIds, setOpenIds] = useState(() => (items.length > 0 ? [items[0].id] : []));

  const toggleItem = (id) => {
    setOpenIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  if (!items || items.length === 0) {
    return (
      <div className="nex-faq-empty">
        <div className="nex-faq-empty__icon">🔍</div>
        <h4 className="nex-faq-empty__title">No matching questions found</h4>
        <p className="nex-faq-empty__desc">
          Try adjusting your search query or selecting a different category from above.
        </p>
      </div>
    );
  }

  return (
    <div className="nex-faq-accordion" role="region" aria-label="Frequently Asked Questions">
      {items.map((item) => {
        const isOpen = openIds.includes(item.id);
        const headerId = `faq-header-${item.id}`;
        const panelId = `faq-panel-${item.id}`;

        return (
          <div
            key={item.id}
            className={`nex-faq-item ${isOpen ? "nex-faq-item--open" : ""}`}
          >
            <button
              type="button"
              id={headerId}
              className="nex-faq-item__trigger"
              onClick={() => toggleItem(item.id)}
              aria-expanded={isOpen}
              aria-controls={panelId}
            >
              <div className="nex-faq-item__title-wrap">
                {item.category && (
                  <span className="nex-faq-item__cat-badge">{item.category}</span>
                )}
                <span className="nex-faq-item__question">{item.question}</span>
              </div>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                width="18"
                height="18"
                className="nex-faq-item__chevron"
                aria-hidden="true"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            {isOpen && (
              <div
                id={panelId}
                className="nex-faq-item__content"
                role="region"
                aria-labelledby={headerId}
              >
                <div className="nex-faq-item__answer">{item.answer}</div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default FAQAccordion;
