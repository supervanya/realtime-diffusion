import type { Filter } from "./types.ts";

class FilterRegistry {
  #filters = new Map<string, Filter>();

  register(filter: Filter): void {
    if (this.#filters.has(filter.id)) {
      throw new Error(`A filter with id "${filter.id}" is already registered.`);
    }
    this.#filters.set(filter.id, filter);
  }

  get(id: string): Filter | undefined {
    return this.#filters.get(id);
  }

  all(): Filter[] {
    return [...this.#filters.values()];
  }
}

export const registry = new FilterRegistry();
