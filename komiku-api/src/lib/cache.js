export class MemoryCache {
  #items = new Map();
  constructor(ttlMs = 120_000, maxEntries = 500) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
  }
  get(key) {
    const item = this.#items.get(key);
    if (!item) return undefined;
    if (item.expiresAt <= Date.now()) {
      this.#items.delete(key);
      return undefined;
    }
    return item.value;
  }
  set(key, value, ttlMs = this.ttlMs) {
    if (this.#items.size >= this.maxEntries) {
      const oldestKey = this.#items.keys().next().value;
      if (oldestKey !== undefined) this.#items.delete(oldestKey);
    }
    this.#items.set(key, { value, expiresAt: Date.now() + ttlMs });
    return value;
  }
  delete(key) { return this.#items.delete(key); }
  clear() { this.#items.clear(); }
}
