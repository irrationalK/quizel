import type { ComponentType } from 'react'
import type { z } from 'zod'
import type {
  BaseQuestion,
  CheckResult,
  Distribution,
  PublicQuestion,
  QuestionType,
  RevealInfo,
  TeamHint,
  TeamHintDetail,
} from '../core/types'

/**
 * Reine Logik eines Aufgabentyps (ohne React) – nutzbar in Tests, Simulation und am Host.
 * Q = Frage mit Lösung, D = öffentliche Daten (ohne Lösung), A = Antwort.
 */
export type QuestionLogic<Q extends BaseQuestion = BaseQuestion, D = unknown, A = unknown> = {
  type: QuestionType
  /** Bezeichnung für die Oberfläche */
  label: string
  /** Kurzbeschreibung (Auswahl im Editor) */
  description: string
  /** zod-Schema der vollständigen Frage */
  schema: z.ZodType<Q>
  /** zod-Schema einer Antwort (wird vor der Prüfung angewendet) */
  answerSchema: z.ZodType<A>
  /** Öffentlicher Teil OHNE Lösung (für games.public_question) */
  publicPart(q: Q): D
  /** Prüfung einer Antwort */
  check(q: Q, answer: A): CheckResult
  /** Schlüssel, unter denen eine Antwort in der Verteilung gezählt wird (data = öffentlicher Teil) */
  distributionKeys(answer: A, data: D): string[]
  /** Lösung für die Auflösung (wird erst bei 'reveal' veröffentlicht) */
  solution(q: Q): unknown
  /** Hat der Typ einen Antwortteil? (Infofolie nicht) */
  hasAnswer: boolean
  /** Gibt es richtig/falsch? (Umfrage nicht) */
  scored: boolean
  /** Vorlage für eine neue Frage im Editor (gültig, mit Platzhaltern) */
  template(id: string): Q
  /** Für simulierte Mitspieler: eine richtige bzw. falsche Antwort erzeugen */
  sampleAnswer(q: Q, correct: boolean, random: () => number): A
  /** Für den Lasttest: zufällige Antwort nur aus den öffentlichen Daten (ohne Lösung) */
  randomAnswer(data: D, random: () => number): A
  /**
   * Teamrunde: typabhängige Zusammenfassung der (gültigen) Antworten aus Runde 1 eines Teams,
   * ohne Lösung. Ohne Angabe zeigt das Gerät nur „einig“ bzw. „x verschiedene Antworten“.
   */
  teamHint?(answers: A[], data: D): TeamHintDetail
}

export type PlayerViewProps<D, A> = {
  question: PublicQuestion
  data: D
  /** Aufgabentext am Gerät zeigen? */
  showPrompt: boolean
  /** Antwortreihenfolge mischen (stabil je Gerät) */
  shuffleSeed: string | null
  disabled: boolean
  onSubmit(answer: A): void
  /** vorausgewählte Antwort (Teamrunde: eigene Antwort aus Runde 1) */
  initialAnswer?: A | null
  /** Teamrunde, Runde 2: Verteilung im eigenen Team */
  team?: TeamHint | null
  /** Beschriftung des Abgabe-Buttons (Standard „Abgeben“); Einfachwahl gibt damit nicht sofort ab */
  submitLabel?: string
  /**
   * Aktueller, noch nicht abgeschickter Stand (nach jeder Änderung). Wird beim Schließen der
   * Frage gewertet, falls nicht abgeschickt wird (siehe shared/useDraft).
   */
  onDraft?(answer: A): void
}

export type HostViewProps<D> = {
  question: PublicQuestion
  data: D
  /** Verteilung ohne Lösung (Status 'closed') */
  distribution: Distribution | null
}

export type RevealViewProps<D, A> = {
  question: PublicQuestion
  data: D
  reveal: RevealInfo
  /** eigene Antwort (am Gerät) */
  myAnswer?: A | null
  compact?: boolean
  /** Hausaufgabe: Lösung und eigene Antwort, keine Stimmenzahlen und Balken */
  solo?: boolean
}

/** Formular für die typspezifischen Felder im Editor (Entwurf, evtl. unvollständig) */
export type EditorFormProps<Q> = {
  question: Q
  onChange(next: Q): void
}

export type QuestionModule<
  Q extends BaseQuestion = BaseQuestion,
  D = unknown,
  A = unknown,
> = QuestionLogic<Q, D, A> & {
  PlayerView: ComponentType<PlayerViewProps<D, A>>
  HostView: ComponentType<HostViewProps<D>>
  RevealView: ComponentType<RevealViewProps<D, A>>
  /** Formular im Editor; ohne Formular bearbeitet der Editor die Felder als JSON */
  EditorForm?: ComponentType<EditorFormProps<Q>>
}
