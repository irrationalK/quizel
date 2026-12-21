/**
 * Lernkrümel im Speicher – für Unit-Tests und den Durchlauf-Test (kruemel-e2e.html), ohne Datenbank.
 * Gleiche Regeln wie Datenbank und Edge Function: Kind nur aus der Sitzung, höchstens 2 Versuche,
 * Lösung erst nach Abschluss, „verspätet“ nach der Frist.
 */
import {
  assignmentOverview,
  assignmentScore,
  assignmentSnapshot,
  closesQuestion,
  finishedAt,
  generateCardCode,
  gradeAttempt,
  normalizeCardCode,
  type AssignmentSettings,
  type AttemptReveal,
} from '../core/kruemel'
import type { BaseQuestion, PublicQuestion } from '../core/types'
import type { AssignmentDetail, CourseYear } from '../lib/kruemel'
import { getLogicFor } from '../questions/logicRegistry'
import {
  KruemelError,
  type CheckResult,
  type KruemelBackend,
  type KruemelMe,
  type MyAttempt,
} from './backend'

type Student = { id: string; name: string; code: string; active: boolean }
type Assignment = {
  id: string
  title: string
  note: string | null
  releaseAt: string
  dueAt: string
  settings: AssignmentSettings
  questions: BaseQuestion[]
  publicQuestions: PublicQuestion[]
}
type Attempt = MyAttempt & { assignmentId: string; studentId: string }

let counter = 0
const newId = (prefix: string) => `${prefix}-${++counter}`

export class LocalKruemelServer {
  course = 'Testkurs'
  students: Student[] = []
  assignments: Assignment[] = []
  attempts: Attempt[] = []
  drafts = new Map<string, unknown>()
  devices = new Map<string, string>()
  failures = new Map<string, number>()
  /** Uhr (für „verspätet“ im Test verstellbar) */
  now: () => Date = () => new Date()
  /** künstliche Verzögerung je Anfrage in ms */
  delayMs = 0

  addStudent(name: string, code = generateCardCode()): Student {
    const s = { id: newId('student'), name, code, active: true }
    this.students.push(s)
    return s
  }

  addAssignment(input: {
    title: string
    note?: string | null
    releaseAt: Date
    dueAt: Date
    questions: BaseQuestion[]
    settings?: AssignmentSettings
  }): Assignment {
    const snap = assignmentSnapshot(input.questions, getLogicFor)
    const a: Assignment = {
      id: newId('assignment'),
      title: input.title,
      note: input.note ?? null,
      releaseAt: input.releaseAt.toISOString(),
      dueAt: input.dueAt.toISOString(),
      settings: input.settings ?? { shuffleOptions: false },
      questions: snap.questions,
      publicQuestions: snap.publicQuestions,
    }
    this.assignments.push(a)
    return a
  }

  private wait() {
    return new Promise<void>((r) => setTimeout(r, this.delayMs))
  }

  private released(id: string): Assignment {
    const a = this.assignments.find((x) => x.id === id)
    if (!a || new Date(a.releaseAt) > this.now()) throw new KruemelError('assignment_not_found')
    return a
  }

  private own(assignmentId: string, studentId: string) {
    return this.attempts.filter((t) => t.assignmentId === assignmentId && t.studentId === studentId)
  }

  /** Sicht eines Geräts (anonyme Sitzung userId) */
  session(userId: string): KruemelBackend {
    const student = (): Student => {
      const s = this.students.find((x) => x.id === this.devices.get(userId) && x.active)
      if (!s) throw new KruemelError('not_signed_in')
      return s
    }
    const toMe = (s: Student): KruemelMe => ({ studentId: s.id, name: s.name, course: this.course })
    return {
      me: async () => {
        await this.wait()
        const s = this.students.find((x) => x.id === this.devices.get(userId) && x.active)
        return s ? toMe(s) : null
      },
      redeem: async (code) => {
        await this.wait()
        if ((this.failures.get(userId) ?? 0) >= 10) throw new KruemelError('too_many_attempts')
        const s = this.students.find((x) => x.code === normalizeCardCode(code) && x.active)
        if (!s) {
          this.failures.set(userId, (this.failures.get(userId) ?? 0) + 1)
          return null
        }
        this.devices.set(userId, s.id)
        return toMe(s)
      },
      myAssignments: async () => {
        await this.wait()
        const s = student()
        return this.assignments
          .filter((a) => new Date(a.releaseAt) <= this.now())
          .map((a) => {
            const own = this.own(a.id, s.id)
            const types = a.questions.map((q) => q.type)
            const done = finishedAt(types, own)
            return {
              id: a.id,
              title: a.title,
              note: a.note,
              releaseAt: a.releaseAt,
              dueAt: a.dueAt,
              questionCount: a.questions.length,
              startedAt: own[0]?.createdAt ?? null,
              finishedAt: done,
              late: !!done && new Date(done) > new Date(a.dueAt),
              score: own.length ? assignmentScore(types, own) : null,
              closedCount: new Set(own.filter((t) => t.closed).map((t) => t.questionIndex)).size,
            }
          })
          .sort((x, y) => y.dueAt.localeCompare(x.dueAt))
      },
      assignment: async (id) => {
        await this.wait()
        student()
        const a = this.released(id)
        return {
          id: a.id,
          title: a.title,
          note: a.note,
          dueAt: a.dueAt,
          settings: a.settings,
          questions: a.publicQuestions,
        }
      },
      myAttempts: async (id) => {
        await this.wait()
        return this.own(id, student().id)
          .map(({ assignmentId: _a, studentId: _s, ...t }) => t)
          .sort((x, y) => x.questionIndex - y.questionIndex || x.attempt - y.attempt)
      },
      myDrafts: async (id) => {
        await this.wait()
        const prefix = `${id}:${student().id}:`
        return Object.fromEntries(
          [...this.drafts.entries()]
            .filter(([k]) => k.startsWith(prefix))
            .map(([k, v]) => [Number(k.slice(prefix.length)), v]),
        )
      },
      saveDraft: async (id, index, payload) => {
        await this.wait()
        const s = student()
        this.released(id)
        if (this.own(id, s.id).some((t) => t.questionIndex === index && t.closed)) return
        this.drafts.set(`${id}:${s.id}:${index}`, payload)
      },
      check: async (id, index, payload): Promise<CheckResult> => {
        await this.wait()
        const s = student()
        const a = this.released(id)
        const q = a.questions[index]
        if (!q) throw new KruemelError('question_invalid')
        const previous = this.own(id, s.id).filter((t) => t.questionIndex === index)
        const graded = gradeAttempt(q, payload, previous, getLogicFor(q))
        if (!graded.ok) throw new KruemelError(graded.error)
        const closed = closesQuestion(q.type, graded.attempt, graded.correctness)
        const late = this.now() > new Date(a.dueAt)
        const reveal: AttemptReveal | null = closed ? graded.reveal : null
        this.attempts.push({
          assignmentId: id,
          studentId: s.id,
          questionIndex: index,
          attempt: graded.attempt,
          payload,
          correctness: graded.correctness,
          feedback: graded.feedback,
          closed,
          reveal,
          late,
          createdAt: this.now().toISOString(),
        })
        this.drafts.delete(`${id}:${s.id}:${index}`)
        return {
          attempt: graded.attempt,
          correctness: graded.correctness,
          feedback: graded.feedback,
          closed,
          late,
          reveal,
        }
      },
    }
  }

  /** Lehrkraft-Übersicht einer Hausaufgabe (für AssignmentPage) */
  teacherApi() {
    return {
      getAssignment: async (id: string): Promise<AssignmentDetail> => {
        const a = this.assignments.find((x) => x.id === id)
        if (!a) throw new Error('Die Hausaufgabe wurde nicht gefunden.')
        return {
          id: a.id,
          title: a.title,
          note: a.note,
          quizId: null,
          courseListId: 'course',
          courseName: this.course,
          releaseAt: a.releaseAt,
          dueAt: a.dueAt,
          settings: a.settings,
          questions: a.questions,
          rows: assignmentOverview(
            a.questions.map((q) => q.type),
            a.dueAt,
            this.students,
            this.attempts.filter((t) => t.assignmentId === id),
            this.now(),
          ),
          attempts: this.attempts.filter((t) => t.assignmentId === id),
          started: this.attempts.some((t) => t.assignmentId === id),
        }
      },
      deleteAssignment: async (id: string) => {
        this.assignments = this.assignments.filter((x) => x.id !== id)
      },
      /** Fortschritt wie in der Datenbank aus den Versuchen abgeleitet */
      getCourseYear: async (courseListId: string): Promise<CourseYear> => {
        const released = this.assignments
          .filter((a) => new Date(a.releaseAt) <= this.now())
          .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
        return {
          courseListId,
          courseName: this.course,
          assignments: released.map((a) => ({
            id: a.id,
            title: a.title,
            releaseAt: a.releaseAt,
            dueAt: a.dueAt,
          })),
          students: this.students,
          progress: released.flatMap((a) =>
            assignmentOverview(
              a.questions.map((q) => q.type),
              a.dueAt,
              this.students,
              this.attempts.filter((t) => t.assignmentId === a.id),
              this.now(),
            )
              .filter((r) => r.score !== null)
              .map((r) => ({
                assignmentId: a.id,
                studentId: r.student.id,
                finishedAt: r.finishedAt,
                late: r.status === 'late',
                score: r.score ?? 0,
              })),
          ),
        }
      },
    }
  }
}
