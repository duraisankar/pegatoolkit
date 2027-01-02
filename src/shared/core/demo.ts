import { FileError } from './zip.ts'

/** Downloads a file that comes with the site, which the start pages call a sample. It is in public/, and firebase.json lets the page connect to no other address. */
export async function downloadDemo(name: string, what: string, signal: AbortSignal, onRead: (read: number, size: number) => void): Promise<File> {
  try {
    const response = await fetch(`/${name}`, { signal })
    if (!response.ok) throw new Error(`${response.status}`)
    const size = Number(response.headers.get('content-length')) // 0 when the server gave none
    const parts: Uint8Array<ArrayBuffer>[] = []
    const reader = response.body!.getReader()
    for (let read = 0; ; ) {
      const { done, value } = await reader.read()
      if (done) return new File(parts, name)
      parts.push(value)
      read += value.length
      onRead(read, size)
    }
  } catch {
    throw new FileError(`The sample ${what} could not be downloaded. Check your connection and try again.`)
  }
}
