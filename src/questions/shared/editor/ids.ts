/** Neue, im Array noch freie ID: erst a, b, c …, sonst mit Nummer */
export function nextId(items: readonly { id: string }[], prefix = ''): string {
  const taken = new Set(items.map((i) => i.id))
  for (const c of 'abcdefghijklmnopqrstuvwxyz') {
    if (!taken.has(prefix + c)) return prefix + c
  }
  let n = items.length + 1
  while (taken.has(`${prefix}${n}`)) n++
  return `${prefix}${n}`
}
