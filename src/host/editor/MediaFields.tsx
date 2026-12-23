import type { Media } from '../../core/types'
import { GraphFields } from '../../questions/shared/editor/GraphFields'
import { DEFAULT_GRAPH } from '../../questions/shared/editor/graphDefaults'
import { ImageFields } from '../../questions/shared/editor/ImageFields'
import { Segmented } from '../../ui'

type Kind = 'none' | 'graph' | 'image'

/** Graph oder Bild zur Aufgabe (optional) */
export function MediaFields({
  value,
  onChange,
}: {
  value: Media | undefined
  onChange(next: Media | undefined): void
}) {
  const kind: Kind = value?.kind ?? 'none'
  function setKind(k: Kind) {
    if (k === kind) return
    if (k === 'none') onChange(undefined)
    else if (k === 'graph') onChange(structuredClone(DEFAULT_GRAPH))
    else onChange({ kind: 'image', src: '', alt: '' })
  }
  return (
    <>
      <Segmented
        label="Graph oder Bild"
        hideLabel
        value={kind}
        options={[
          { value: 'none', label: 'ohne' },
          { value: 'graph', label: 'Graph' },
          { value: 'image', label: 'Bild' },
        ]}
        onChange={setKind}
      />
      {value?.kind === 'graph' && <GraphFields value={value} onChange={onChange} />}
      {value?.kind === 'image' && <ImageFields value={value} onChange={onChange} />}
    </>
  )
}
