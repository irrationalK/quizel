import aiGuide from '../../../quizzes/KI-ANLEITUNG.md?raw'
import { downloadFile } from './download'

/** Anleitung für KI-Assistenten herunterladen (CLAUDE.md 8) */
export function downloadAiGuide() {
  downloadFile('quizel-ki-anleitung.md', aiGuide, 'text/markdown')
}
