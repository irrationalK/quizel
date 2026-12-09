import { describe, expect, it } from 'vitest'
import { slideLogic } from './logic'
import { slidePublicPart } from './publicPart'
import { slideSchema } from './schema'

describe('slide', () => {
  it('Titel optional, Inhalt im prompt', () => {
    const q = slideSchema.parse({ id: 's', type: 'slide', prompt: 'Merke: …', title: 'Merksatz' })
    expect(slidePublicPart(q)).toEqual({ title: 'Merksatz' })
    expect(slidePublicPart({ ...q, title: undefined })).toEqual({})
  })

  it('hat keinen Antwortteil und keine Punkte', () => {
    expect(slideLogic.hasAnswer).toBe(false)
    expect(slideLogic.scored).toBe(false)
    expect(slideLogic.answerSchema.safeParse({}).success).toBe(false)
  })
})
