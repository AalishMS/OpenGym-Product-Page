import { config } from '../config';
import { Title } from './Title';
import './FAQ.css';

export function FAQ() {
  return (
    <section id="faq" className="faq" data-ground="paper" aria-labelledby="faq-title">
      <div className="faq-layout wrap">
        <Title id="faq-title" lines={config.faqSection.headline} />
        <div className="faq-list">
          {config.faq.map((item, index) => (
            <details key={item.q} name="faq" open={index === 0}>
              <summary>
                {item.q}
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16" /><path d="M12 4v16" /></svg>
              </summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
