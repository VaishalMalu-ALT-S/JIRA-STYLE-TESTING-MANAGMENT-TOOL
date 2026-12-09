/** CSV with formula-injection protection for values that spreadsheets would execute. */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return ''
  const cell = (v: unknown) => {
    let s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const head = Object.keys(rows[0])
  return [head.join(','), ...rows.map((r) => head.map((h) => cell(r[h])).join(','))].join('\r\n')
}
