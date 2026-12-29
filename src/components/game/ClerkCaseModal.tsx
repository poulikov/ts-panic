import { useState } from "react";
import { loadClerkCase, ENDINGS_SEEN_HINT } from "@/game/clerkCase";
import { STORY_CHAPTERS } from "@/game/story";
import { ENDING_IDS, ENDING_CHOICES } from "@/game/storyEndings";
import { storage } from "@/game/storage";
import { GameIcon } from "./GameIcons";

/**
 * «Дело Клерка» — вкладка расследования (задача 3.3):
 * фрагменты улик, виденные финалы (невиденные — силуэт с намёком), сброс досье.
 */
/**
 * «Дело Клерка» — вкладка расследования (задача 3.3):
 * фрагменты улик копятся между ранами, невиденные финалы — силуэт с намёком.
 * Сброс — только кнопка «Сжечь досье» (критерий 3.3).
 */
export function ClerkCaseModal({ onClose, onBurn }: { onClose: () => void; onBurn: () => void }) {
  const [state, setState] = useState(() => loadClerkCase(storage));

  const burn = () => {
    onBurn();
    setState({ fragments: [], endingsSeen: [], finaleRuns: 0 });
  };

  const remaining = ENDING_IDS.filter((id) => !state.endingsSeen.includes(id)).length;
  const empty = state.fragments.length === 0 && state.endingsSeen.length === 0;

  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal-card modal-medium" role="dialog" aria-modal="true" aria-labelledby="case-title">
        <div className="modal-header">
          <div>
            <div className="eyebrow">Внутреннее расследование MegaCore</div>
            <h2 id="case-title">Дело Клерка-9000</h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon-only" onClick={onClose} aria-label="Закрыть досье">
            <GameIcon name="X" size={22} />
          </button>
        </div>

        <p className="modal-copy">
          {empty
            ? ENDINGS_SEEN_HINT
            : `Собрано фрагментов улик: ${state.fragments.length} · Видено финалов: ${state.endingsSeen.length} из ${ENDING_IDS.length} · Развилок пройдено: ${state.finaleRuns}`}
        </p>

        <div className="case-section">
          <h3>Фрагменты улик</h3>
          {state.fragments.length === 0 ? (
            <p className="case-empty">
              Пока пусто. Играй Карьеру: в дни 3–4 верные штампы по «приватности» и «контексту» собирают улики против Клерка.
            </p>
          ) : (
            <ul className="case-fragments">
              {state.fragments.map((f, i) => (
                <li key={`${i}:${f.slice(0, 24)}`}>
                  <GameIcon name="Search" size={14} /> {f}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="case-section">
          <h3>Финалы</h3>
          <div className="case-endings">
            {ENDING_IDS.map((id) => {
              const choice = ENDING_CHOICES.find((c) => c.id === id)!;
              const seen = state.endingsSeen.includes(id);
              return (
                <div key={id} className={`case-ending ${seen ? "is-seen" : "is-silhouette"}`}>
                  <GameIcon name={seen ? choice.icon : "Lock"} size={20} />
                  <div>
                    <strong>{seen ? choice.title : "???"}</strong>
                    <span>{seen ? choice.description : "Намёк: дойди до развилки с уликами и выбери эту ветку."}</span>
                  </div>
                </div>
              );
            })}
          </div>
          {remaining > 0 && <p className="case-empty">Ещё не открыто финалов: {remaining}. Силуэты ждут своей развилки.</p>}
        </div>

        <div className="case-section">
          <h3>Хронология расследования</h3>
          <ol className="case-chapters">
            {STORY_CHAPTERS.map((ch) => (
              <li key={ch.id}>
                <strong>День {ch.day} · {ch.title}</strong>
                <span>{ch.clerkState}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="modal-footer-row">
          <button type="button" className="btn btn-ghost" onClick={burn} disabled={empty}>
            <GameIcon name="Ban" size={16} /> Сжечь досье
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Понятно
          </button>
        </div>
      </section>
    </div>
  );
}
