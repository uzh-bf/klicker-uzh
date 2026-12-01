// Pure rules of the lecture video approval flow: link tokens, what a link
// may do at a given time, recipient deduplication and the consent text. Institution-specific rules (link formats, semesters,
// catalogue parsing, collection ranking) belong to the course-sources
// provider. Database access lives in videoSourceApproval.ts.

import { createHash, randomBytes } from 'node:crypto'

/** A link can approve for this long after the request was sent. */
export const APPROVAL_GRANT_WINDOW_DAYS = 14
const DAY_MS = 24 * 60 * 60 * 1000

// #region Tokens

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

/**
 * A fresh link token. Only the hash is stored; the token exists only in the
 * email, so a database leak cannot be turned into working links.
 */
export function mintApprovalToken(): { token: string; tokenSha256: string } {
  const token = randomBytes(32).toString('base64url')
  return { token, tokenSha256: hashApprovalToken(token) }
}

export function hashApprovalToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

/** Rejects anything that cannot be a minted token before any lookup. */
export function isWellFormedApprovalToken(token: unknown): token is string {
  return typeof token === 'string' && TOKEN_PATTERN.test(token)
}

// #endregion

// #region Link state

export type ApprovalRequestStatus =
  | 'OPEN'
  | 'APPROVED'
  | 'ACTIVE'
  | 'SUPERSEDED'
  | 'REVOKED'

export type ApprovalLinkState =
  /** Waiting for a recipient; this link can approve or decline. */
  | 'AWAITING_APPROVAL'
  /** Nobody approved within the grant window; the link can still decline. */
  | 'GRANT_EXPIRED'
  /** A newer request replaced this one before anyone approved it. */
  | 'SUPERSEDED'
  /** A recipient approved; a Klicker admin has not yet. */
  | 'AWAITING_ADMIN'
  /** Approved by a recipient and an admin; recordings are processed. */
  | 'ACTIVE'
  /** The semester the approval covered is over. */
  | 'ENDED'
  | 'REVOKED'

export interface ApprovalLinkCapabilities {
  state: ApprovalLinkState
  canApprove: boolean
  canRevoke: boolean
}

/**
 * What a recipient's link may do at `now`. Granting is limited to the grant
 * window of an open request. Revoking stays possible for as long as the
 * request is not revoked or superseded, including after the grant window and
 * after the semester: recordings ingested under an approval stay until that
 * approval is revoked or they are removed otherwise.
 */
export function evaluateApprovalLink(
  request: {
    status: ApprovalRequestStatus
    grantExpiresAt: Date
    validUntil: Date | null
  },
  now: Date
): ApprovalLinkCapabilities {
  switch (request.status) {
    case 'OPEN': {
      const withinWindow = now.getTime() < request.grantExpiresAt.getTime()
      return {
        state: withinWindow ? 'AWAITING_APPROVAL' : 'GRANT_EXPIRED',
        canApprove: withinWindow,
        canRevoke: true,
      }
    }
    case 'APPROVED':
      return { state: 'AWAITING_ADMIN', canApprove: false, canRevoke: true }
    case 'ACTIVE': {
      const ended =
        request.validUntil !== null &&
        now.getTime() >= request.validUntil.getTime()
      return {
        state: ended ? 'ENDED' : 'ACTIVE',
        canApprove: false,
        canRevoke: true,
      }
    }
    case 'SUPERSEDED':
      return { state: 'SUPERSEDED', canApprove: false, canRevoke: false }
    case 'REVOKED':
      return { state: 'REVOKED', canApprove: false, canRevoke: false }
  }
}

export function grantExpiryFor(sentAt: Date): Date {
  return new Date(sentAt.getTime() + APPROVAL_GRANT_WINDOW_DAYS * DAY_MS)
}

/** Whether the gateway may act for a source at `now`. */
export function isVideoSourceApprovedAt(
  source: {
    status: string
    activeRequestId: string | null
    validUntil: Date | null
  },
  now: Date
): boolean {
  return (
    source.status === 'APPROVED' &&
    source.activeRequestId !== null &&
    source.validUntil !== null &&
    now.getTime() < source.validUntil.getTime()
  )
}

// #endregion

// #region Recipients and identity

export interface ApprovalRecipientDraft {
  name: string
  email: string
  roles: string[]
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

/**
 * Whether a signed-in account is the person the link was sent to. edu-ID
 * accounts often carry a private address while the directory lists the
 * institutional one, so a mismatch is recorded and shown to the admin
 * rather than blocking the decision.
 */
export function identityMatchesRecipient(
  recipientEmail: string,
  accountEmails: Array<string | null | undefined>
): boolean {
  const target = normalizeEmail(recipientEmail)
  return accountEmails.some(
    (email) => typeof email === 'string' && normalizeEmail(email) === target
  )
}

// #endregion

// #region Consent

export const VIDEO_APPROVAL_CONSENT_VERSION = '2026-11-v1'

/**
 * Shown on the approval page; every decision records its version. Changing the
 * wording requires a new version. Pending legal review (design doc, open
 * question on consent text and languages).
 */
export const VIDEO_APPROVAL_CONSENT_TEXT = [
  'I agree that KlickerUZH processes the edited recordings published in the channel shown above for the semester shown above, so that the course chatbot can answer questions about the lectures.',
  'KlickerUZH takes the slide video and the captions Kaltura created. It does not process the audio track or the camera stream. Frames and captions are analysed by an AI model hosted in the EU. Full videos and transcripts are deleted after processing; the chatbot keeps text excerpts with timestamps.',
  'I can exclude single recordings with the MediaSpace tag ai-skip or on this page. I can revoke this approval at any time with the link from the email, also after it expired; KlickerUZH then stops processing and removes everything it created from these recordings.',
].join('\n\n')

// #endregion

// #region Email

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function formatApprovalDate(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Zurich',
  }).format(date)
}

// #endregion
