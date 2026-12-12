// The exploded view as a panel over the home stage. This module is a lazy chunk: it is only downloaded when the
// visitor presses the "Despiece" button by the zoom control, and three.js only then, so the home page stays
// WebGL-free until that moment. Closes with its button or Esc; focus goes back to the button.
import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n/index.jsx';
import DespieceSection from './DespieceSection.jsx';

export default function DespieceDialog({ onClose, returnFocus }) {
  const { t } = useI18n();
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    const opener = returnFocus?.current;
    return () => { if (dialog.open) dialog.close(); opener?.focus(); };
  }, [returnFocus]);

  return (
    <dialog ref={ref} className="despiece-dialog" aria-labelledby="despiece-dialog-title" onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <div className="despiece-dialog-head">
        <div>
          <h2 id="despiece-dialog-title" className="small-title">{t('despiece.title')}</h2>
          <p className="despiece-sub">{t('despiece.lead')}</p>
        </div>
        <button type="button" className="button button-small button-ghost" onClick={() => ref.current?.close()}>{t('despiece.close')}</button>
      </div>
      <DespieceSection />
    </dialog>
  );
}
