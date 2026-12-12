// The live 3D stage of the drivetrain schematic. Loaded with React.lazy only when the exploded view opens, so
// three.js stays out of the home page (its own chunk).
import { useEffect, useRef } from 'react';
import { SchematicViewer } from './schematic.js';

const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export default function DespieceStage({ explode, running, selected, resetKey, labels, label, onSelect, onReady, onLost }) {
  const host = useRef(null);
  const viewer = useRef(null);
  const cb = useRef({});
  cb.current = { onSelect, onReady, onLost };

  useEffect(() => {
    const v = new SchematicViewer(host.current, {
      reducedMotion: prefersReducedMotion(),
      onSelect: (id) => cb.current.onSelect?.(id),
      onReady: () => cb.current.onReady?.(),
      onLost: () => cb.current.onLost?.(),
    });
    viewer.current = v;
    return () => { v.dispose(); viewer.current = null; };
  }, []);

  useEffect(() => { viewer.current?.setExplode(explode); }, [explode]);
  useEffect(() => { viewer.current?.setRunning(running); }, [running]);
  useEffect(() => { viewer.current?.select(selected); }, [selected]);
  useEffect(() => { viewer.current?.setLabels(labels); }, [labels]);
  useEffect(() => { if (resetKey) viewer.current?.frame(); }, [resetKey]);

  return <div ref={host} className="despiece-host" role="img" aria-label={label} />;
}
