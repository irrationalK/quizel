import { createContext } from 'react'

/** Hochladen im Editor; null = nicht freigeschaltet (dann nur Bildadresse). */
export type UploadImage = (file: File) => Promise<string>

export const ImageUploadContext = createContext<UploadImage | null>(null)
