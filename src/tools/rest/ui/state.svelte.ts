import { SvelteMap, SvelteSet } from 'svelte/reactivity'
import { checkCopy, MAX_COPY } from '#shared/core/copying.ts'
import { FileError } from '#shared/core/zip.ts'
import { group, isFlag, one, size } from '#shared/core/settings.ts'
import { copy } from '#shared/ui/copy.ts'
import { download } from '#shared/ui/download.ts'
import { notices } from '#shared/ui/notices.svelte.ts'
import { picked } from '#shared/ui/picked.ts'
import { Settings } from '#shared/ui/settings.svelte.ts'
import { type Answer, readAnswer } from '../core/answer.ts'
import { setParam } from '../core/auth.ts'
import { readCurl, writeCurl } from '../core/curl.ts'
import { copyAlone, MOST, type Past } from '../core/history.ts'
import { countBodies, withoutBodies } from '../core/examples.ts'
import { cut, join, requestsOf } from '../core/parts.ts'
import { type Auth, type Collection, countRequests, type Environment, isFolder, nameOf, newCollection, newEnvironment, newFolder, newRequest, type Node, pathTo, readExport, writeExport } from '../core/postman.ts'
import { type Outcome, prepare, prepareToken, readToken } from '../core/prepare.ts'
import { SAMPLE_NOTE, sampleCollection } from '../core/sample.ts'
import { countRemoved, withoutMarks, withoutSecrets } from '../core/secrets.ts'
import { lookupIn } from '../core/variables.ts'
import { send } from './send.ts'
import { claim, Store } from './store.ts'

export interface Saved<T> {
  id: string
  doc: T
}
/** What the page shows: something in a collection, or a copy of a request from the history, which is in none. */
type Shown = { is: 'node'; of: Saved<Collection>; node: Node } | { is: 'past'; past: Past; node: Node }
type Result = { of: Node } & ({ is: 'answer'; answer: Answer; text: string | null } | { is: 'failed'; why: string })
interface Kept {
  collections: string[]
  environments: string[]
  environment: string
  keepSecrets: boolean
}

const messageOf = (e: unknown) => (e instanceof FileError ? e.message : `Something went wrong (${(e as Error).name}: ${(e as Error).message}).`)
const FAILURES = { moved: 'The file moved or changed on disk. Open it again.', full: 'The browser ran out of memory. Close other tabs, then try again.', what: 'The text' }
const bodies = (n: number) => (n === 1 ? 'the body of 1 saved example is' : `the bodies of ${n.toLocaleString('en')} saved examples are`)
const listed = new Intl.ListFormat('en')
const isGlobals = (e: Saved<Environment>) => e.doc._postman_variable_scope === 'globals'

/** What every part of the page shares. */
class AppState {
  /** Whether what the browser has kept was read. */
  ready = $state(false)
  collections = $state<Saved<Collection>[]>([])
  environments = $state<Saved<Environment>[]>([])
  /** The id of the chosen environment, or empty. */
  environment = $state('')
  history = $state.raw<Past[]>([])
  keepSecrets = $state(false)
  shown = $state.raw<Shown | null>(null)
  /** Folders and collections that are open in the tree. */
  open = new SvelteSet<Node>()
  /** The files chosen for form fields and bodies, by the object they are for. Never stored. */
  files = new SvelteMap<object, File[]>()
  filesOf = (holder: object) => this.files.get(holder)
  /** Takes the files of an input. None when the user cancelled, which changes nothing. */
  takeFiles(holder: object, input: HTMLInputElement) {
    const files = picked(input)
    if (files.length) this.files.set(holder, files)
  }

  /** Why nothing could be imported, for the start page. */
  error = $state('')
  /** What the user should know of an import. */
  notes = $state.raw<string[]>([])
  /** Why nothing is stored, or empty. */
  unstored = $state('')
  /** Whether there are changes that are not stored. */
  unsaved = $state(false)

  /** `unlisted` when the history was deleted since, so that it does not come back with this request. */
  sending = $state.raw<{ of: Node; stop: AbortController; unlisted?: boolean } | null>(null)
  result = $state.raw<Result | null>(null)
  /** The request whose problems are shown, as the user tried to send it. */
  tried = $state.raw<Node | null>(null)

  settings = new Settings('rest-client', group({}), group({ tree: size(300), response: size(320), laidOut: one(true, isFlag) }))
  layout = this.settings.layout

  /** Whether there is no request to choose and nothing is shown, so the start page is. */
  blank = $derived(!this.shown && !this.collections.some((c) => countRequests(c.doc)))
  /** From the collection to what is shown. */
  chain: Node[] = $derived.by(() => {
    const { shown } = this
    if (!shown) return []
    if (shown.is === 'node') return pathTo(shown.of.doc, shown.node) ?? []
    const from = this.collections.find((c) => c.id === shown.past.collection)
    return from ? [from.doc, shown.node] : [shown.node]
  })
  collection = $derived(this.shown?.is === 'node' ? this.shown.of : this.collections.find((c) => this.shown?.is === 'past' && c.id === this.shown.past.collection))
  #chosen = $derived(this.environments.find((e) => e.id === this.environment && !isGlobals(e)))
  #globals = $derived(this.environments.find(isGlobals))
  lookup = $derived(lookupIn(this.#chosen?.doc, this.collection?.doc, this.#globals?.doc))
  /** What sending would do now. */
  outlook: Outcome | null = $derived(this.shown?.node.request ? prepare(this.chain, this.lookup, this.filesOf, true) : null)

  // What is kept in the browser

  #store: Store | null = null
  #changed = new Set<string>()
  /** The record of each request, and those that the browser has of each collection. */
  #names = new WeakMap<Node, string>()
  #stored = new Map<string, Set<string>>()
  #timer: ReturnType<typeof setTimeout> | undefined
  #writing: Promise<void> = Promise.resolve()

  async start() {
    try {
      if (!(await claim())) this.unstored = 'This page is open in another tab, which saves its own changes. Changes here are not saved. Close the other tab and reload this one.'
      const store = await Store.open()
      const records = await store.all()
      const kept = { collections: [], environments: [], environment: '', keepSecrets: false, ...(records.get('kept') as Partial<Kept>) }
      const all = <T>(ids: string[], kind: string) => ids.flatMap((id) => (records.has(`${kind}:${id}`) ? [{ id, doc: records.get(`${kind}:${id}`) as T }] : []))
      const joined = all<Node>(kept.collections, 'collection').map(({ id, doc }) => ({ id, ...join(doc, records) }))
      this.collections = joined.map(({ id, doc }) => ({ id, doc }))
      this.environments = all<Environment>(kept.environments, 'environment')
      this.environment = kept.environment
      this.keepSecrets = kept.keepSecrets
      this.history = (records.get('history') as Past[] | undefined) ?? []
      if (!this.unstored) this.#store = store
      joined.forEach(({ id, names }, i) => {
        requestsOf(this.collections[i].doc).forEach((node, at) => names[at] && this.#names.set(node, names[at]))
        this.#stored.set(`collection:${id}`, new Set(names.filter((n) => n !== null)))
        if (names.includes(null)) this.touch(`collection:${id}`) // so that each request has a record
      })
      if (this.collections.length === 1) this.open.add(this.collections[0].doc)
    } catch {
      this.unstored ||= 'The browser does not let this page store anything. Your work lasts until you close the page, so export it before.'
    }
    this.ready = true
  }

  #nameOf = (request: Node) => {
    let name = this.#names.get(request)
    if (!name) this.#names.set(request, (name = `request:${crypto.randomUUID()}`))
    return name
  }
  /** Saves soon what was changed in a request, or in a folder or collection itself. */
  edited = (of: Saved<Collection>, node: Node) => this.touch(isFolder(node) ? `collection:${of.id}` : this.#nameOf(node))
  /** Saves soon: what is in a collection and its order, a request, an environment, the history, or the list of them (kept). */
  touch(...names: string[]) {
    this.unsaved = true
    for (const name of names) this.#changed.add(name)
    clearTimeout(this.#timer)
    this.#timer = setTimeout(() => this.save(), 400)
  }
  save() {
    clearTimeout(this.#timer)
    const store = this.#store
    if (!store || this.#changed.size === 0) return
    const names = new Set(this.#changed)
    this.#changed.clear()
    const requests = new Map(this.collections.flatMap((c) => requestsOf(c.doc)).map((node) => [this.#nameOf(node), node]))
    for (const name of [...names]) if (name.startsWith('collection:')) for (const request of this.#cameOrWent(name)) names.add(request)
    const changes = new Map([...names].map((name) => [name, name.startsWith('request:') ? this.#request(requests.get(name)) : this.#record(name)]))
    this.#writing = this.#writing.then(() => store.write(changes)).then(
      () => {
        this.unsaved = this.#changed.size > 0
        notices.drop('store')
      },
      () => {
        for (const name of names) this.#changed.add(name)
        notices.failed('The browser did not store your last changes. Its storage may be full. Export your collections to keep them.', 'store')
      },
    ) // prettier-ignore
  }
  /** The records of requests that a collection has now and the browser does not, or the other way round. */
  #cameOrWent(name: string): string[] {
    const doc = this.collections.find((c) => `collection:${c.id}` === name)?.doc
    const now = new Set(doc ? requestsOf(doc).map(this.#nameOf) : [])
    const before = this.#stored.get(name) ?? new Set()
    this.#stored.set(name, now)
    return [...[...now].filter((n) => !before.has(n)), ...[...before].filter((n) => !now.has(n))]
  }
  /** Undefined when it was deleted, and then its record is too. */
  #request = (node: Node | undefined) => node && this.#safe(withoutBodies($state.snapshot(node) as Node))
  #safe = <T>(plain: T): T => (this.keepSecrets ? plain : withoutSecrets(plain))
  #record(name: string): unknown {
    const [kind, id] = [name.slice(0, name.indexOf(':')), name.slice(name.indexOf(':') + 1)]
    if (name === 'kept') return { collections: this.collections.map((c) => c.id), environments: this.environments.map((e) => e.id), environment: this.environment, keepSecrets: this.keepSecrets } satisfies Kept
    if (name === 'history') return this.#safe(this.history)
    if (kind === 'environment') return this.#safe($state.snapshot(this.environments.find((e) => e.id === id)?.doc))
    const doc = this.collections.find((c) => c.id === id)?.doc
    return doc && this.#safe(cut(doc, this.#nameOf, (value) => $state.snapshot(value)))
  }
  #everything = () => ['kept', 'history', ...this.collections.flatMap((c) => [`collection:${c.id}`, ...requestsOf(c.doc).map(this.#nameOf)]), ...this.environments.map((e) => `environment:${e.id}`)]
  setKeepSecrets(keep: boolean) {
    this.keepSecrets = keep
    this.touch(...this.#everything())
    this.save()
  }
  #empty() {
    this.cancel()
    this.sending = null
    this.collections = []
    this.environments = []
    this.history = []
    this.environment = ''
    this.notes = []
    this.shown = this.result = this.tried = null
  }
  async forgetAll() {
    const names = this.#everything()
    this.#empty()
    this.touch(...names)
    this.save()
    await this.#writing
    // Otherwise the page says that nothing is stored here, or that storing failed.
    if (!this.unsaved) notices.done('Deleted all collections, environments and the history.', 'delete')
  }
  /** Deletes every record, also whether to keep secrets. Throws when the browser still has them, and then changes nothing here. */
  erase = async () => {
    const store = this.#store
    if (!store) throw new FileError(this.unstored)
    this.save() // so that nothing is left to be written later
    const cleared = this.#writing.then(() => store.clear())
    this.#writing = cleared.catch(() => {}) // later changes are still saved
    await cleared
    clearTimeout(this.#timer)
    this.#changed.clear()
    this.#stored.clear()
    this.unsaved = false
    this.#empty()
    this.keepSecrets = false
  }

  // Going somewhere

  show(of: Saved<Collection>, node: Node) {
    this.error = '' // the start page is left
    for (const around of pathTo(of.doc, node)?.slice(0, -1) ?? []) this.open.add(around)
    if (this.shown?.node !== node) this.shown = { is: 'node', of, node }
  }
  /** Shows a copy, so that the history stays what was sent. */
  showPast(past: Past) {
    this.error = ''
    const node = $state($state.snapshot(past.node) as Node)
    this.shown = { is: 'past', past, node }
  }

  // Changing collections. What the editor changes is saved by App.svelte.

  #add(of: Saved<Collection>, to: Node, node: Node, after?: Node) {
    const at = after ? to.item!.indexOf(after) + 1 : to.item!.length
    to.item!.splice(at, 0, node)
    this.open.add(to)
    this.show(of, to.item![at]) // what is in the list is not the same object
    this.touch(`collection:${of.id}`)
  }
  /** Where something new goes: into the folder that is shown, or beside the request. */
  #here(): [Saved<Collection>, Node] {
    if (this.shown?.is === 'node') return [this.shown.of, this.chain.findLast(isFolder) ?? this.shown.of.doc]
    const of = this.collections[0] ?? this.addCollection(newCollection())
    return [of, of.doc]
  }
  addCollection(doc: Collection): Saved<Collection> {
    this.collections.push({ id: crypto.randomUUID(), doc })
    const of = this.collections.at(-1)!
    this.show(of, of.doc)
    this.open.add(of.doc)
    this.touch('kept', `collection:${of.id}`)
    return of
  }
  newCollection = () => this.addCollection(newCollection('New collection'))
  newFolder = () => this.#add(...this.#here(), newFolder())
  newRequest = () => this.#add(...this.#here(), newRequest())
  /** Puts the shown copy from the history into a collection. */
  keep(into?: Saved<Collection>) {
    const node = $state.snapshot(this.shown!.node) as Node // before a new collection is shown in its place
    const of = into ?? this.addCollection(newCollection())
    this.#add(of, of.doc, node)
  }

  #parent = (of: Saved<Collection>, node: Node) => pathTo(of.doc, node)?.at(-2)
  duplicate(of: Saved<Collection>, node: Node) {
    const copy = $state.snapshot(node) as Node
    delete copy.id
    if (node === of.doc) {
      const doc = copy as Collection
      doc.info = { ...doc.info, _postman_id: crypto.randomUUID(), name: `${doc.info.name} copy` }
      this.addCollection(doc)
    } else this.#add(of, this.#parent(of, node)!, { ...copy, name: `${nameOf(node)} copy` }, node)
  }
  remove(of: Saved<Collection>, node: Node) {
    notices.done(`Deleted ${nameOf(node) || 'it'}.`, 'delete')
    const gone = this.chain.includes(node)
    if (node === of.doc) {
      this.collections = this.collections.filter((c) => c !== of)
      if (!this.collections.length) this.notes = [] // they were about what is gone
      this.touch('kept', `collection:${of.id}`)
    } else {
      const parent = this.#parent(of, node)!
      parent.item!.splice(parent.item!.indexOf(node), 1)
      this.touch(`collection:${of.id}`)
      if (gone) this.show(of, parent)
      return
    }
    if (gone) this.shown = null
  }
  #siblings = (of: Saved<Collection>, node: Node): [unknown[], number] => {
    const list = node === of.doc ? this.collections : (this.#parent(of, node)?.item ?? [])
    return [list, list.indexOf((node === of.doc ? of : node) as never)]
  }
  canMove(of: Saved<Collection>, node: Node, by: 1 | -1) {
    const [list, at] = this.#siblings(of, node)
    return at + by >= 0 && at + by < list.length
  }
  move(of: Saved<Collection>, node: Node, by: 1 | -1) {
    if (!this.canMove(of, node, by)) return
    const [list, at] = this.#siblings(of, node)
    list.splice(at + by, 0, ...list.splice(at, 1))
    this.touch(node === of.doc ? 'kept' : `collection:${of.id}`)
  }

  // Environments

  addEnvironment(doc: Environment = newEnvironment()): Saved<Environment> {
    // Two sets of globals would hide each other, so a second is one to choose.
    if (doc._postman_variable_scope === 'globals' && this.#globals) {
      doc = { ...doc, name: `${doc.name} (2)`, _postman_variable_scope: 'environment' }
      this.#note(`There are globals already, so the new ones are an environment to choose: ${doc.name}.`)
    }
    this.environments.push({ id: crypto.randomUUID(), doc })
    const added = this.environments.at(-1)!
    this.touch('kept', `environment:${added.id}`)
    return added
  }
  removeEnvironment(of: Saved<Environment>) {
    notices.done(`Deleted ${of.doc.name || 'the environment'}.`, 'delete')
    this.environments = this.environments.filter((e) => e !== of)
    if (this.environment === of.id) this.environment = ''
    this.touch('kept', `environment:${of.id}`)
  }
  choose(id: string) {
    this.environment = id
    this.touch('kept')
  }

  // Import and export

  /** Two files can give the same note, which is said once. */
  #note = (...notes: string[]) => (this.notes = [...new Set([...this.notes, ...notes])])
  async load(files: File[]) {
    this.error = ''
    this.notes = []
    notices.drop('open')
    const failed: string[] = []
    const count = { collections: 0, environments: 0, globals: 0 }
    for (const file of files) {
      try {
        const { collections, environments, notes } = await readExport(file, file.name)
        this.#note(...notes)
        for (const doc of collections) {
          this.addCollection(doc)
          const { here } = countBodies(doc)
          if (here) this.#note(`${doc.info.name}: ${bodies(here)} not stored in this browser, as responses never are. Exports have ${here === 1 ? 'it' : 'them'} only until you close the page.`)
        }
        const all = environments.map((doc) => this.addEnvironment(doc))
        const added = all.filter((e) => !isGlobals(e))
        count.collections += collections.length
        count.environments += added.length
        count.globals += all.length - added.length
        // With a single one there is nothing to choose between.
        if (!this.environment && added.length === 1 && this.environments.filter((e) => !isGlobals(e)).length === 1) this.choose(added[0].id)
      } catch (e) {
        failed.push(messageOf(e))
      }
    }
    const number = (n: number, one: string) => (n ? [`${n.toLocaleString('en')} ${one}${n === 1 ? '' : 's'}`] : [])
    const made = [...number(count.collections, 'collection'), ...number(count.environments, 'environment'), ...(count.globals ? ['globals'] : [])]
    if (made.length) notices.done(`Imported ${listed.format(made)}.`)
    if (this.blank && this.notes.length) {
      // The start page has no place for them.
      notices.note(this.notes.join(' '), 'open')
      this.notes = []
    }
    if (!failed.length) return
    if (this.blank) this.error = failed.join(' ')
    else notices.failed(failed.join(' '), 'open')
  }
  /** Adds the sample requests and shows the first. Sends nothing. */
  trySample = () => {
    const of = this.addCollection(sampleCollection())
    this.show(of, of.doc.item[0])
    this.notes = [SAMPLE_NOTE]
  }
  /** Throws what is wrong with the command. */
  loadCurl(text: string) {
    const { node, notes } = readCurl(text)
    this.#add(...this.#here(), node)
    this.notes = notes
  }
  export(doc: Collection | Environment, secrets: boolean) {
    const plain = $state.snapshot(doc) as Collection | Environment
    const made = secrets ? plain : withoutSecrets('info' in plain ? withoutBodies(plain) : plain)
    const missing = secrets ? countRemoved(plain) : 0
    const { here, gone } = 'info' in plain ? countBodies(plain) : { here: 0, gone: 0 }
    const [name, kind] = 'info' in doc ? [doc.info.name, 'collection'] : [doc.name, doc._postman_variable_scope === 'globals' ? 'globals' : 'environment']
    download(new Blob([writeExport(withoutMarks(made))], { type: 'application/json' }), `${name.replace(/[\\/:*?"<>|]/g, '_')}.postman_${kind}.json`)
    notices.drop('export')
    const notes: string[] = []
    if (missing) notes.push(`${missing} ${missing === 1 ? 'secret is' : 'secrets are'} empty in the exported file, as ${missing === 1 ? 'it was' : 'they were'} not kept in this browser. Enter ${missing === 1 ? 'it' : 'them'} again, then export once more.`)
    if (secrets && gone) notes.push(`In the exported file, ${bodies(gone)} missing, as this browser does not store responses. The file that you imported has ${gone === 1 ? 'it' : 'them'}.`)
    if (!secrets && here + gone) notes.push(`In the exported file, ${bodies(here + gone)} left out, as a response can have secrets.`)
    if (notes.length) notices.note(notes.join(' '), 'export')
  }
  /** `what` completes "Copied …", and `instead` is the advice when it is too much. */
  copy(what: string, text: string, instead: string) {
    const make = () => {
      checkCopy(text.length, MAX_COPY, instead)
      return text
    }
    return copy(what, make, FAILURES)
  }
  /** The request as it would be sent now. Shows what is missing when it can't be. */
  #prepared() {
    const out = prepare(this.chain, this.lookup, this.filesOf)
    this.tried = out.ready ? null : this.shown!.node
    return out.ready
  }
  async copyCurl() {
    const ready = this.#prepared()
    return ready && this.copy('the request as a cURL command', writeCurl(ready), 'Send it from this page instead.')
  }

  // Sending

  async send() {
    const node = this.shown?.node
    if (!node?.request || this.sending) return
    const ready = this.#prepared()
    if (!ready) return
    const stop = new AbortController()
    const sent = { at: Date.now(), collection: this.collection?.id ?? null, environment: this.#chosen?.doc.name ?? '', node: copyAlone($state.snapshot(this.chain) as Node[]) }
    this.sending = { of: node, stop }
    this.result = null
    let result: Result
    let status: number | null = null
    const start = performance.now()
    try {
      const answer = await send(ready, stop.signal)
      status = answer.status
      result = { of: node, is: 'answer', answer, text: await readAnswer(answer) }
    } catch (e) {
      result = { of: node, is: 'failed', why: stop.signal.aborted ? 'Cancelled. The server may already have received the request and acted on it.' : messageOf(e) }
    }
    // Nothing of it comes back when all was deleted since.
    if (this.sending?.stop !== stop) return
    const { unlisted } = this.sending
    this.sending = null
    this.result = result
    if (unlisted) return
    this.history = [{ ...sent, status, ms: performance.now() - start }, ...this.history].slice(0, MOST)
    this.touch('history')
  }
  cancel = () => this.sending?.stop.abort()

  /** Gets a token and puts it in the authorization. Returns what to tell the user. */
  async getToken(auth: Auth, signal: AbortSignal): Promise<{ failed: boolean; text: string }> {
    const { shown } = this // the user can go elsewhere before the answer is here
    const { ready, problems } = prepareToken(auth, this.lookup)
    if (!ready) return { failed: true, text: problems.join(' ') }
    try {
      const answer = await send(ready, signal)
      const text = (await readAnswer(answer)) ?? ''
      const got = readToken(text)
      if (!got) return { failed: true, text: `The server answered with status ${answer.status} and no token: ${text.slice(0, 500) || '(nothing)'}` }
      setParam(auth, 'accessToken', got.token)
      if (shown?.is === 'node') this.edited(shown.of, shown.node)
      return { failed: false, text: `Token received${got.seconds ? `, valid for ${got.seconds.toLocaleString('en')} seconds` : ''}.` }
    } catch (e) {
      return { failed: true, text: signal.aborted ? 'Cancelled.' : messageOf(e) }
    }
  }
  clearHistory() {
    this.history = []
    if (this.sending) this.sending = { ...this.sending, unlisted: true }
    this.touch('history')
    notices.done('Deleted the history.', 'delete')
  }
}

export const app = new AppState()
