import { colourOf } from '../utils/tagColours'

// A small swatch of an oppgave's name tag colour. Nothing is drawn when none is chosen.
export default function ColourDot({ colour }: { colour: string }) {
  const found = colourOf(colour)
  if (!found) return null
  return (
    <span
      role="img"
      aria-label={`${found.label} navnelapp`}
      title={`${found.label} navnelapp`}
      className="inline-block h-3 w-3 flex-shrink-0 rounded-full border border-ink-400/60 align-baseline"
      style={{ backgroundColor: found.hex }}
    />
  )
}
