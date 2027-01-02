/** Requests as cURL commands, for a Unix shell such as bash or zsh. */
import { FileError } from '#shared/core/zip.ts'
import type { Node, Pair } from './postman.ts'
import type { Prepared } from './prepare.ts'
import { setRaw } from './url.ts'

const quote = (text: string) => `'${text.replaceAll("'", "'\\''")}'`
/** How cURL wants a name inside a form field, where a quote or backslash would end it. */
const inForm = (text: string) => `"${text.replace(/["\\]/g, '\\$&')}"`

/** The command that sends the same, also with the headers that a browser keeps back. */
export function writeCurl({ method, url, headers, dropped, content }: Prepared): string {
  const out: string[] = []
  if (method === 'HEAD') out.push('--head')
  else if (method !== (content ? 'POST' : 'GET')) out.push(`--request ${quote(method)}`)
  // Without this, cURL reads { } [ ] in a URL as a pattern.
  if (/[{}[\]]/.test(url)) out.push('--globoff')
  for (const [name, value] of [...headers, ...dropped]) if (!/^content-length$/i.test(name)) out.push(`--header ${quote(value ? `${name}: ${value}` : `${name};`)}`)
  if (content?.is === 'text') out.push(`--data-raw ${quote(content.text)}`)
  else if (content?.is === 'file') {
    if (!headers.some(([n]) => n.toLowerCase() === 'content-type')) out.push("--header 'Content-Type:'") // or cURL says it is a form
    out.push(`--data-binary ${quote(`@${content.file.name}`)}`)
  } else if (content) {
    for (const p of content.parts) {
      if ('text' in p) out.push(`--form-string ${quote(`${p.name}=${p.text}`)}`)
      else out.push(`--form ${quote(`${p.name}=@${inForm(p.file.name)}${p.file.type ? `;type=${p.file.type}` : ''}`)}`)
    }
  }
  return [`curl ${quote(url)}`, ...out].join(' \\\n  ')
}

/** Cuts a command into its words as a shell does, up to where another command starts. */
function words(text: string, notes: Set<string>): string[] {
  const out: string[] = []
  let word: string | null = null
  const ESCAPES: Record<string, string> = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', f: '\f', v: '\v', e: '\x1b', E: '\x1b' }
  const shell = (at: number) => {
    const name = /^\$(\w+|\{[^}]*\}|\([^)]*\))/.exec(text.slice(at))?.[0]
    if (name) notes.add(`${name} is a variable of a shell and is kept as it is written. Put its value there.`)
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === "'") {
      const end = text.indexOf("'", i + 1)
      if (end < 0) throw new FileError("The command is cut off: a ' is not closed.")
      word = (word ?? '') + text.slice(i + 1, end)
      i = end
    } else if (c === '"') {
      word ??= ''
      for (i++; text[i] !== '"'; i++) {
        if (i >= text.length) throw new FileError('The command is cut off: a " is not closed.')
        if (text[i] === '\\' && /["\\$`\n]/.test(text[i + 1] ?? '')) {
          i++
          if (text[i] !== '\n') word += text[i]
          continue
        }
        if (text[i] === '$') shell(i)
        word += text[i]
      }
    } else if (c === '$' && text[i + 1] === "'") {
      word ??= ''
      const bytes: number[] = []
      const flush = () => {
        if (bytes.length) word += new TextDecoder().decode(new Uint8Array(bytes.splice(0)))
      }
      for (i += 2; text[i] !== "'"; i++) {
        if (i >= text.length) throw new FileError("The command is cut off: a ' is not closed.")
        if (text[i] !== '\\') {
          flush()
          word += text[i]
          continue
        }
        const rest = text.slice(++i)
        const hex = /^x([\da-f]{1,2})/i.exec(rest)
        const octal = /^[0-7]{1,3}/.exec(rest)
        const code = /^u([\da-f]{1,4})/i.exec(rest) ?? /^U([\da-f]{1,8})/i.exec(rest)
        if (hex || octal) {
          bytes.push(hex ? parseInt(hex[1], 16) : parseInt(octal![0], 8) & 255)
          i += (hex ?? octal)![0].length - 1
          continue
        }
        flush()
        if (code) {
          // Two in a row can be the halves of one character, so halves are added as they are.
          const n = parseInt(code[1], 16)
          word += n > 0xffff ? String.fromCodePoint(n) : String.fromCharCode(n)
          i += code[0].length - 1
        } else word += ESCAPES[text[i]] ?? (/['"\\?]/.test(text[i]) ? text[i] : `\\${text[i]}`)
      }
      flush()
    } else if (c === '\\') {
      const end = /^\\\r?\n/.exec(text.slice(i))
      if (end) i += end[0].length - 1
      else word = (word ?? '') + (text[++i] ?? '')
    } else if (/\s/.test(c)) {
      if (word !== null) out.push(word)
      word = null
      if (c === '\n' && out.length) {
        if (text.slice(i).trim()) notes.add('Only the first command is used.')
        return out
      }
    } else if (/[|;&<>]/.test(c)) {
      notes.add('What follows the command, such as another command, is left out.')
      break
    } else if (c === '#' && word === null) break
    else {
      if (c === '$') shell(i)
      word = (word ?? '') + c
    }
  }
  if (word !== null) out.push(word)
  return out
}

/** Options with a value, by what they do here. */
const TAKES: Record<string, string> = {
  '-X': 'method', '--request': 'method', '-H': 'header', '--header': 'header', '-u': 'user', '--user': 'user',
  '-d': 'data', '--data': 'data', '--data-ascii': 'data', '--data-binary': 'binary', '--data-raw': 'raw', '--data-urlencode': 'encode', '--json': 'json',
  '-F': 'form', '--form': 'form', '--form-string': 'formText', '-A': 'agent', '--user-agent': 'agent', '-e': 'referer', '--referer': 'referer',
  '-b': 'cookie', '--cookie': 'cookie', '--url': 'url', '--oauth2-bearer': 'bearer',
  // How cURL connects, or what it does with the answer.
  '-o': '', '--output': '', '-m': '', '--max-time': '', '--connect-timeout': '', '--retry': '', '--retry-delay': '', '--retry-max-time': '', '-w': '', '--write-out': '',
  '-c': '', '--cookie-jar': '', '-D': '', '--dump-header': '', '-x': '', '--proxy': '', '-U': '', '--proxy-user': '', '--cacert': '', '-E': '', '--cert': '', '--key': '',
  '--resolve': '', '--max-redirs': '', '--tls-max': '', '--ciphers': '', '--limit-rate': '', '--interface': '', '--cert-type': '', '--key-type': '', '--pass': '',
} // prettier-ignore
/** Those without one. */
const ALONE: Record<string, string> = {
  '-G': 'get', '--get': 'get', '-I': 'head', '--head': 'head',
  // A browser does these by itself, or they only change what cURL prints.
  '--compressed': '-', '-s': '-', '--silent': '-', '-S': '-', '--show-error': '-', '-v': '-', '--verbose': '-', '-i': '-', '--include': '-', '--show-headers': '-', '-g': '-', '--globoff': '-', '-#': '-', '--progress-bar': '-', '--no-progress-meter': '-',
  '-f': '-', '--fail': '-', '--fail-with-body': '-', '-O': '-', '--remote-name': '-', '-J': '-', '-N': '-', '--no-buffer': '-', '-L': '-', '--location': '-', '--http1.1': '-', '--http2': '-', '--basic': '-', '-4': '-', '-6': '-', '--path-as-is': '-',
  '-k': '', '--insecure': '', '-0': '', '--http1.0': '', '--http3': '', '--tlsv1.2': '', '--tlsv1.3': '', '-n': '', '--netrc': '', '--location-trusted': '', '--post301': '', '--post302': '', '--post303': '', '--ssl-no-revoke': '',
} // prettier-ignore

/** Reads a command into a request. Refuses what it does not know, since the request would be another one. */
export function readCurl(text: string): { node: Node; notes: string[] } {
  const notes = new Set<string>()
  const command = text.trim().replace(/^\$\s+/, '')
  if (/^curl(\.exe)?\b/i.test(command) && /\^\s*\r?\n|\^"/.test(command)) throw new FileError('This command is for the Windows command prompt. Copy it as cURL (bash) instead.')
  const [name, ...args] = words(command, notes)
  if (!/^(.*\/)?curl(\.exe)?$/i.test(name ?? '')) throw new FileError('Start the command with curl.')

  let method = ''
  let url: string | null = null
  let [get, head, json] = [false, false, false]
  const header: Pair[] = []
  const data: string[] = []
  const form: Pair[] = []
  let file: string | null = null
  let user: string | null = null
  const unused = new Set<string>()
  const take = (does: string, option: string, value: string) => {
    const noFile = () => {
      throw new FileError(`The command reads a file for ${option}, which a page can't do. Put the text of the file there instead.`)
    }
    if (does === 'method') method = value
    else if (does === 'url') {
      if (url !== null) throw new FileError('The command has more than one URL. Import them one at a time.')
      url = value
    } else if (does === 'header') {
      if (value.startsWith('@')) noFile()
      const at = value.indexOf(':')
      if (at > 0 && value.slice(at + 1).trim()) header.push({ key: value.slice(0, at).trim(), value: value.slice(at + 1).trim() })
      else if (at < 0 && value.endsWith(';')) header.push({ key: value.slice(0, -1).trim(), value: '' })
      else notes.add(`The header ${value} only changes what cURL adds, so it is left out.`)
    } else if (does === 'user') user = value
    else if (does === 'bearer') header.push({ key: 'Authorization', value: `Bearer ${value}` })
    else if (does === 'agent') header.push({ key: 'User-Agent', value })
    else if (does === 'referer') header.push({ key: 'Referer', value })
    else if (does === 'cookie') {
      if (!value.includes('=')) noFile()
      header.push({ key: 'Cookie', value })
    } else if (does === 'raw') data.push(value)
    else if (does === 'data' || does === 'binary' || does === 'json') {
      json ||= does === 'json'
      if (!value.startsWith('@')) data.push(value)
      else if (does === 'data') noFile()
      else if (data.length || file !== null) noFile()
      else file = value.slice(1)
    } else if (does === 'encode') {
      const at = value.search(/[=@]/)
      if (value[at] === '@') noFile()
      const encode = (t: string) => encodeURIComponent(t).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`).replaceAll('%20', '+') // prettier-ignore
      data.push(at < 0 ? encode(value) : at === 0 ? encode(value.slice(1)) : `${value.slice(0, at)}=${encode(value.slice(at + 1))}`)
    } else if (does === 'formText' || does === 'form') {
      const at = value.indexOf('=')
      if (at < 0) throw new FileError(`The form field ${value} has no =.`)
      const [key, rest] = [value.slice(0, at), value.slice(at + 1)]
      if (does === 'formText' || !/^[@<]/.test(rest)) {
        if (does === 'form' && /;\s*(type|filename|headers|encoder)=/.test(rest)) throw new FileError(`The form field ${key} has settings after a ; that can't be read here.`)
        form.push({ key, value: does === 'form' ? rest.replace(/^"([^]*)"$/, (_, t: string) => t.replace(/\\(["\\])/g, '$1')) : rest, type: 'text' })
      } else if (rest[0] === '<') noFile()
      else {
        const [path, ...settings] = rest.slice(1).split(';')
        const type = settings.find((s) => s.trim().startsWith('type='))?.trim().slice(5)
        form.push({ key, type: 'file', src: path.replace(/^"([^]*)"$/, '$1'), ...(type && { contentType: type }) })
      }
    } else if (does === 'get') get = true
    else if (does === 'head') head = true
    else if (does === '') unused.add(option)
  }

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    const next = (option: string) => {
      if (++i >= args.length) throw new FileError(`The command is cut off after ${option}.`)
      return args[i]
    }
    const unknown = (option: string) => new FileError(`The option ${option} is not known here. Take it out of the command and try again.`)
    if (arg.startsWith('--') && arg.length > 2) {
      if (Object.hasOwn(TAKES, arg)) take(TAKES[arg], arg, next(arg))
      else if (Object.hasOwn(ALONE, arg)) take(ALONE[arg], arg, '')
      else throw unknown(arg)
    } else if (arg.startsWith('-') && arg.length > 1 && arg !== '--') {
      // Short ones can be written together, the last with its value.
      for (let at = 1; at < arg.length; at++) {
        const option = `-${arg[at]}`
        if (Object.hasOwn(TAKES, option)) {
          take(TAKES[option], option, arg.slice(at + 1) || next(option))
          break
        }
        if (!Object.hasOwn(ALONE, option)) throw unknown(option)
        take(ALONE[option], option, '')
      }
    } else if (arg !== '--') take('url', '', arg)
  }
  if (url === null) throw new FileError('The command has no URL.')
  if (unused.size) notes.add(`Not used here: ${[...unused].join(', ')}.`)
  if (form.length && (data.length || file !== null)) throw new FileError('The command has both data and a form, which cURL refuses too.')
  let address: string = url
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(address) && !address.startsWith('{{')) address = `http://${address}` // as cURL does
  const text_ = json ? data.join('') : data.join('&')
  if (get && file !== null) throw new FileError("The command puts a file in the URL, which a page can't do.")
  if (get && text_) address += `${address.includes('?') ? '&' : '?'}${text_}`

  const has = (key: string) => header.find((h) => h.key!.toLowerCase() === key)
  const sends = !get && (data.length > 0 || file !== null)
  if (json) for (const key of ['Content-Type', 'Accept']) if (!has(key.toLowerCase())) header.push({ key, value: 'application/json' })
  const type = String(has('content-type')?.value ?? '')
  const request: Node['request'] = { method: method || (head ? 'HEAD' : sends || form.length ? 'POST' : 'GET'), header, url: setRaw({}, address) }
  // In a command, a part of the path with a colon is only that.
  for (const v of request.url!.variable ?? []) v.value = `:${v.key}`
  if (user !== null) {
    const at = (user as string).indexOf(':')
    const [username, password] = at < 0 ? [user, ''] : [(user as string).slice(0, at), (user as string).slice(at + 1)]
    request.auth = { type: 'basic', basic: [{ key: 'username', value: username, type: 'string' }, { key: 'password', value: password, type: 'string' }] } // prettier-ignore
    if (at < 0) notes.add('The command has no password, which cURL would ask for. Enter it in Auth.')
  }
  if (form.length) request.body = { mode: 'formdata', formdata: form }
  else if (sends && file !== null) request.body = { mode: 'file', file: { src: file } }
  else if (sends) {
    const fields = [...new URLSearchParams(text_)]
    // As a list only when that gives the same text again.
    if (!type && fields.length && new URLSearchParams(fields).toString() === text_) request.body = { mode: 'urlencoded', urlencoded: fields.map(([key, value]) => ({ key, value, type: 'text' })) }
    else {
      if (!type) header.push({ key: 'Content-Type', value: 'application/x-www-form-urlencoded' })
      request.body = { mode: 'raw', raw: text_, options: { raw: { language: /\bjson\b/i.test(type) ? 'json' : /\bxml\b/i.test(type) ? 'xml' : 'text' } } }
    }
  }
  if (sends && file !== null && !type) header.push({ key: 'Content-Type', value: 'application/x-www-form-urlencoded' })
  if (/^(get|head)$/i.test(request.method!) && request.body) return { node: { ...named(request), protocolProfileBehavior: { disableBodyPruning: true } }, notes: [...notes] }
  return { node: named(request), notes: [...notes] }
}
/** A request, named after the end of its path. */
function named(request: NonNullable<Node['request']>): Node {
  const path = [request.url!.path ?? []].flat().filter((p) => typeof p === 'string' && p)
  return { name: String(path.at(-1) ?? [request.url!.host ?? ''].flat().join('.') ?? 'Request').slice(0, 80) || 'Request', request, response: [] }
}
