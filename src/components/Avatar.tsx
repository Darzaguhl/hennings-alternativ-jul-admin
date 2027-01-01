// A person's picture, or their initials (two characters at most) on a plain circle when they have none.
// Beside a name, say `onlyPhoto`: without a picture there is then nothing, and no space taken.
export default function Avatar({ name, photo, size = 'h-6 w-6 text-[10px]', onlyPhoto = false }: {
  name: string
  photo?: string | null
  size?: string
  onlyPhoto?: boolean
}) {
  if (photo) return <img src={photo} alt="" className={`${size} flex-shrink-0 rounded-full object-cover`} />
  if (onlyPhoto) return null
  const parts = name.split(/\s+/).filter(Boolean)
  // First and last name, as the app and the website do it.
  const initials = (parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts).map((part) => part[0]?.toUpperCase()).join('')
  return (
    <span aria-hidden className={`${size} flex flex-shrink-0 items-center justify-center rounded-full bg-cream-200 font-semibold text-ink-600`}>
      {initials}
    </span>
  )
}
