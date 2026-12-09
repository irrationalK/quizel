import type { SliderPublic, SliderQuestion } from './schema'

/** Ohne Lösung und Toleranz */
export function sliderPublicPart(q: SliderQuestion): SliderPublic {
  return {
    min: q.min,
    max: q.max,
    step: q.step,
    ...(q.liveGraph ? { liveGraph: q.liveGraph } : {}),
  }
}
