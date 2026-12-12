// The exploded view on its own page (#/despiece): the same drivetrain schematic of the hero as the panel on the
// home page. three.js is a lazy chunk that only the exploded view loads.
import { useI18n } from '../i18n/index.jsx';
import DespieceSection from '../despiece/DespieceSection.jsx';
import { useTitle } from '../components/ui.jsx';

export default function DespiecePage() {
  const { t } = useI18n();
  useTitle(t('nav.despiece'));
  return (
    <div className="page despiece-page">
      <header className="page-head">
        <p className="eyebrow">{t('despiece.eyebrow')}</p>
        <h1>{t('despiece.title')}</h1>
        <p className="lead">{t('despiece.lead')}</p>
      </header>
      <DespieceSection />
    </div>
  );
}
