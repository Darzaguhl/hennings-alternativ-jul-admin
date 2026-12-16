// Which sign-in provider an e-mail address will probably use, judged from the part after the @
// alone. Nothing is sent anywhere, so it can't reveal whether an account exists. It's only a hint:
// someone with a Gmail address may sign in with a password, and a work or club address on Google or
// Microsoft can't be told apart from any other domain. The same rule as the website's
// js/login-hint.js and the app's utils/loginHint.ts: change them together.

export type HintProvider = 'google' | 'microsoft' | 'apple'

const GOOGLE = ['gmail.com', 'googlemail.com']
const MICROSOFT = ['outlook.com', 'outlook.no', 'hotmail.com', 'hotmail.no', 'live.com', 'live.no', 'msn.com', 'passport.com']
const APPLE = ['icloud.com', 'me.com', 'mac.com']

export const PROVIDER_NAME: Record<HintProvider, string> = { google: 'Google', microsoft: 'Microsoft', apple: 'Apple' }

export function providerFor(email: string): HintProvider | null {
  const match = /^[^@\s]+@([^@\s]+\.[^@\s.]+)$/.exec(email.trim().toLowerCase())
  if (!match) return null
  const domain = match[1]
  if (GOOGLE.includes(domain)) return 'google'
  if (MICROSOFT.includes(domain)) return 'microsoft'
  if (APPLE.includes(domain)) return 'apple'
  return null
}

// The provider to point at, or null. Only one the page can sign in with right now (`available`),
// so a hint never points at a button that isn't there. Apple joins when the Azure sign-in is built.
export function hintFor(email: string, available: HintProvider[]): HintProvider | null {
  const provider = providerFor(email)
  return provider && available.includes(provider) ? provider : null
}
