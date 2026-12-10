/** Ordner-Symbol im Stil der App (Kontur in --ink, Pastellfüllung) */
export function FolderIcon({ size = 22, open = false }: { size?: number; open?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="var(--ink)"
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      <path
        d="M2.5 6.5a2 2 0 0 1 2-2h4.2l2 2.2h8.8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2z"
        fill="var(--yellow)"
      />
      <path
        d={open ? 'M2.5 10.5h19l-2 9.5h-15z' : 'M2.5 9.5h19'}
        fill={open ? 'var(--yellow-soft)' : 'none'}
      />
    </svg>
  )
}
