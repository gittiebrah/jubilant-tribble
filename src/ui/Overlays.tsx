import { useGame } from '../store';

export function Toasts() {
  const g = useGame();
  return (
    <div className="toasts" aria-live="polite">
      {g.toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tone}`}>
          <strong>{t.title}</strong>
          {t.detail && <span>{t.detail}</span>}
          <button className="toast-x" aria-label="Dismiss" onClick={() => g.dismiss(t.id)}>×</button>
        </div>
      ))}
    </div>
  );
}
