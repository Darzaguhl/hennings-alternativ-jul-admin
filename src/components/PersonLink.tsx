import { Link } from 'react-router-dom'

// A volunteer's name, wherever it appears, opens their page.
export default function PersonLink({ id, name, className = '' }: { id: number; name: string; className?: string }) {
  return (
    <Link to={`/frivillige/${id}`} className={`underline-offset-2 hover:underline ${className}`}>
      {name}
    </Link>
  )
}
