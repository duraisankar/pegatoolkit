/**
 * What stays in this browser between visits: collections, environments and the
 * history, each under its own name in one IndexedDB database. The only place
 * of the site that uses it, as CLAUDE.md allows. Responses are never given to it.
 */
const NAME = 'rest-client'
const RECORDS = 'records'

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

export class Store {
  #db: IDBDatabase
  private constructor(db: IDBDatabase) {
    this.#db = db
  }
  static async open(): Promise<Store> {
    const opening = indexedDB.open(NAME, 1)
    opening.onupgradeneeded = () => opening.result.createObjectStore(RECORDS)
    return new Store(await done(opening))
  }

  async all(): Promise<Map<string, unknown>> {
    const records = this.#db.transaction(RECORDS).objectStore(RECORDS)
    const [names, values] = await Promise.all([done(records.getAllKeys()), done(records.getAll())])
    return new Map(names.map((name, i) => [String(name), values[i]]))
  }
  /** Deletes every record. */
  clear(): Promise<void> {
    return new Promise((resolve, reject) => {
      const transaction = this.#db.transaction(RECORDS, 'readwrite')
      transaction.oncomplete = () => resolve()
      transaction.onabort = transaction.onerror = () => reject(transaction.error)
      transaction.objectStore(RECORDS).clear()
    })
  }
  /** Writes all of it or nothing. A record that is undefined is deleted. */
  write(changes: Map<string, unknown>): Promise<void> {
    return new Promise((resolve, reject) => {
      const transaction = this.#db.transaction(RECORDS, 'readwrite')
      transaction.oncomplete = () => resolve()
      transaction.onabort = transaction.onerror = () => reject(transaction.error)
      const records = transaction.objectStore(RECORDS)
      for (const [name, value] of changes) value === undefined ? records.delete(name) : records.put(value, name)
    })
  }
}

/** Whether this is the only tab that saves. It stays so until the tab closes. */
export const claim = () => new Promise<boolean>((resolve) => void navigator.locks.request(NAME, { ifAvailable: true }, (lock) => (resolve(lock !== null), lock ? new Promise(() => {}) : undefined)))
