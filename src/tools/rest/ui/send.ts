/**
 * Sends a request that the user wrote, to the address in it. The only place of
 * the site that connects to others, as CLAUDE.md allows. Called only when the
 * user presses Send or Get token.
 */
import { FileError } from '#shared/core/zip.ts'
import type { Answer } from '../core/answer.ts'
import type { Prepared } from '../core/prepare.ts'

const isThisComputer = (host: string) => /^(localhost|.+\.localhost|127(\.\d+){3}|\[::1\])$/i.test(host)

/** The browser refuses to send a file that changed since it was chosen, and gives the same error as for a server that can't be reached. */
async function checkFiles(content: Prepared['content']) {
  const files = content?.is === 'file' ? [content.file] : content && content.is !== 'text' ? content.parts.flatMap((p) => ('file' in p ? [p.file] : [])) : []
  for (const file of files) {
    await file.slice(0, 1).arrayBuffer().catch(() => {
      throw new FileError(`${file.name} was changed, moved or deleted since you chose it, so nothing was sent. Choose it again.`)
    }) // prettier-ignore
  }
}

export async function send({ method, url, headers, content }: Prepared, signal: AbortSignal): Promise<Answer> {
  await checkFiles(content)
  signal.throwIfAborted()
  let body: BodyInit | null = null
  if (content?.is === 'text') body = content.text
  else if (content?.is === 'file') body = content.file
  else if (content) {
    body = new FormData()
    for (const p of content.parts) 'text' in p ? body.append(p.name, p.text) : body.append(p.name, p.file)
  }
  // No cookies or passwords of the browser, and nothing from its cache.
  const options: RequestInit & { targetAddressSpace?: string } = { method, headers, body, signal, credentials: 'omit', cache: 'no-store' }
  // From an https page, http is only possible to this computer or the local network, and the browser wants to be told which.
  const { protocol, hostname } = new URL(url)
  const mixed = location.protocol === 'https:' && protocol === 'http:'
  if (mixed) options.targetAddressSpace = isThisComputer(hostname) ? 'loopback' : 'local'

  const start = performance.now()
  let response: Response
  try {
    response = await fetch(url, options)
  } catch (e) {
    if (signal.aborted) throw e
    throw new FileError(
      `There is no answer that this page may read, and the browser does not say why. Perhaps the server does not allow this site (CORS), has a certificate that is not trusted, or can't be reached from this computer. It may still have received the request and acted on it.${mixed ? ' This address starts with http://, which the browser only allows on this computer or its local network, and after asking you.' : ''}`,
    )
  }
  try {
    const answer = await response.blob()
    return { status: response.status, statusText: response.statusText, url: response.url, redirected: response.redirected, headers: [...response.headers], body: answer, ms: performance.now() - start }
  } catch (e) {
    if (signal.aborted) throw e
    throw new FileError(`The server answered with status ${response.status}, but the connection ended before all of it was here.`)
  }
}
