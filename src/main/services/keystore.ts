// Access keys for websites (GitHub, R2). Kept on this computer only, in %APPDATA%\Facets\sites-keys.json,
// each value encrypted by Windows (Electron safeStorage / DPAPI). Never in the library, a backup or a delivery.
import fs from 'fs'
import path from 'path'
import type { SiteKeyState } from '@shared/types'
import { cleanKey, keyWarning } from '@shared/keycheck'

export type KeyName = 'github' | 'r2Id' | 'r2Secret'
export const KEY_NAMES: KeyName[] = ['github', 'r2Id', 'r2Secret']

export interface Crypt {
  available(): boolean
  encrypt(plain: string): string // base64
  decrypt(b64: string): string
}

type Stored = Record<string, Partial<Record<KeyName, string>>>

export class KeyStore {
  constructor(
    private file: string,
    private crypt: Crypt
  ) {}

  private read(): Stored {
    try {
      return JSON.parse(fs.readFileSync(this.file, 'utf8')) as Stored
    } catch {
      return {}
    }
  }

  private write(s: Stored): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true })
    const tmp = this.file + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(s, null, 2))
    fs.renameSync(tmp, this.file)
  }

  private id(libraryId: string, siteKey: string): string {
    return `${libraryId}:${siteKey}`
  }

  set(libraryId: string, siteKey: string, name: KeyName, value: string): void {
    const v = cleanKey(value)
    if (!v) throw new Error('The key is empty.')
    if (!this.crypt.available()) throw new Error('Windows encryption is not available, so the key cannot be stored safely.')
    const s = this.read()
    const id = this.id(libraryId, siteKey)
    s[id] = { ...(s[id] ?? {}), [name]: this.crypt.encrypt(v) }
    this.write(s)
  }

  remove(libraryId: string, siteKey: string, name: KeyName): void {
    const s = this.read()
    const id = this.id(libraryId, siteKey)
    if (!s[id]) return
    delete s[id][name]
    if (!Object.keys(s[id]).length) delete s[id]
    this.write(s)
  }

  /** Move keys when a site's key (its short name) changes before its first publish. */
  rename(libraryId: string, from: string, to: string): void {
    if (from === to) return
    const s = this.read()
    const a = this.id(libraryId, from)
    if (!s[a]) return
    s[this.id(libraryId, to)] = s[a]
    delete s[a]
    this.write(s)
  }

  get(libraryId: string, siteKey: string, name: KeyName): string | null {
    const enc = this.read()[this.id(libraryId, siteKey)]?.[name]
    if (!enc) return null
    try {
      return this.crypt.decrypt(enc)
    } catch {
      return null
    }
  }

  /** What the interface may see: the last four characters of each saved key, never the key. */
  state(libraryId: string, siteKey: string): SiteKeyState {
    const tail = (n: KeyName): string | null => {
      const v = this.get(libraryId, siteKey, n)
      return v ? v.slice(-4) : null
    }
    const warnings: Partial<Record<KeyName, string>> = {}
    for (const n of KEY_NAMES) {
      const v = this.get(libraryId, siteKey, n)
      const w = v ? keyWarning(n, v) : null
      if (w) warnings[n] = w
    }
    return { github: tail('github'), r2Id: tail('r2Id'), r2Secret: tail('r2Secret'), warnings }
  }
}
