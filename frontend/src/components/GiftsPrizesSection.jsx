import React from 'react';
import { PRIZES_CONTENT } from '../config/events';
import { PrizeIcon } from './EventIllustrations';

export default function GiftsPrizesSection() {
  return (
    <section className="prizes-section" aria-labelledby="prizes-heading">
      <div className="prizes-head">
        <span className="eyebrow">REWARDS &amp; RECOGNITION</span>
        <h2 id="prizes-heading">{PRIZES_CONTENT.heading}</h2>
      </div>

      <div className="prizes-grid">
        {PRIZES_CONTENT.items.map((item) => (
          <article key={item.id} className="prize-card">
            <div className="prize-icon-wrap">
              <PrizeIcon kind={item.icon} />
            </div>
            <h3>{item.title}</h3>
            <p>{item.description}</p>
          </article>
        ))}
      </div>

      <p className="prizes-closing">{PRIZES_CONTENT.closing}</p>
    </section>
  );
}
