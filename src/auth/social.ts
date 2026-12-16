// The Azure sign-in (Google, Apple, Meta and an e-mail code behind one Microsoft Entra External ID
// tenant) will end the way every sign-in here does: an OpenID Connect ID token that the backend
// verifies (api/social.py) and swaps for our own session. Nothing here is trusted -- the token is
// only ever passed on. The direct Google and Microsoft sign-in that used to live here is gone;
// the browser flow for Azure is still to be built (see docs/azure-login-setup.md in the backend repo).

export type SocialProvider = 'entra'

// What the backend says is switched on: the tenant's public client ID and sign-in address.
export interface SocialProviders {
  entra?: { client_id: string; authority: string }
}

export class SocialSignInError extends Error {
  code: 'cancelled' | 'popup_blocked' | 'failed'
  constructor(code: 'cancelled' | 'popup_blocked' | 'failed', message: string) {
    super(message)
    this.code = code
  }
}

// Norwegian messages for the backend's error codes (api/social_views.py).
export const socialErrorMessage = (code: string | undefined): string => {
  switch (code) {
    case 'no_account':
      return 'Fant ingen konto for denne e-postadressen. Be en admin om en invitasjon først.'
    case 'password_account':
      return 'Denne kontoen har passord. Logg inn med e-post og passord.'
    case 'email_unverified':
      return 'Innloggingsmåten har ikke bekreftet e-postadressen din, så vi kan ikke logge deg inn med den. Prøv en annen.'
    case 'provider_not_configured':
    case 'provider_unavailable':
      return 'Denne innloggingsmåten er ikke tilgjengelig akkurat nå.'
    case 'inactive':
      return 'Kontoen er deaktivert.'
    default:
      return 'Kunne ikke logge inn. Prøv igjen.'
  }
}
