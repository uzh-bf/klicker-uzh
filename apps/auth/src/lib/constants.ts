// Persistent session cookie names. These are backend delivery contracts:
// apps/backend-docker selects and verifies them per request origin (see
// docs/auth-model.md). Do not rename without a coordinated backend release.
export const MANAGER_COOKIE_NAME = 'next-auth.session-token'
export const PARTICIPANT_COOKIE_NAME = 'next-auth.participant-session-token'

// Value of the lecturer session's `authMethod` claim after an Edu-ID login.
// Delegated logins and sessions from before the claim existed carry none.
export const EDUID_AUTH_METHOD = 'eduid'

// Temporary OAuth cookies (state, PKCE verifier, nonce, callback URL) are
// namespaced per audience by lib/authCookies.ts.

export const DEFAULT_STUDENT_HOSTS = [
  'assessment.klicker.uzh.ch',
  'assessment.klicker-qa.bf-app.ch',
  'assessment.klicker.com',
  'localhost:3001',
  '127.0.0.1:3001',
]
export const DEFAULT_LECTURER_HOSTS = [
  'manage.klicker.uzh.ch',
  'manage.klicker-qa.bf-app.ch',
  'manage.klicker.com',
  'localhost:3002',
  '127.0.0.1:3002',
  'control.klicker.uzh.ch',
  'control.klicker-qa.bf-app.ch',
  'control.klicker.com',
  'localhost:3003',
  '127.0.0.1:3003',
]
export const DEFAULT_PWA_HOSTS = [
  'pwa.klicker.uzh.ch',
  'pwa.klicker-qa.bf-app.ch',
  'pwa.klicker.com',
  'localhost:3000',
  '127.0.0.1:3000',
  'localhost',
]
