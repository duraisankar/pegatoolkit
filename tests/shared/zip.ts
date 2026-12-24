import { deflateRawSync } from 'node:zlib'

export interface ZipOptions { store?: boolean; zip64?: boolean; encrypted?: boolean; lieAboutSize?: boolean } // prettier-ignore
/** Builds a zip in memory. */
export function zip(files: Record<string, string | Uint8Array>, o: ZipOptions = {}): Blob {
  const parts: Buffer[] = []
  const dir: Buffer[] = []
  let at = 0
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text as string)
    const body = o.store ? data : deflateRawSync(data)
    const size = data.length + (o.lieAboutSize ? 5 : 0)
    const n = Buffer.from(name)
    const local = Buffer.alloc(30 + 4)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(n.length, 26)
    local.writeUInt16LE(4, 28)
    parts.push(local.subarray(0, 30), n, local.subarray(30), body)
    const extra = Buffer.alloc(o.zip64 ? 28 : 0)
    if (o.zip64) {
      extra.writeUInt16LE(1, 0)
      extra.writeUInt16LE(24, 2)
      ;[size, body.length, at].forEach((v, i) => extra.writeBigUInt64LE(BigInt(v), 4 + i * 8))
    }
    const c = Buffer.alloc(46)
    c.writeUInt32LE(0x02014b50, 0)
    c.writeUInt16LE(o.encrypted ? 1 : 0, 8)
    c.writeUInt16LE(o.store ? 0 : 8, 10)
    c.writeUInt32LE(o.zip64 ? 0xffffffff : body.length, 20)
    c.writeUInt32LE(o.zip64 ? 0xffffffff : size, 24)
    c.writeUInt16LE(n.length, 28)
    c.writeUInt16LE(extra.length, 30)
    c.writeUInt32LE(o.zip64 ? 0xffffffff : at, 42)
    dir.push(c, n, extra)
    at += 34 + n.length + body.length
  }
  const d = Buffer.concat(dir)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(d.length, 12)
  end.writeUInt32LE(at, 16)
  end.writeUInt16LE(3, 20)
  return new Blob([new Uint8Array(Buffer.concat([...parts, d, end, Buffer.from('hey')]))])
}
