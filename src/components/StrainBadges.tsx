import { Badge } from './ui'

// Warns about someone on a long stretch of vakter, or on two that clash. The
// signup rules stop this for people who sign up themselves; imported or
// hand-placed people can still end up here.
export default function StrainBadges({
  inARow,
  clashes,
  max,
}: {
  inARow: number
  clashes: string[]
  max: number | null
}) {
  return (
    <>
      {inARow > (max ?? 2) && <Badge tone="warning">{inARow} vakter på rad</Badge>}
      {clashes.map((c) => (
        <Badge key={c} tone="critical">
          krasjer med {c}
        </Badge>
      ))}
    </>
  )
}
