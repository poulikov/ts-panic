import { useState } from "react";
import { useLeaderboardTop } from "@/hooks/useLeaderboard";
import { IS_STATIC_PAGES } from "@/lib/runtimeMode";
import { GameIcon } from "./GameIcons";

export function LeaderboardPanel({
  highlightId,
  compact = false,
}: {
  highlightId?: number | null;
  compact?: boolean;
}) {
  const [refreshing, setRefreshing] = useState(false);
  const query = useLeaderboardTop();

  const refresh = async () => {
    setRefreshing(true);
    try {
      await query.refresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className={`leaderboard-panel ${compact ? "leaderboard-compact" : ""}`}>
      <div className="leaderboard-head">
        <div>
          <div className="eyebrow">{IS_STATIC_PAGES ? "Локальная таблица браузера" : "Глобальная таблица MegaCore"}</div>
          <h3>Зал героев и уволенных</h3>
        </div>
        <button type="button" className="btn btn-ghost btn-icon-only" onClick={refresh} aria-label="Обновить таблицу рекордов" title="Обновить таблицу">
          <GameIcon name="RefreshCw" size={18} className={refreshing || query.isFetching ? "spin-icon" : ""} />
        </button>
      </div>

      {query.isLoading ? (
        <div className="leaderboard-state" role="status">Загружаем корпоративные рейтинги…</div>
      ) : query.isError ? (
        <div className="leaderboard-state leaderboard-error" role="status">
          <p>Таблица временно ушла на планёрку. Игра работает, а твой локальный рекорд сохраняется.</p>
          <button type="button" className="btn btn-secondary btn-small" onClick={refresh}>
            Повторить запрос
          </button>
        </div>
      ) : (
        <ol className="leaderboard-list">
          {(query.data ?? []).slice(0, compact ? 7 : 12).map((entry, index) => {
            const highlighted = highlightId != null && entry.id === highlightId;
            return (
              <li key={entry.id} className={`leaderboard-row ${highlighted ? "is-highlighted" : ""}`}>
                <span className={`leaderboard-rank rank-${index + 1}`}>
                  {index === 0 ? <GameIcon name="Crown" size={17} /> : index + 1}
                </span>
                <div className="leaderboard-person">
                  <div className="leaderboard-name">
                    {entry.nickname}
                    {entry.isBenchmark && <span className="benchmark-tag">БЕНЧМАРК</span>}
                  </div>
                  <div className="leaderboard-rank-title">{entry.rankTitle}</div>
                </div>
                <div className="leaderboard-meta">
                  <strong>{entry.score.toLocaleString("ru-RU")}</strong>
                  <span>день {entry.day} · {entry.accuracy}%</span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <p className="leaderboard-note">
        {IS_STATIC_PAGES
          ? "Версия на GitHub Pages — статическая: твои результаты хранятся только в этом браузере (localStorage), без общего сервера. Строки «бенчмарк» — эталоны MegaCore."
          : "Строки с пометкой «бенчмарк» — эталонные результаты коллег MegaCore. Остальные записи — реальные игроки."}
      </p>
    </div>
  );
}
