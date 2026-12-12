const STORAGE_PREFIX = 'future-exchange-news-read-v1:';

export const isImportantNews = (item) => item.day > 0 && Boolean(item.report || item.change);
export const newsKey = (item) => JSON.stringify([item.day, item.id, item.title]);

export class NewsInbox {
  scope = null;
  published = new Map();
  read = new Set();
  saved = new Map();

  constructor(storage) {
    this.storage = storage;
  }

  get storageKey() {
    return STORAGE_PREFIX + this.scope;
  }
  get unreadCount() {
    return [...this.published.keys()].filter((key) => !this.read.has(key)).length;
  }

  isUnread(key) {
    return this.published.has(key) && !this.read.has(key);
  }

  update(scope, stories) {
    const published = new Map(stories.filter(isImportantNews).map((item) => [newsKey(item), item]));
    if (scope !== this.scope) {
      this.scope = scope;
      this.published = published;
      const previous = this.restore();
      this.read = previous ?? this.saved.get(scope) ?? new Set(published.keys());
      if (!previous) this.persist();
      return [];
    }
    const added = [...published].filter(([key]) => !this.published.has(key) && !this.read.has(key));
    this.published = published;
    return added.map(([, story]) => story);
  }

  restore() {
    try {
      const stored = JSON.parse(this.storage.getItem(this.storageKey));
      return Array.isArray(stored) ? new Set(stored) : null;
    } catch {
      return null;
    }
  }

  mergeRead() {
    const stored = this.restore();
    if (stored) for (const key of stored) this.read.add(key);
  }

  persist() {
    this.saved.set(this.scope, this.read);
    try {
      this.storage.setItem(this.storageKey, JSON.stringify([...this.read]));
    } catch {
      /* Read state is still available for this tab. */
    }
  }

  markRead(keys = this.published.keys()) {
    this.mergeRead();
    for (const key of keys) if (this.published.has(key)) this.read.add(key);
    this.persist();
  }
}
