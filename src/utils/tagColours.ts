// The colours of the name tags. Every oppgave has one; Vertskap is white, and
// white can be used for anything. The keys are what the server stores.
export const TAG_COLOURS = [
  { key: 'hvit', label: 'Hvit', hex: '#ffffff' },
  { key: 'gul', label: 'Gul', hex: '#f2c94c' },
  { key: 'oransje', label: 'Oransje', hex: '#f2994a' },
  { key: 'rød', label: 'Rød', hex: '#d64545' },
  { key: 'rosa', label: 'Rosa', hex: '#f2a0c0' },
  { key: 'lilla', label: 'Lilla', hex: '#9b6bcc' },
  { key: 'lyseblå', label: 'Lyseblå', hex: '#a9d8f5' },
  { key: 'blå', label: 'Blå', hex: '#3b7dd8' },
  { key: 'turkis', label: 'Turkis', hex: '#2bb5b0' },
  { key: 'grønn', label: 'Grønn', hex: '#3fa34d' },
  { key: 'brun', label: 'Brun', hex: '#8d6e4c' },
  { key: 'grå', label: 'Grå', hex: '#9a9a9a' },
  { key: 'svart', label: 'Svart', hex: '#222222' },
] as const

export const colourOf = (key: string) => TAG_COLOURS.find((c) => c.key === key)
