// A small zip writer and reader (0.8.0) for editorial requests and responses: a request folder is zipped so it can be
// attached to a chat in one go; a response may come back as a zip. Stored or deflated entries; no encryption.
import fs from 'fs'
import path from 'path'
import zlib from 'zlib'

function dosTime(d: Date): { time: number; date: number } {
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  }
}

/** All files under a folder, as paths relative to it with forward slashes. */
function walk(dir: string, base = dir): string[] {
  const out: string[] = []
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name)
    if (e.isDirectory()) out.push(...walk(f, base))
    else if (e.isFile()) out.push(path.relative(base, f).split(path.sep).join('/'))
  }
  return out.sort()
}

/**
 * Zip a folder. Entries are named `<folder name>/<relative path>`. JPEGs are stored, text is deflated. [test]
 * `skip` leaves out matching relative paths (for example the response folder).
 */
export function zipFolder(dir: string, out: string, skip: (rel: string) => boolean = () => false): number {
  const root = path.basename(dir)
  const locals: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  let n = 0
  const { time, date } = dosTime(new Date())
  for (const rel of walk(dir)) {
    if (skip(rel)) continue
    const data = fs.readFileSync(path.join(dir, ...rel.split('/')))
    const store = /\.(jpe?g|png|webp|zip|mp4|mp3)$/i.test(rel)
    const body = store ? data : zlib.deflateRawSync(data)
    const name = Buffer.from(`${root}/${rel}`, 'utf8')
    const crc = zlib.crc32(data) >>> 0
    const lh = Buffer.alloc(30)
    lh.writeUInt32LE(0x04034b50, 0)
    lh.writeUInt16LE(20, 4)
    lh.writeUInt16LE(0x0800, 6) // UTF-8 names
    lh.writeUInt16LE(store ? 0 : 8, 8)
    lh.writeUInt16LE(time, 10)
    lh.writeUInt16LE(date, 12)
    lh.writeUInt32LE(crc, 14)
    lh.writeUInt32LE(body.length, 18)
    lh.writeUInt32LE(data.length, 22)
    lh.writeUInt16LE(name.length, 26)
    lh.writeUInt16LE(0, 28)
    const ch = Buffer.alloc(46)
    ch.writeUInt32LE(0x02014b50, 0)
    ch.writeUInt16LE(20, 4)
    ch.writeUInt16LE(20, 6)
    ch.writeUInt16LE(0x0800, 8)
    ch.writeUInt16LE(store ? 0 : 8, 10)
    ch.writeUInt16LE(time, 12)
    ch.writeUInt16LE(date, 14)
    ch.writeUInt32LE(crc, 16)
    ch.writeUInt32LE(body.length, 20)
    ch.writeUInt32LE(data.length, 24)
    ch.writeUInt16LE(name.length, 28)
    ch.writeUInt32LE(offset, 42)
    locals.push(lh, name, body)
    central.push(ch, name)
    offset += lh.length + name.length + body.length
    n++
  }
  const cd = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(n, 8)
  end.writeUInt16LE(n, 10)
  end.writeUInt32LE(cd.length, 12)
  end.writeUInt32LE(offset, 16)
  fs.writeFileSync(out, Buffer.concat([...locals, cd, end]))
  return n
}

/** Read every file in a zip: name → bytes. Folders are skipped. [test] */
export function unzip(file: string): Map<string, Buffer> {
  const buf = fs.readFileSync(file)
  let e = buf.length - 22
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--
  if (e < 0) throw new Error('This is not a zip file.')
  const count = buf.readUInt16LE(e + 10)
  let p = buf.readUInt32LE(e + 16)
  const out = new Map<string, Buffer>()
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('The zip file is damaged.')
    const method = buf.readUInt16LE(p + 10)
    const csize = buf.readUInt32LE(p + 20)
    const nlen = buf.readUInt16LE(p + 28)
    const xlen = buf.readUInt16LE(p + 30)
    const clen = buf.readUInt16LE(p + 32)
    const lho = buf.readUInt32LE(p + 42)
    const name = buf.subarray(p + 46, p + 46 + nlen).toString('utf8')
    p += 46 + nlen + xlen + clen
    if (name.endsWith('/')) continue
    const ln = buf.readUInt16LE(lho + 26)
    const lx = buf.readUInt16LE(lho + 28)
    const start = lho + 30 + ln + lx
    const raw = buf.subarray(start, start + csize)
    if (method === 0) out.set(name, Buffer.from(raw))
    else if (method === 8) out.set(name, zlib.inflateRawSync(raw))
    else throw new Error(`The zip file uses a packing method Facets cannot read (${method}).`)
  }
  return out
}
