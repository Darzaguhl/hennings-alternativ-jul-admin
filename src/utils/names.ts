import type { User } from '../types'

// What to call someone on screen: their name, or the email when we have none.
export const displayName = (user: Pick<User, 'first_name' | 'last_name' | 'email'>) =>
  `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || user.email
