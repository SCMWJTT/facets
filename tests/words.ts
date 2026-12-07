// The words the owner sees (0.9, spec §3.5): find visible text that still says "Series" or "Part".
// Scans string literals and JSX text with the TypeScript parser (comments and code are never looked at).
import fs from 'fs'
import path from 'path'
import ts from 'typescript'

const OLD = /\b(Series|Parts?|parts?|[Ss]ub-(sub-)?parts?)\b/

/** Text that a person would read: has a space, starts with a capital, or is JSX text. Code spans in backticks are ignored. */
function visible(t: string, jsx: boolean): boolean {
  const s = t.replace(/`[^`]*`/g, '')
  if (/\b(SELECT|INSERT|UPDATE|DELETE|FROM|WHERE)\b/.test(s)) return false
  return jsx ? !!s.trim() : / /.test(s.trim()) || /^[A-Z][a-z]/.test(s.trim())
}

export function oldWords(files: string[]): { file: string; line: number; text: string }[] {
  const out: { file: string; line: number; text: string }[] = []
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8')
    const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
    const visit = (n: ts.Node): void => {
      let text: string | null = null
      let jsx = false
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
        const p = n.parent
        const skip = p && (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || (ts.isPropertyAssignment(p) && p.name === n) || ts.isLiteralTypeNode(p) ||
          (ts.isJsxAttribute(p) && ['className', 'icon', 'name', 'id', 'data-tab'].includes(p.name.getText(sf))) || ts.isExternalModuleReference(p))
        if (!skip) text = n.text
      } else if (ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) text = n.text
      else if (ts.isJsxText(n)) { text = n.text; jsx = true }
      if (text !== null && visible(text, jsx) && OLD.test(text.replace(/`[^`]*`/g, '')))
        out.push({ file: path.relative(process.cwd(), file), line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1, text: text.trim().slice(0, 100) })
      ts.forEachChild(n, visit)
    }
    visit(sf)
  }
  return out
}

export function sourceFiles(dir: string): string[] {
  const out: string[] = []
  const walk = (d: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name)
      if (e.isDirectory()) walk(f)
      else if (/\.(ts|tsx)$/.test(e.name)) out.push(f)
    }
  }
  walk(dir)
  return out.sort()
}
