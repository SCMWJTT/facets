// Small network helpers shared by the GitHub and R2 clients. The fetch function is passed in:
// Electron's net.fetch in the app (uses Windows proxy settings), a fake in tests.
import crypto from 'crypto'

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>

export const sha256hex = (data: string | Buffer | Uint8Array): string => crypto.createHash('sha256').update(data).digest('hex')
const hmac = (key: Buffer | string, data: string): Buffer => crypto.createHmac('sha256', key).update(data).digest()

/** Encode a path for S3: every byte except unreserved characters and "/". */
export function s3Path(p: string): string {
  return p
    .split('/')
    .map((seg) => encodeURIComponent(seg).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()))
    .join('/')
}

export interface SignInput {
  method: string
  url: string // full URL, path already encoded
  headers: Record<string, string> // lower-case names; host is added
  payloadHash: string // hex sha256 of the body, or 'UNSIGNED-PAYLOAD'
  accessKeyId: string
  secretAccessKey: string
  region: string
  service: string
  date: Date
}

/** AWS Signature Version 4 (used by Cloudflare R2's S3-compatible API). Returns the headers to send. */
export function signV4(i: SignInput): Record<string, string> {
  const u = new URL(i.url)
  const amzDate = i.date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const day = amzDate.slice(0, 8)
  const headers: Record<string, string> = {
    ...Object.fromEntries(Object.entries(i.headers).map(([k, v]) => [k.toLowerCase(), String(v).trim()])),
    host: u.host,
    'x-amz-content-sha256': i.payloadHash,
    'x-amz-date': amzDate
  }
  const names = Object.keys(headers).sort()
  const canonicalHeaders = names.map((n) => `${n}:${headers[n]}\n`).join('')
  const signedHeaders = names.join(';')
  const query = [...u.searchParams.entries()]
    .map(([k, v]) => [encodeURIComponent(k), encodeURIComponent(v)])
    .sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join('&')
  const canonical = [i.method.toUpperCase(), u.pathname || '/', query, canonicalHeaders, signedHeaders, i.payloadHash].join('\n')
  const scope = `${day}/${i.region}/${i.service}/aws4_request`
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256hex(canonical)].join('\n')
  const kDate = hmac('AWS4' + i.secretAccessKey, day)
  const kRegion = hmac(kDate, i.region)
  const kService = hmac(kRegion, i.service)
  const kSigning = hmac(kService, 'aws4_request')
  const signature = crypto.createHmac('sha256', kSigning).update(toSign).digest('hex')
  const out: Record<string, string> = { ...headers }
  delete out.host
  out.authorization = `AWS4-HMAC-SHA256 Credential=${i.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`
  return out
}

/** Turn a network failure into one plain sentence. */
export function plainNetError(e: unknown, what: string): string {
  const m = e instanceof Error ? e.message : String(e)
  if (/ENOTFOUND|getaddrinfo|ERR_NAME_NOT_RESOLVED/i.test(m)) return `${what} could not be found. Check the address and the internet connection.`
  if (/ECONNREFUSED|ECONNRESET|ETIMEDOUT|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION|network/i.test(m)) return `${what} could not be reached. Check the internet connection.`
  return `${what}: ${m}`
}
