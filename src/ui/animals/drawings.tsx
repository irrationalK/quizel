import type { ReactNode } from 'react'
import type { AnimalKey } from '../../core/animals'
import { CatMouth, Cheeks, Eyes, Scallops, Smile } from './parts'

/**
 * Eigene Tier-Piktogramme (CLAUDE.md 5.4): frontaler Kopf, viewBox 0 0 64 64.
 * Kontur und Füllung erbt jede Zeichnung von der Gruppe in <Animal/>:
 * fill = Tierfarbe, stroke = --ink, 2,5 px, runde Enden.
 */

const INK = 'var(--ink)'
const PAPER = 'var(--paper)'

/** Stacheln des Igels: Zacken um den Kopf */
const SPIKES = (() => {
  const n = 18
  const pts: string[] = []
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * 2 * i) / (n * 2) - Math.PI / 2
    // unten (Kinn) keine Stacheln
    const bottom = Math.sin(a) > 0.6
    const r = bottom ? 20 : i % 2 === 0 ? 27 : 20
    pts.push(`${(32 + r * Math.cos(a)).toFixed(1)},${(35 + r * 0.92 * Math.sin(a)).toFixed(1)}`)
  }
  return pts.join(' ')
})()

export const DRAWINGS: Record<AnimalKey, () => ReactNode> = {
  fox: () => (
    <>
      <path d="M13 28 L11 7 L28 17 Z" />
      <path d="M51 28 L53 7 L36 17 Z" />
      <path d="M15 22 L14 13 L22 18 Z" fill={INK} stroke="none" opacity={0.85} />
      <path d="M49 22 L50 13 L42 18 Z" fill={INK} stroke="none" opacity={0.85} />
      <path d="M8 31 Q9 17 22 16 L42 16 Q55 17 56 31 Q56 44 32 55 Q8 44 8 31 Z" />
      <path d="M12 37 Q23 34 32 42 Q41 34 52 37 Q46 47 32 55 Q18 47 12 37 Z" fill={PAPER} />
      <Eyes y={31} dx={10} />
      <ellipse cx={32} cy={47} rx={3} ry={2.2} fill={INK} stroke="none" />
      <Cheeks y={40} dx={15} />
    </>
  ),
  whale: () => (
    <>
      <path d="M32 18 V9 M32 12 Q27 5 21 8 M32 12 Q37 5 43 8" fill="none" />
      <path d="M7 39 Q7 18 32 18 Q57 18 57 39 Q57 54 32 54 Q7 54 7 39 Z" />
      <path d="M10 44 Q32 52 54 44 Q51 54 32 54 Q13 54 10 44 Z" fill={PAPER} />
      <Eyes y={34} dx={11} />
      <Cheeks y={40} dx={17} />
      <Smile y={39} w={3.5} />
    </>
  ),
  chick: () => (
    <>
      <path d="M27 17 Q27 8 32 13 Q34 6 37 16" />
      <circle cx={32} cy={36} r={20} />
      <Eyes y={33} dx={8} />
      <path d="M27.5 39 L36.5 39 L32 45 Z" fill="var(--red)" />
      <Cheeks y={41} dx={13} />
    </>
  ),
  frog: () => (
    <>
      <circle cx={20} cy={22} r={9} />
      <circle cx={44} cy={22} r={9} />
      <ellipse cx={32} cy={39} rx={25} ry={16} />
      <circle cx={20} cy={22} r={5} fill={PAPER} />
      <circle cx={44} cy={22} r={5} fill={PAPER} />
      <Eyes y={22} dx={12} r={2.4} />
      <path d="M20 42 Q32 51 44 42" fill="none" />
      <Cheeks y={40} dx={18} />
    </>
  ),
  hedgehog: () => (
    <>
      <polygon points={SPIKES} />
      <ellipse cx={32} cy={41} rx={15} ry={13} fill={PAPER} />
      <Eyes y={38} dx={6} />
      <ellipse cx={32} cy={45} rx={2.8} ry={2.2} fill={INK} stroke="none" />
      <Cheeks y={44} dx={10} />
    </>
  ),
  owl: () => (
    <>
      <path d="M12 50 Q7 30 13 12 L24 21 Q32 18 40 21 L51 12 Q57 30 52 50 Q32 59 12 50 Z" />
      <circle cx={23} cy={33} r={8} fill={PAPER} />
      <circle cx={41} cy={33} r={8} fill={PAPER} />
      <Eyes y={33} dx={9} r={3} />
      <path d="M29 39 L35 39 L32 45 Z" fill="var(--yellow)" />
      <Cheeks y={46} dx={14} />
    </>
  ),
  panda: () => (
    <>
      <circle cx={15} cy={18} r={7} fill={INK} />
      <circle cx={49} cy={18} r={7} fill={INK} />
      <ellipse cx={32} cy={36} rx={23} ry={20} />
      <ellipse
        cx={23}
        cy={34}
        rx={5.5}
        ry={7.5}
        transform="rotate(25 23 34)"
        fill={INK}
        stroke="none"
      />
      <ellipse
        cx={41}
        cy={34}
        rx={5.5}
        ry={7.5}
        transform="rotate(-25 41 34)"
        fill={INK}
        stroke="none"
      />
      <g fill={PAPER} stroke="none">
        <circle cx={24} cy={33} r={2.2} />
        <circle cx={40} cy={33} r={2.2} />
      </g>
      <ellipse cx={32} cy={42} rx={3} ry={2.2} fill={INK} stroke="none" />
      <Smile y={46} w={2.5} />
      <Cheeks y={44} dx={15} />
    </>
  ),
  cat: () => (
    <>
      <path d="M11 30 L13 8 L28 19 Z" />
      <path d="M53 30 L51 8 L36 19 Z" />
      <ellipse cx={32} cy={36} rx={23} ry={19} />
      <Eyes y={33} dx={9} />
      <path d="M30 39 L34 39 L32 41.5 Z" fill="var(--red)" stroke="none" />
      <CatMouth y={44} />
      <path d="M4 36 L14 38 M4 43 L14 41 M60 36 L50 38 M60 43 L50 41" fill="none" strokeWidth={2} />
      <Cheeks y={42} dx={14} />
    </>
  ),
  bunny: () => (
    <>
      <ellipse cx={24} cy={16} rx={6} ry={14} transform="rotate(-8 24 16)" />
      <ellipse cx={40} cy={16} rx={6} ry={14} transform="rotate(8 40 16)" />
      <ellipse
        cx={24}
        cy={17}
        rx={2.5}
        ry={9}
        transform="rotate(-8 24 17)"
        fill={PAPER}
        stroke="none"
      />
      <ellipse
        cx={40}
        cy={17}
        rx={2.5}
        ry={9}
        transform="rotate(8 40 17)"
        fill={PAPER}
        stroke="none"
      />
      <circle cx={32} cy={40} r={19} />
      <Eyes y={37} dx={8} />
      <path d="M30 42 L34 42 L32 44.5 Z" fill="var(--red)" stroke="none" />
      <CatMouth y={47} />
      <Cheeks y={45} dx={12} />
    </>
  ),
  bear: () => (
    <>
      <circle cx={15} cy={19} r={8} />
      <circle cx={49} cy={19} r={8} />
      <circle cx={15} cy={19} r={3.6} fill={PAPER} stroke="none" />
      <circle cx={49} cy={19} r={3.6} fill={PAPER} stroke="none" />
      <ellipse cx={32} cy={37} rx={22} ry={20} />
      <ellipse cx={32} cy={45} rx={9} ry={7} fill={PAPER} />
      <Eyes y={33} dx={9} />
      <ellipse cx={32} cy={42} rx={3.4} ry={2.4} fill={INK} stroke="none" />
      <Smile y={47} w={2.5} />
      <Cheeks y={41} dx={15} />
    </>
  ),
  mouse: () => (
    <>
      <circle cx={14} cy={22} r={11} />
      <circle cx={50} cy={22} r={11} />
      <circle cx={14} cy={22} r={5.5} fill={PAPER} stroke="none" />
      <circle cx={50} cy={22} r={5.5} fill={PAPER} stroke="none" />
      <path d="M14 36 Q14 22 32 22 Q50 22 50 36 Q50 48 32 54 Q14 48 14 36 Z" />
      <Eyes y={36} dx={7} />
      <circle cx={32} cy={46} r={2.6} fill={INK} stroke="none" />
      <path d="M3 42 L18 44 M5 49 L18 46 M61 42 L46 44 M59 49 L46 46" fill="none" strokeWidth={2} />
      <Cheeks y={43} dx={11} />
    </>
  ),
  penguin: () => (
    <>
      <ellipse cx={32} cy={35} rx={23} ry={21} />
      <path
        d="M32 27 Q25 17 18 25 Q12 35 19 46 Q25 53 32 53 Q39 53 45 46 Q52 35 46 25 Q39 17 32 27 Z"
        fill={PAPER}
      />
      <Eyes y={34} dx={7} />
      <path d="M28 39 L36 39 L32 44 Z" fill="var(--yellow)" />
      <Cheeks y={42} dx={11} />
    </>
  ),
  koala: () => (
    <>
      <circle cx={12} cy={26} r={11} />
      <circle cx={52} cy={26} r={11} />
      <circle cx={12} cy={26} r={5.5} fill={PAPER} stroke="none" />
      <circle cx={52} cy={26} r={5.5} fill={PAPER} stroke="none" />
      <ellipse cx={32} cy={37} rx={20} ry={18} />
      <Eyes y={33} dx={9} />
      <ellipse cx={32} cy={41} rx={4.5} ry={6} fill={INK} stroke="none" />
      <Cheeks y={44} dx={13} />
    </>
  ),
  lion: () => (
    <>
      <Scallops cx={32} cy={34} r={21} bumps={12} size={8} />
      <circle cx={21} cy={22} r={4} fill={PAPER} />
      <circle cx={43} cy={22} r={4} fill={PAPER} />
      <circle cx={32} cy={35} r={16} fill={PAPER} />
      <Eyes y={32} dx={6.5} />
      <path d="M29 38 L35 38 L32 41 Z" fill={INK} stroke="none" />
      <CatMouth y={43} />
      <Cheeks y={41} dx={10} />
    </>
  ),
  sheep: () => (
    <>
      <ellipse cx={9} cy={33} rx={7} ry={4} transform="rotate(20 9 33)" fill={PAPER} />
      <ellipse cx={55} cy={33} rx={7} ry={4} transform="rotate(-20 55 33)" fill={PAPER} />
      <Scallops cx={32} cy={32} r={18} bumps={11} size={7} />
      <ellipse cx={32} cy={41} rx={11} ry={12} fill={PAPER} />
      <Eyes y={39} dx={5} />
      <ellipse cx={32} cy={46} rx={2.4} ry={1.7} fill={INK} stroke="none" />
      <Smile y={49} w={2.2} />
      <Cheeks y={45} dx={8} />
    </>
  ),
  otter: () => (
    <>
      <circle cx={15} cy={22} r={6.5} />
      <circle cx={49} cy={22} r={6.5} />
      <circle cx={15} cy={22} r={3} fill={PAPER} stroke="none" />
      <circle cx={49} cy={22} r={3} fill={PAPER} stroke="none" />
      <path d="M8 38 Q8 18 32 18 Q56 18 56 38 Q56 54 32 54 Q8 54 8 38 Z" />
      <path d="M18 46 Q18 38 32 38 Q46 38 46 46 Q44 53 32 53 Q20 53 18 46 Z" fill={PAPER} />
      <Eyes y={32} dx={10} />
      <ellipse cx={32} cy={41} rx={4} ry={2.8} fill={INK} stroke="none" />
      <CatMouth y={46} />
      <path d="M6 42 L18 44 M7 49 L19 47 M58 42 L46 44 M57 49 L45 47" fill="none" strokeWidth={2} />
      <Cheeks y={39} dx={17} />
    </>
  ),
}
