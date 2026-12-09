import { useEffect, useRef, useState } from 'react'
import styles from './TestMode.module.css'

/** iframe in fester Größe (echte Breakpoints), verkleinert auf den verfügbaren Platz */
export function ScaledFrame({
  src,
  title,
  width,
  height,
}: {
  src: string
  title: string
  width: number
  height: number
}) {
  const box = useRef<HTMLDivElement>(null)
  const [space, setSpace] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setSpace({ w: el.clientWidth, h: el.clientHeight })
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const scale = space.w > 0 ? Math.min(1, space.w / width, space.h / height) : 0
  return (
    <div ref={box} className={styles.frameBox}>
      <div className={styles.frame} style={{ width: width * scale, height: height * scale }}>
        <iframe
          title={title}
          src={src}
          width={width}
          height={height}
          style={{ transform: `scale(${scale})` }}
        />
      </div>
    </div>
  )
}
