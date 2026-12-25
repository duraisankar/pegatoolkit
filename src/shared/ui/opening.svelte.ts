/** How far the opening of files is, for `LoadToast`. */
export interface Loading {
  names: string[]
  /** The one being read. */
  at: number
  read: number
  /** 0 when not known. */
  size: number
  /** Events, entries or lines found so far. */
  found: number
  downloading: boolean
}
export type Told = (news: Partial<Loading>) => void

/** The opening of files, one job at a time: a new one ends the one before. */
export class Opening {
  /** Null when nothing is being opened. */
  now = $state.raw<Loading | null>(null)
  #job: AbortController | null = null

  /**
   * Runs a job that opens these files. It says how far it is with `told`, and stops when `signal` says so.
   * Null when it was cancelled. Once the answer is here the job is over, so `cancel` can't end what it opened.
   */
  run<T>(names: string[], job: (told: Told, signal: AbortSignal) => Promise<T>): Promise<T | null> {
    this.cancel()
    const mine = (this.#job = new AbortController())
    this.now = { names, at: 0, read: 0, size: 0, found: 0, downloading: false }
    const told: Told = (news) => {
      if (this.#job === mine) this.now = { ...this.now!, ...news }
    }
    return new Promise((resolve, reject) => {
      mine.signal.addEventListener('abort', () => resolve(null))
      const end = (settle: () => void) => {
        if (this.#job !== mine) return
        this.#job = this.now = null
        settle()
      }
      job(told, mine.signal).then((value) => end(() => resolve(value)), (e) => end(() => reject(e))) // prettier-ignore
    })
  }
  cancel() {
    this.#job?.abort()
    this.#job = this.now = null
  }
}
