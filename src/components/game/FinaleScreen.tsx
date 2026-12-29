import { ENDING_CHOICES } from "@/game/storyEndings";
import type { EndingId, GameSnapshot } from "@/game/types";
import { GameIcon } from "./GameIcons";

/**
 * Экран развилки финала (задача 3.2): три действия, доступность — от флагов ранна.
 * Неоткрытые действия показываются силуэтом с подсказкой (как «Дело Клерка»).
 */
export function FinaleScreen({
  snap,
  onChoose,
}: {
  snap: GameSnapshot;
  onChoose: (choice: EndingId) => void;
}) {
  const flags = snap.story?.flags;
  const evidence = flags?.evidenceFragments ?? 0;
  const betrayed = Boolean(flags?.salesBetrays);

  return (
    <div className="screen-overlay end-screen-overlay">
      <section className="end-layout" role="dialog" aria-modal="true" aria-labelledby="finale-title">
        <div className="end-hero end-victory finale-hero">
          <div className="end-badge">
            <GameIcon name="Gavel" size={22} />
            Последняя смена закрыта — дело Клерка-9000 на твоём столе
          </div>
          <h2 id="finale-title">Развилка финала</h2>
          <p className="end-reason">
            Улики: {evidence}. Отдел продаж: {betrayed ? "уже продал твои решения инвесторам" : "пока держится"}.
            Клерк-9000 ждёт твоего штампа — и это единственный штамп, который нельзя отложить до понедельника.
          </p>

          <div className="finale-choices">
            {ENDING_CHOICES.map((choice) => {
              const available = choice.available(flags ?? {
                evidenceFragments: 0,
                clerkHidden: false,
                clerkExposed: false,
                salesBetrays: false,
                sponsorFriendsCount: 0,
                clerkLeakedToPress: false,
              });
              return (
                <button
                  key={choice.id}
                  type="button"
                  className={`finale-choice ${available ? "" : "is-locked"}`}
                  onClick={() => available && onChoose(choice.id)}
                  disabled={!available}
                  aria-disabled={!available}
                >
                  <span className="finale-choice-icon">
                    <GameIcon name={available ? choice.icon : "Lock"} size={24} />
                  </span>
                  <span className="finale-choice-body">
                    <strong>{available ? choice.title : "???"}</strong>
                    <span>{available ? choice.description : choice.lockedHint}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <p className="finale-note">
            Выбор влияет на ранг, титр и подпись в таблице рекордов. Эпилог включится в кадровый отчёт — один раз за забег.
          </p>
        </div>
      </section>
    </div>
  );
}
