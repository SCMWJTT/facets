// 0.13 (spec B): plain checks on pasted access keys. Saving still works with a warning; Test connection repeats it.
export type KeyKind = 'github' | 'r2Id' | 'r2Secret'

/** Spaces and line breaks at either end are removed (what pasting from a web page often adds). */
export const cleanKey = (v: string): string => v.replace(/^[\s ​﻿]+|[\s ​﻿]+$/g, '')

/** A warning for a key that does not look right, or null. */
export function keyWarning(kind: KeyKind, raw: string): string | null {
  const v = cleanKey(raw)
  if (!v) return null
  if (kind === 'r2Id') {
    if (v.length !== 32) return `The Access Key ID should be 32 characters, this one has ${v.length}.`
    if (!/^[A-Za-z0-9]+$/.test(v)) return 'The Access Key ID should be only letters and numbers; this one has other characters.'
    return null
  }
  if (kind === 'r2Secret') {
    if (v.length !== 64) return `The Secret Access Key should be 64 characters, this one has ${v.length}.`
    if (/\s/.test(v)) return 'The Secret Access Key has a space or line break inside it.'
    return null
  }
  if (!/^(github_pat_|ghp_)/.test(v)) return 'A GitHub key starts with github_pat_ (fine-grained) or ghp_; this one does not.'
  if (/\s/.test(v)) return 'The GitHub key has a space or line break inside it.'
  return null
}

export const KEY_LABEL: Record<KeyKind, string> = { github: 'GitHub key', r2Id: 'R2 Access Key ID', r2Secret: 'R2 Secret Access Key' }
