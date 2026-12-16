import { useEffect, useRef, useState } from 'react';
import { EMAIL, LINKS } from '../data';
import { CutCornerButton } from '../components/Buttons';
import { SettingsRow } from '../components/SettingsRow';

const FIELDS = [
  { key: 'name', label: 'Name', type: 'text', auto: 'name', ph: 'Your name' },
  { key: 'email', label: 'Email', type: 'email', auto: 'email', ph: 'you@mail.com' },
  { key: 'message', label: 'Message', type: 'text', auto: 'off', ph: 'Hi Taimoor, ...' },
] as const;
type FormKey = (typeof FIELDS)[number]['key'];
const EMPTY: Record<FormKey, string> = { name: '', email: '', message: '' };

/**
 * Contact, as an overlay over whatever page the visitor is on: opened from the nav bar's
 * Contact button. Esc, the close button or a click outside the panel closes it.
 */
export function ContactOverlay({ open, onClose, phone }: { open: boolean; onClose: () => void; phone?: boolean }) {
  const [form, setForm] = useState(EMPTY);
  const [sent, setSent] = useState(false);
  const [sel, setSel] = useState(-1);
  const panel = useRef<HTMLDivElement>(null);
  const canSend = form.message.trim().length > 0;

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); onClose(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); prev?.focus?.(); };
  }, [open, onClose]);

  useEffect(() => { if (!open) { setSent(false); } }, [open]);

  if (!open) return null;

  const send = () => {
    if (!canSend) return;
    const subject = `Portfolio message${form.name ? ` from ${form.name}` : ''}`;
    const body = `${form.message}\n\n${form.name}${form.email ? ` <${form.email}>` : ''}`.trim();
    // No backend: hand the message to the visitor's mail client.
    window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setSent(true);
    setForm(EMPTY);
  };

  return (
    <div className={`contact-ov${phone ? ' contact-ov--phone' : ''}`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="contact-ov__panel" role="dialog" aria-modal="true" aria-label="Contact" tabIndex={-1} ref={panel}>
        <div className="contact-ov__head">
          <h2 className="contact-ov__title">CONTACT</h2>
          <button type="button" className="btn-reset contact-ov__close" onClick={onClose} aria-label="Close contact">
            <span className="prompt__cap prompt__cap--word">Esc</span>CLOSE
          </button>
        </div>
        <div className="contact-ov__hair" aria-hidden />

        <span className="section-header contact-ov__sec">CHANNELS</span>
        <div>
          {LINKS.map((l, i) => (
            <SettingsRow
              key={l.label}
              size={phone ? 'md' : 'sm'}
              label={l.label}
              gold={l.gold}
              value={phone ? l.short : l.value}
              href={l.href}
              selected={sel === i}
              onHover={() => setSel(i)}
            />
          ))}
        </div>

        <span className="section-header contact-ov__sec">SEND A MESSAGE</span>
        {sent ? (
          <p className="contact-ov__sent">Transmission ready. Your mail app should open with the message filled in. I'll reply within two days.</p>
        ) : (
          <form className="contact-ov__form" onSubmit={(e) => { e.preventDefault(); send(); }}>
            {FIELDS.map((f) => (
              <label key={f.key} className="contact-ov__field">
                <span className="contact-ov__flabel">{f.label}</span>
                <span className="contact-ov__box">
                {f.key === 'message' ? (
                  <textarea
                    className="contact-ov__input"
                    name={f.key}
                    rows={4}
                    placeholder={f.ph}
                    value={form[f.key]}
                    onChange={(e) => setForm((v) => ({ ...v, [f.key]: e.target.value }))}
                  />
                ) : (
                  <input
                    className="contact-ov__input"
                    name={f.key}
                    type={f.type}
                    autoComplete={f.auto}
                    placeholder={f.ph}
                    value={form[f.key]}
                    onChange={(e) => setForm((v) => ({ ...v, [f.key]: e.target.value }))}
                  />
                )}
                </span>
              </label>
            ))}
            <div className="contact-ov__send">
              <CutCornerButton onClick={send} disabled={!canSend}>SEND MESSAGE</CutCornerButton>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
