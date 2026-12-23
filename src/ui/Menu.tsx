import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import buttonStyles from './Button.module.css'
import styles from './Menu.module.css'
import { useSoftExit } from './motion'

export type MenuItem =
  | {
      label: string
      onSelect(): void
      tone?: 'danger'
      disabled?: boolean
      /** Trennlinie vor diesem Eintrag */
      separated?: boolean
    }
  | { info: ReactNode; separated?: boolean }

type MenuProps = {
  /** Inhalt des Auslöse-Buttons */
  label: ReactNode
  /** Name für Screenreader, wenn `label` nur ein Symbol ist */
  ariaLabel?: string
  items: MenuItem[]
  /** Ausrichtung des Menüs am Button */
  align?: 'start' | 'end'
  /** nach oben öffnen (Leiste am unteren Bildschirmrand) */
  up?: boolean
  className?: string
  buttonClassName?: string
  /** Größe des Auslöse-Buttons wie bei <Button> */
  size?: 'sm' | 'md'
  disabled?: boolean
}

/** Aufklappmenü (Menü-Button-Muster): Pfeiltasten, Escape, Klick daneben schließt. */
export function Menu({
  label,
  ariaLabel,
  items,
  align = 'end',
  up = false,
  className,
  buttonClassName,
  size = 'md',
  disabled = false,
}: MenuProps) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const id = useId()

  const entries = () =>
    Array.from(list.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []).filter(
      (b) => !b.disabled,
    )

  useEffect(() => {
    if (!open) return
    entries()[0]?.focus()
    function onPointer(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer, true)
    return () => document.removeEventListener('pointerdown', onPointer, true)
  }, [open])

  function close(focusButton = true) {
    setOpen(false)
    if (focusButton) button.current?.focus()
  }

  function onKeyDown(e: KeyboardEvent) {
    if (!open) return
    const all = entries()
    const at = all.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      all[(at + step + all.length) % all.length]?.focus()
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      all[e.key === 'Home' ? 0 : all.length - 1]?.focus()
    } else if (e.key === 'Tab') {
      close(false)
    }
  }

  return (
    <div
      ref={root}
      className={[styles.root, className].filter(Boolean).join(' ')}
      onKeyDown={onKeyDown}
      // Klicks im Menü sollen kein Ziehen (Drag & Drop) auslösen
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        ref={button}
        type="button"
        className={[
          buttonStyles.button,
          size === 'sm' && buttonStyles.sm,
          styles.trigger,
          buttonClassName,
        ]
          .filter(Boolean)
          .join(' ')}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault()
            setOpen(true)
          }
        }}
      >
        {label}
      </button>
      {open && (
        <MenuList
          listRef={list}
          id={id}
          label={ariaLabel ?? (typeof label === 'string' ? label : undefined)}
          className={[styles.menu, align === 'start' ? styles.start : styles.end, up && styles.up]
            .filter(Boolean)
            .join(' ')}
        >
          {items.map((item, i) => (
            <div key={i} className={item.separated ? styles.separated : undefined}>
              {'info' in item ? (
                <div className={styles.info}>{item.info}</div>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  className={[styles.item, item.tone === 'danger' && styles.danger]
                    .filter(Boolean)
                    .join(' ')}
                  disabled={item.disabled}
                  onClick={() => {
                    close()
                    item.onSelect()
                  }}
                >
                  {item.label}
                </button>
              )}
            </div>
          ))}
        </MenuList>
      )}
    </div>
  )
}

function MenuList({
  listRef,
  id,
  label,
  className,
  children,
}: {
  listRef: RefObject<HTMLDivElement | null>
  id: string
  label?: string
  className: string
  children: ReactNode
}) {
  useSoftExit(listRef)
  return (
    <div ref={listRef} id={id} role="menu" aria-label={label} className={className}>
      {children}
    </div>
  )
}
