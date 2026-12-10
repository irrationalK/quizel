import type { Folder } from '../../core/folders'
import type { QuizContent } from '../../core/quizSchema'
import * as folders from '../../lib/folders'
import * as quizzes from '../../lib/quizzes'
import type { QuizDraft, QuizSummary, StoredQuiz } from '../../lib/quizzes'

/** Datenzugriff der Bibliothek (in Tests austauschbar) */
export type LibraryApi = {
  listQuizzes(): Promise<QuizSummary[]>
  listFolders(): Promise<Folder[]>
  createQuiz(quiz: QuizContent, folderId: string | null): Promise<string>
  getQuiz(id: string): Promise<StoredQuiz>
  getQuizDraft(id: string): Promise<QuizDraft>
  deleteQuiz(id: string): Promise<void>
  moveQuiz(id: string, folderId: string | null): Promise<void>
  createFolder(name: string, parentId: string | null): Promise<string>
  renameFolder(id: string, name: string): Promise<void>
  moveFolder(id: string, parentId: string | null): Promise<void>
  deleteFolder(id: string): Promise<void>
}

export const defaultLibraryApi: LibraryApi = {
  listQuizzes: quizzes.listQuizzes,
  getQuiz: quizzes.getQuiz,
  getQuizDraft: quizzes.getQuizDraft,
  createQuiz: quizzes.createQuiz,
  deleteQuiz: quizzes.deleteQuiz,
  listFolders: folders.listFolders,
  moveQuiz: folders.moveQuiz,
  createFolder: folders.createFolder,
  renameFolder: folders.renameFolder,
  moveFolder: folders.moveFolder,
  deleteFolder: folders.deleteFolder,
}
