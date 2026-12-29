/**
 * __testStorage.ts — тестовая подмена localStorage для node-окружения vitest.
 *
 * src/game/storage.ts читает localStorage напрямую; в node-окружении его нет,
 * поэтому тесты профиля подсовывают here-memory-заглушку. Не импортировать в рантайме.
 */

interface Store {
  get<T>(key: string, fallback: T): T;
  set<T>(key: string, value: T): void;
  remove(key: string): void;
}

export function installLocalStorage(store: Store): void {
  const shim = {
    getItem: (key: string) => {
      // storage.ts добавляет префикс "game." сам — здесь ключ уже полный.
      const value = store.get<unknown>(key, null);
      return value === null ? null : JSON.stringify(value);
    },
    setItem: (key: string, value: string) => {
      try {
        store.set(key, JSON.parse(value));
      } catch {
        /* некорректный JSON в тесте игнорируем */
      }
    },
    removeItem: (key: string) => store.remove(key),
    clear: () => store.remove("profile"),
  };
  (globalThis as unknown as { localStorage: unknown }).localStorage = shim;
}
