// Cloudflare R2 (S3-compatible) client: the picture store for websites (standard 1.1 §7.1).
// 0.6.0-a uses it for Test connection; 0.6.0 uploads the image sizes with it.
import crypto from 'crypto'
import type { CheckLine } from '@shared/types'
import { plainNetError, s3Path, sha256hex, signV4, type FetchFn } from './net'

export interface R2Settings {
  endpoint: string // https://<account>.r2.cloudflarestorage.com
  bucket: string
  accessKeyId: string
  secretAccessKey: string
}

export class R2 {
  constructor(
    private s: R2Settings,
    private fetchFn: FetchFn,
    private now: () => Date = () => new Date()
  ) {}

  url(key: string, query?: Record<string, string>): string {
    const base = `${this.s.endpoint.replace(/\/+$/, '')}/${s3Path(this.s.bucket)}${key ? '/' + s3Path(key) : ''}`
    if (!query) return base
    return base + '?' + Object.entries(query).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')
  }

  async send(method: 'GET' | 'PUT' | 'HEAD' | 'DELETE', key: string, body?: Buffer, headers: Record<string, string> = {}, query?: Record<string, string>): Promise<Response> {
    const url = this.url(key, query)
    const signed = signV4({
      method,
      url,
      headers,
      payloadHash: body ? sha256hex(body) : sha256hex(''),
      accessKeyId: this.s.accessKeyId,
      secretAccessKey: this.s.secretAccessKey,
      region: 'auto',
      service: 's3',
      date: this.now()
    })
    try {
      return await this.fetchFn(url, { method, headers: signed, body: body ? new Uint8Array(body) : undefined })
    } catch (e) {
      throw new Error(plainNetError(e, 'The R2 storage address'))
    }
  }

  async exists(key: string): Promise<boolean> {
    const r = await this.send('HEAD', key)
    if (r.status === 404) return false
    if (r.ok) return true
    // 0.12.1: a HEAD answer carries no reason. Ask again with a one-byte GET, which does (and which some stores
    // accept when they refuse HEAD).
    const g = await this.send('GET', key, undefined, { range: 'bytes=0-0' })
    if (g.status === 404) return false
    if (g.ok || g.status === 206 || g.status === 416) return true
    const body = await g.text().catch(() => '')
    throw new Error(`the check for an existing copy failed (HEAD ${r.status}; GET ${r2Explain(g.status, body)})`)
  }

  async put(key: string, body: Buffer, contentType: string, cacheControl?: string): Promise<void> {
    const h: Record<string, string> = { 'content-type': contentType }
    if (cacheControl) h['cache-control'] = cacheControl
    const r = await this.send('PUT', key, body, h)
    if (!r.ok) throw new Error(r2Explain(r.status, await r.text().catch(() => '')))
  }

  async del(key: string): Promise<void> {
    const r = await this.send('DELETE', key)
    if (!r.ok && r.status !== 404) throw new Error(r2Explain(r.status, await r.text().catch(() => '')))
  }
}

export function r2Explain(status: number, body: string): string {
  const code = /<Code>([^<]+)<\/Code>/.exec(body)?.[1] ?? ''
  const msg = (/<Message>([^<]+)<\/Message>/.exec(body)?.[1] ?? '').trim()
  if (status === 401 || status === 403 || /SignatureDoesNotMatch|InvalidAccessKeyId|AccessDenied/.test(code))
    return 'R2 refused the key. Check the Access Key ID and Secret, and that the token covers this bucket with Object Read & Write.'
  if (status === 404 || code === 'NoSuchBucket') return 'The bucket was not found. Check the bucket name and the S3 address.'
  if (code === 'NoSuchKey') return 'R2 answered 404 (NoSuchKey).'
  const raw = !code && body.trim() ? ` ${body.trim().replace(/\s+/g, ' ').slice(0, 200)}` : ''
  return `R2 answered ${status}${code ? ` (${code}${msg ? `: ${msg}` : ''})` : ''}.${raw}`
}

/**
 * Test connection for the image store: write a small file, read it back, check the public address serves it, delete it.
 * Nothing is left behind.
 */
export async function testR2(r2: R2, folder: string, publicBase: string, fetchFn: FetchFn): Promise<CheckLine[]> {
  const out: CheckLine[] = []
  const name = `_facets-test-${crypto.randomBytes(4).toString('hex')}.txt`
  const key = folder ? `${folder}/${name}` : name
  const body = Buffer.from(`Facets connection test ${new Date().toISOString()}`)
  try {
    await r2.put(key, body, 'text/plain', 'no-store')
    out.push({ ok: true, text: 'Image store: key accepted; a test file was written to the bucket.' })
  } catch (e) {
    out.push({ ok: false, text: (e as Error).message })
    return out
  }
  try {
    const r = await r2.send('GET', key)
    const back = r.ok ? Buffer.from(await r.arrayBuffer()) : null
    out.push(back && back.equals(body) ? { ok: true, text: 'Image store: the test file reads back correctly.' } : { ok: false, text: r2Explain(r.status, '') })
  } catch (e) {
    out.push({ ok: false, text: (e as Error).message })
  }
  if (publicBase) {
    const pub = `${publicBase.replace(/\/+$/, '')}/${name}`
    try {
      const r = await fetchFn(pub, { method: 'GET', headers: { 'cache-control': 'no-cache' } })
      out.push(
        r.ok
          ? { ok: true, text: `Public address works: ${publicBase} serves the files.` }
          : { ok: false, text: `Public address ${publicBase} answered ${r.status}. Check the bucket's custom domain is Active and the site folder matches.` }
      )
    } catch (e) {
      out.push({ ok: false, text: plainNetError(e, `The public address ${publicBase}`) })
    }
  } else out.push({ ok: null, text: 'Public address: not set.' })
  try {
    await r2.del(key)
    out.push({ ok: true, text: 'Image store: test file removed.' })
  } catch (e) {
    out.push({ ok: false, text: `The test file ${key} could not be removed: ${(e as Error).message}` })
  }
  return out
}

/** Names of the objects under a prefix (S3 ListObjectsV2; up to 1,000, enough for one photo's sizes). */
export async function listKeys(r2: R2, prefix: string): Promise<string[]> {
  const r = await r2.send('GET', '', undefined, {}, { 'list-type': '2', prefix })
  const body = await r.text()
  if (!r.ok) throw new Error(r2Explain(r.status, body))
  return [...body.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'))
}
