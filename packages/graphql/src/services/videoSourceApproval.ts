// Lecturer approval of lecture video sources: an admin requests approval for
// one source and period, every listed directory contact gets a personal
// link, one recipient approves through it (edu-ID sign-in), and an admin gives
// final approval. The same link can revoke the approval for as long as it
// exists. The decisions table records every approval and revocation.

import { createHash, timingSafeEqual } from 'node:crypto'
import type * as DB from '@klicker-uzh/prisma/client'
import { GraphQLError } from 'graphql'
import type { ContextWithUser } from '../lib/context.js'
import { isFeatureFlagEnabled } from '../lib/featureFlags.js'
import {
  CourseSourcesError,
  type CourseSourcesProvider,
  courseSourcesConfigured,
  createCourseSourcesClient,
} from './courseSources.js'
import * as EmailService from './email.js'
import {
  type ApprovalLinkCapabilities,
  type ApprovalRecipientDraft,
  escapeHtml,
  evaluateApprovalLink,
  formatApprovalDate,
  grantExpiryFor,
  hashApprovalToken,
  identityMatchesRecipient,
  isVideoSourceApprovedAt,
  isWellFormedApprovalToken,
  mintApprovalToken,
  normalizeEmail,
  VIDEO_APPROVAL_CONSENT_TEXT,
} from './videoSourceApprovalCore.js'

type Tx = Omit<
  DB.PrismaClient,
  '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'
>

function eduIdProviderId() {
  return process.env.NEXT_PUBLIC_EDUID_ID || 'eduid'
}

// Local and test stacks sign in with delegated logins, which have no edu-ID.
function requiresEduId() {
  return process.env.VIDEO_APPROVAL_ALLOW_NON_EDUID !== 'true'
}

function manageUrl() {
  const url = process.env.NEXT_PUBLIC_MANAGE_URL
  if (!url) throw new GraphQLError('NEXT_PUBLIC_MANAGE_URL is not configured')
  return url.replace(/\/$/, '')
}

export function approvalLinkUrl(token: string) {
  return `${manageUrl()}/video-approval?token=${encodeURIComponent(token)}`
}

function linkError() {
  // Same answer for unknown and malformed tokens: nothing about which
  // courses exist leaks to someone guessing links.
  return new GraphQLError('This approval link is not valid.', {
    extensions: { code: 'VIDEO_APPROVAL_LINK_INVALID' },
  })
}

async function loadActor(ctx: ContextWithUser) {
  const user = await ctx.prisma.user.findUnique({
    where: { id: ctx.user.sub },
    select: {
      id: true,
      email: true,
      name: true,
      shortname: true,
      accounts: {
        where: { provider: eduIdProviderId() },
        select: { providerAccountId: true },
      },
    },
  })
  if (!user) throw new GraphQLError('User not found')
  return {
    id: user.id,
    email: user.email,
    displayName: user.name?.trim() || user.shortname,
    eduIdSubject: user.accounts[0]?.providerAccountId ?? null,
  }
}

// #region Admin: sources and requests

/** The configured provider, or null when admins enter the details by hand. */
function defaultProvider(): CourseSourcesProvider | null {
  return courseSourcesConfigured() ? createCourseSourcesClient() : null
}

function assertHttpUrl(value: string, label: string) {
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    throw new GraphQLError(`The ${label} is not a valid link`)
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new GraphQLError(`The ${label} is not a valid link`)
  }
}

/**
 * Whether this lecturer may submit lecture video sources: the per-lecturer
 * `lecture-video-sources` GrowthBook flag, failing closed.
 */
export function videoSourceSubmissionEnabled(ctx: ContextWithUser) {
  return isFeatureFlagEnabled(ctx, 'lecture-video-sources')
}

const SOURCE_INCLUDE = {
  requests: {
    orderBy: { createdAt: 'desc' as const },
    include: {
      recipients: { orderBy: { createdAt: 'asc' as const } },
      decisions: { orderBy: { createdAt: 'asc' as const } },
    },
  },
} satisfies DB.Prisma.KBVideoSourceInclude

/**
 * A KB owner adds the recordings link (OLAT node or MediaSpace channel, as
 * the provider understands it) and the course directory link. Nothing is
 * looked up in Kaltura and nobody is emailed until an admin has verified
 * that the two links belong together.
 */
export async function submitVideoSource(
  args: { kbId: string; name: string; sourceUrl: string; directoryUrl: string },
  ctx: ContextWithUser,
  deps: { provider?: CourseSourcesProvider | null } = {}
) {
  if (!(await videoSourceSubmissionEnabled(ctx))) {
    throw new GraphQLError('Lecture video sources are not available yet', {
      extensions: { code: 'VIDEO_SOURCES_DISABLED' },
    })
  }
  const name = args.name.trim()
  if (!name) throw new GraphQLError('Give the source a name')
  assertHttpUrl(args.sourceUrl, 'recordings link')
  assertHttpUrl(args.directoryUrl, 'course directory link')

  const kb = await ctx.prisma.kB.findFirst({
    where: { id: args.kbId, ownerId: ctx.user.sub, deletedAt: null },
    select: { id: true },
  })
  if (!kb) throw new GraphQLError('KB not found')

  // The provider rejects links it does not know with a message written for
  // the person who entered them.
  const provider =
    deps.provider === undefined ? defaultProvider() : deps.provider
  const link = provider
    ? await provider.sourceLink({ sourceUrl: args.sourceUrl.trim() })
    : { kind: 'MANUAL', externalRef: '' }

  return ctx.prisma.kBVideoSource.create({
    data: {
      kbId: kb.id,
      name,
      sourceKind: link.kind,
      externalRef: link.externalRef || null,
      sourceUrl: args.sourceUrl.trim(),
      directoryUrl: args.directoryUrl.trim(),
      createdById: ctx.user.sub,
    },
    include: SOURCE_INCLUDE,
  })
}

/** The sources of one of the caller's knowledge bases. */
export async function getKbVideoSources(
  { kbId }: { kbId: string },
  ctx: ContextWithUser
) {
  return ctx.prisma.kBVideoSource.findMany({
    where: { kbId, kb: { ownerId: ctx.user.sub, deletedAt: null } },
    orderBy: { createdAt: 'desc' },
    include: SOURCE_INCLUDE,
  })
}

/** Admin review list: sources waiting for verification first. */
export async function getVideoSourcesForReview(
  { statuses }: { statuses?: DB.KBVideoSourceStatus[] | null },
  ctx: ContextWithUser
) {
  const sources = await ctx.prisma.kBVideoSource.findMany({
    where: statuses?.length ? { status: { in: statuses } } : {},
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: {
      ...SOURCE_INCLUDE,
      kb: { select: { name: true, owner: { select: { email: true } } } },
    },
  })
  const rank = (s: DB.KBVideoSourceStatus) =>
    s === 'SUBMITTED' ? 0 : s === 'AWAITING_ADMIN' ? 1 : 2
  return sources.sort((a, b) => rank(a.status) - rank(b.status))
}

/**
 * An admin confirms that the recordings link and the course directory link
 * belong together, picks the Kaltura category and the processing settings,
 * and sends the approval request in the same step.
 */
export async function verifyVideoSource(
  args: {
    sourceId: string
    kalturaCategoryId: string
    cutMode: DB.KBVideoCutMode
    namePattern?: string | null
    captionLanguage: string
    period?: string | null
    manual?: ManualDirectoryInput | null
    additionalRecipients?: Array<{ name: string; email: string }> | null
    excludedEmails?: string[] | null
  },
  ctx: ContextWithUser,
  deps: { provider?: CourseSourcesProvider | null; now?: () => Date } = {}
) {
  if (args.cutMode === 'EDITED' && !args.namePattern?.trim()) {
    throw new GraphQLError('Cut mode EDITED requires a name pattern')
  }
  if (args.namePattern) {
    try {
      new RegExp(args.namePattern)
    } catch {
      throw new GraphQLError('The name pattern is not a valid expression')
    }
  }
  const kalturaCategoryId = args.kalturaCategoryId.trim()
  if (!/^\d+$/.test(kalturaCategoryId)) {
    throw new GraphQLError('The Kaltura category id must be numeric')
  }
  if (!args.captionLanguage.trim()) {
    throw new GraphQLError('Enter the caption language')
  }

  const source = await ctx.prisma.kBVideoSource.findUnique({
    where: { id: args.sourceId },
  })
  if (!source) throw new GraphQLError('Video source not found')
  if (source.status !== 'SUBMITTED') {
    throw new GraphQLError('Only a submitted source can be verified')
  }
  await ctx.prisma.kBVideoSource.update({
    where: { id: source.id },
    data: {
      kalturaCategoryId,
      cutMode: args.cutMode,
      namePattern: args.namePattern?.trim() || null,
      captionLanguage: args.captionLanguage.trim(),
      reviewedById: ctx.user.sub,
      reviewedAt: new Date(),
    },
  })

  // The source stays SUBMITTED until the request is sent, so a failure here
  // (directory unavailable, nobody to ask) can simply be retried.
  return requestVideoSourceApproval(
    {
      sourceId: args.sourceId,
      period: args.period,
      manual: args.manual,
      additionalRecipients: args.additionalRecipients,
      excludedEmails: args.excludedEmails,
    },
    ctx,
    deps
  )
}

/** An admin declines a submission whose links do not belong together. */
export async function rejectVideoSource(
  { sourceId, reason }: { sourceId: string; reason: string },
  ctx: ContextWithUser
) {
  if (!reason.trim()) throw new GraphQLError('Rejecting requires a reason')
  const updated = await ctx.prisma.kBVideoSource.updateMany({
    where: { id: sourceId, status: 'SUBMITTED' },
    data: {
      status: 'REJECTED',
      rejectionReason: reason.trim(),
      reviewedById: ctx.user.sub,
      reviewedAt: new Date(),
    },
  })
  if (updated.count !== 1) {
    throw new GraphQLError(
      'Only a submitted source can be rejected; revoke an approved one instead'
    )
  }
  return ctx.prisma.kBVideoSource.findUniqueOrThrow({
    where: { id: sourceId },
    include: SOURCE_INCLUDE,
  })
}

export function videoSourceProviderConfigured() {
  return courseSourcesConfigured()
}

/**
 * Everything an admin needs to verify a source from its two links, as the
 * provider resolves it: the link kind, the course directory entry (title,
 * period, who will be asked to approve) and the proposed recording
 * collections. Each half reports its own error so one outage does not hide
 * the other. The provider looks up the recording platform through the
 * Kaltura gateway, which audits each call with the admin passed as actor.
 */
export async function resolveVideoSource(
  args: { sourceUrl: string; directoryUrl: string; period?: string | null },
  ctx: ContextWithUser,
  deps: { provider?: CourseSourcesProvider | null } = {}
) {
  const provider =
    deps.provider === undefined ? defaultProvider() : deps.provider
  if (!provider) {
    throw new CourseSourcesError(
      'No course sources provider is configured; enter the details by hand',
      'NOT_CONFIGURED',
      null
    )
  }
  const actor = await loadActor(ctx)
  const result = await provider.resolve({
    sourceUrl: args.sourceUrl.trim(),
    directoryUrl: args.directoryUrl.trim(),
    period: args.period?.trim() || null,
    actor: { userId: actor.id, email: actor.email },
  })
  return {
    sourceKind: result.source.kind,
    externalRef: result.source.externalRef || null,
    fixedCollectionId: result.source.fixedCollectionId,
    periodLabel: result.period.label,
    periodStart: result.period.start,
    periodEnd: result.period.end,
    directory: result.directory
      ? {
          canonicalUrl: result.directory.canonicalUrl,
          title: result.directory.title,
          shortName: result.directory.shortName,
          recipients: result.directory.recipients,
          withoutEmail: result.directory.withoutEmail,
          warnings: result.directory.warnings,
        }
      : null,
    directoryError: result.directoryError,
    collections: result.collections,
    collectionsError: result.collectionsError,
  }
}

/** What an admin enters when no provider is configured. */
export interface ManualDirectoryInput {
  courseTitle: string
  courseShortName?: string | null
  periodLabel: string
  periodEnd: Date
}

export async function requestVideoSourceApproval(
  args: {
    sourceId: string
    // Provider period label; the provider picks the current one when omitted.
    period?: string | null
    // Required without a provider; ignored with one.
    manual?: ManualDirectoryInput | null
    // Added on top of the directory contacts, e.g. a co-lecturer missing
    // there. Without a provider these are the only recipients.
    additionalRecipients?: Array<{ name: string; email: string }> | null
    excludedEmails?: string[] | null
  },
  ctx: ContextWithUser,
  deps: { provider?: CourseSourcesProvider | null; now?: () => Date } = {}
) {
  const now = deps.now?.() ?? new Date()
  const actor = await loadActor(ctx)
  const provider =
    deps.provider === undefined ? defaultProvider() : deps.provider

  const source = await ctx.prisma.kBVideoSource.findUnique({
    where: { id: args.sourceId },
    include: { kb: { include: { chatbots: { include: { chatbot: true } } } } },
  })
  if (!source) throw new GraphQLError('Video source not found')
  const kalturaCategoryId = source.kalturaCategoryId
  if (!kalturaCategoryId || source.status === 'REJECTED') {
    throw new GraphQLError('Verify the source before requesting approval')
  }

  let directory: {
    periodLabel: string
    periodEnd: Date
    courseTitle: string
    courseShortName: string
    recipients: ApprovalRecipientDraft[]
    withoutEmail: string[]
    warnings: string[]
  }
  if (provider) {
    const resolved = await provider.directory({
      directoryUrl: source.directoryUrl,
      period: args.period?.trim() || null,
    })
    directory = {
      periodLabel: resolved.period.label,
      periodEnd: resolved.period.end,
      courseTitle: resolved.directory.title,
      courseShortName: resolved.directory.shortName,
      recipients: resolved.directory.recipients,
      withoutEmail: resolved.directory.withoutEmail,
      warnings: resolved.directory.warnings,
    }
  } else {
    const manual = args.manual
    if (!manual?.courseTitle.trim() || !manual.periodLabel.trim()) {
      throw new GraphQLError(
        'Without a course sources provider, enter the course title, the period and its end'
      )
    }
    if (Number.isNaN(manual.periodEnd.getTime())) {
      throw new GraphQLError('The period end is not a valid date')
    }
    directory = {
      periodLabel: manual.periodLabel.trim(),
      periodEnd: manual.periodEnd,
      courseTitle: manual.courseTitle.trim(),
      courseShortName: manual.courseShortName?.trim() ?? '',
      recipients: [],
      withoutEmail: [],
      warnings: [],
    }
  }
  const { periodLabel, periodEnd } = directory
  if (periodEnd.getTime() <= now.getTime()) {
    throw new GraphQLError(`Period ${periodLabel} is already over`)
  }

  const excluded = new Set((args.excludedEmails ?? []).map(normalizeEmail))
  const directoryEmails = new Set(
    directory.recipients.map((r) => normalizeEmail(r.email))
  )
  const added = new Set<string>()
  const recipients = [
    ...directory.recipients.filter(
      (r) => !excluded.has(normalizeEmail(r.email))
    ),
    ...(args.additionalRecipients ?? [])
      .filter((r) => {
        const email = normalizeEmail(r.email)
        if (!email || directoryEmails.has(email) || added.has(email)) {
          return false
        }
        added.add(email)
        return true
      })
      .map((r) => ({
        name: r.name.trim(),
        email: r.email.trim(),
        roles: [] as string[],
      })),
  ]
  if (recipients.length === 0) {
    throw new GraphQLError(
      provider
        ? 'Nobody to ask: the course directory lists no contact with an email address'
        : 'Nobody to ask: add at least one recipient'
    )
  }
  const minted = recipients.map((recipient) => ({
    recipient,
    ...mintApprovalToken(),
  }))
  const grantExpiresAt = grantExpiryFor(now)

  const request = await ctx.prisma.$transaction(async (tx) => {
    const current = await tx.kBVideoApprovalRequest.findFirst({
      where: {
        sourceId: source.id,
        periodLabel,
        status: 'ACTIVE',
        validUntil: { gt: now },
      },
      select: { id: true },
    })
    if (current) {
      throw new GraphQLError(
        `This source is already approved for ${periodLabel}; revoke it first to ask again`
      )
    }

    const superseded = await tx.kBVideoApprovalRequest.findMany({
      where: { sourceId: source.id, status: { in: ['OPEN', 'APPROVED'] } },
      select: { id: true },
    })
    if (superseded.length > 0) {
      await tx.kBVideoApprovalRequest.updateMany({
        where: { id: { in: superseded.map((r) => r.id) } },
        data: { status: 'SUPERSEDED' },
      })
    }

    const created = await tx.kBVideoApprovalRequest.create({
      data: {
        sourceId: source.id,
        periodLabel,
        periodEnd,
        kalturaCategoryId,
        requestedById: actor.id,
        requestedByName: actor.displayName,
        requestedByEmail: actor.email,
        courseTitle: directory.courseTitle,
        courseShortName: directory.courseShortName,
        grantExpiresAt,
        recipients: {
          create: minted.map(({ recipient, tokenSha256 }) => ({
            name: recipient.name,
            email: recipient.email,
            roles: recipient.roles,
            tokenSha256,
          })),
        },
      },
      include: { recipients: true },
    })

    // An approved source keeps running on its active request until the new
    // one is approved; anything else now waits for this request.
    if (source.status !== 'APPROVED') {
      await tx.kBVideoSource.update({
        where: { id: source.id },
        data: { status: 'PENDING_APPROVAL' },
      })
    }
    return created
  })

  const chatbotNames = source.kb.chatbots.map((b) => b.chatbot.name)
  const sent: string[] = []
  for (const { recipient, token } of minted) {
    const ok = await sendApprovalRequestEmail({
      to: recipient.email,
      recipientName: recipient.name,
      requesterName: actor.displayName,
      requesterEmail: actor.email,
      courseTitle: directory.courseTitle,
      periodLabel,
      sourceName: source.name,
      chatbotNames,
      grantExpiresAt,
      link: approvalLinkUrl(token),
      ctx,
    })
    if (ok) sent.push(recipient.email)
  }

  return {
    requestId: request.id,
    periodLabel,
    periodEnd,
    grantExpiresAt,
    recipients: request.recipients.map((r) => ({
      name: r.name,
      email: r.email,
      roles: r.roles,
      sent: sent.includes(r.email),
    })),
    contactsWithoutEmail: directory.withoutEmail,
    warnings: directory.warnings,
  }
}

export async function adminApproveVideoSourceRequest(
  { requestId }: { requestId: string },
  ctx: ContextWithUser,
  deps: { now?: () => Date } = {}
) {
  const now = deps.now?.() ?? new Date()
  const actor = await loadActor(ctx)

  return ctx.prisma.$transaction(async (tx) => {
    const request = await tx.kBVideoApprovalRequest.findUnique({
      where: { id: requestId },
      include: { source: true },
    })
    if (!request) throw new GraphQLError('Approval request not found')
    if (request.status !== 'APPROVED') {
      throw new GraphQLError(
        'Only a request a recipient has approved can get final approval'
      )
    }
    if (request.kalturaCategoryId !== request.source.kalturaCategoryId) {
      throw new GraphQLError(
        'The source category changed after the request; request approval again'
      )
    }
    const validUntil = request.periodEnd
    if (validUntil.getTime() <= now.getTime()) {
      throw new GraphQLError(`Period ${request.periodLabel} is already over`)
    }

    const updated = await tx.kBVideoApprovalRequest.updateMany({
      where: { id: request.id, status: 'APPROVED' },
      data: { status: 'ACTIVE', validUntil },
    })
    if (updated.count !== 1) {
      throw new GraphQLError('The request changed meanwhile; reload')
    }
    await tx.kBVideoApprovalDecision.create({
      data: {
        requestId: request.id,
        kind: 'ADMIN_APPROVE',
        userId: actor.id,
        userEmail: actor.email,
      },
    })
    return tx.kBVideoSource.update({
      where: { id: request.sourceId },
      data: { status: 'APPROVED', activeRequestId: request.id, validUntil },
    })
  })
}

export async function adminRevokeVideoSource(
  { sourceId }: { sourceId: string },
  ctx: ContextWithUser
) {
  const actor = await loadActor(ctx)

  return ctx.prisma.$transaction(async (tx) => {
    const requests = await tx.kBVideoApprovalRequest.findMany({
      where: { sourceId, status: { in: ['OPEN', 'APPROVED', 'ACTIVE'] } },
      select: { id: true },
    })
    for (const request of requests) {
      await revokeRequestInTx(tx, {
        requestId: request.id,
        decision: {
          kind: 'ADMIN_REVOKE',
          recipientId: null,
          userId: actor.id,
          userEmail: actor.email,
        },
      })
    }
    return tx.kBVideoSource.update({
      where: { id: sourceId },
      data: { status: 'REVOKED' },
    })
  })
}

// #endregion

// #region Recipient link

const LINK_INCLUDE = {
  request: {
    include: {
      source: {
        include: {
          kb: { include: { chatbots: { include: { chatbot: true } } } },
        },
      },
      recipients: { select: { name: true, roles: true } },
      decisions: { orderBy: { createdAt: 'asc' as const } },
    },
  },
} satisfies DB.Prisma.KBVideoApprovalRecipientInclude

/**
 * Finds the recipient a link was sent to. A link from a superseded request
 * forwards to the same person's place in the newest request of the source, so
 * an old email can still revoke what that person approved later. It can never
 * approve: `canApprove` is false for forwarded links.
 */
async function resolveLink(token: unknown, ctx: ContextWithUser) {
  if (!isWellFormedApprovalToken(token)) throw linkError()
  const recipient = await ctx.prisma.kBVideoApprovalRecipient.findUnique({
    where: { tokenSha256: hashApprovalToken(token) },
    include: LINK_INCLUDE,
  })
  if (!recipient) throw linkError()
  if (recipient.request.status !== 'SUPERSEDED') {
    return { ...recipient, forwarded: false }
  }
  const newer = await ctx.prisma.kBVideoApprovalRecipient.findFirst({
    where: {
      email: { equals: recipient.email, mode: 'insensitive' },
      request: {
        sourceId: recipient.request.sourceId,
        createdAt: { gt: recipient.request.createdAt },
      },
    },
    orderBy: { request: { createdAt: 'desc' } },
    include: LINK_INCLUDE,
  })
  return newer
    ? { ...newer, forwarded: true }
    : { ...recipient, forwarded: false }
}

function linkCapabilities(
  recipient: Awaited<ReturnType<typeof resolveLink>>,
  now: Date
): ApprovalLinkCapabilities {
  const capabilities = evaluateApprovalLink(recipient.request, now)
  return recipient.forwarded
    ? { ...capabilities, canApprove: false }
    : capabilities
}

export interface VideoApprovalLinkView extends ApprovalLinkCapabilities {
  requestId: string
  periodLabel: string
  requestedAt: Date
  requestedByName: string
  requestedByEmail: string
  grantExpiresAt: Date
  validUntil: Date | null
  recipientName: string
  recipientEmail: string
  signedInEmail: string
  identityMatched: boolean
  eduIdSignedIn: boolean
  eduIdRequired: boolean
  courseTitle: string
  courseShortName: string
  directoryUrl: string
  responsibleNames: string[]
  sourceName: string
  sourceUrl: string
  kalturaCategoryId: string
  cutMode: DB.KBVideoCutMode | null
  chatbotNames: string[]
  consentText: string
  decidedByName: string | null
  decidedAt: Date | null
}

export async function getVideoApprovalLink(
  { token }: { token: string },
  ctx: ContextWithUser,
  deps: { now?: () => Date } = {}
): Promise<VideoApprovalLinkView> {
  const now = deps.now?.() ?? new Date()
  const recipient = await resolveLink(token, ctx)
  const actor = await loadActor(ctx)
  const { request } = recipient
  const recipientDecisions = request.decisions.filter(
    (d) => d.kind === 'APPROVE' || d.kind === 'REVOKE'
  )
  const lastRecipientDecision =
    recipientDecisions[recipientDecisions.length - 1]
  const decider = lastRecipientDecision?.recipientId
    ? await ctx.prisma.kBVideoApprovalRecipient.findUnique({
        where: { id: lastRecipientDecision.recipientId },
        select: { name: true },
      })
    : null

  return {
    ...linkCapabilities(recipient, now),
    requestId: request.id,
    periodLabel: request.periodLabel,
    requestedAt: request.createdAt,
    requestedByName: request.requestedByName,
    requestedByEmail: request.requestedByEmail,
    grantExpiresAt: request.grantExpiresAt,
    validUntil: request.validUntil,
    recipientName: recipient.name,
    recipientEmail: recipient.email,
    signedInEmail: actor.email,
    identityMatched: identityMatchesRecipient(recipient.email, [actor.email]),
    eduIdSignedIn: actor.eduIdSubject !== null,
    eduIdRequired: requiresEduId(),
    courseTitle: request.courseTitle,
    courseShortName: request.courseShortName,
    directoryUrl: request.source.directoryUrl,
    responsibleNames: request.recipients
      .filter((r) => r.roles.includes('RESPONSIBLE'))
      .map((r) => r.name),
    sourceName: request.source.name,
    sourceUrl: request.source.sourceUrl,
    kalturaCategoryId: request.kalturaCategoryId,
    cutMode: request.source.cutMode,
    chatbotNames: request.source.kb.chatbots.map((b) => b.chatbot.name),
    consentText: VIDEO_APPROVAL_CONSENT_TEXT,
    decidedByName: decider?.name ?? null,
    decidedAt: lastRecipientDecision?.createdAt ?? null,
  }
}

function assertEduId(actor: { eduIdSubject: string | null }) {
  if (requiresEduId() && !actor.eduIdSubject) {
    throw new GraphQLError('Sign in with edu-ID to decide on this request.', {
      extensions: { code: 'VIDEO_APPROVAL_EDUID_REQUIRED' },
    })
  }
}

export async function approveVideoSourceByLink(
  { token }: { token: string },
  ctx: ContextWithUser,
  deps: { now?: () => Date } = {}
) {
  const now = deps.now?.() ?? new Date()
  const recipient = await resolveLink(token, ctx)
  const actor = await loadActor(ctx)
  assertEduId(actor)

  const { request } = recipient
  if (!linkCapabilities(recipient, now).canApprove) {
    throw new GraphQLError('This link can no longer approve.', {
      extensions: { code: 'VIDEO_APPROVAL_GRANT_CLOSED' },
    })
  }

  await ctx.prisma.$transaction(async (tx) => {
    const updated = await tx.kBVideoApprovalRequest.updateMany({
      where: { id: request.id, status: 'OPEN', grantExpiresAt: { gt: now } },
      data: { status: 'APPROVED' },
    })
    if (updated.count !== 1) {
      throw new GraphQLError('This link can no longer approve.', {
        extensions: { code: 'VIDEO_APPROVAL_GRANT_CLOSED' },
      })
    }
    await tx.kBVideoApprovalDecision.create({
      data: {
        requestId: request.id,
        recipientId: recipient.id,
        kind: 'APPROVE',
        userId: actor.id,
        userEmail: actor.email,
      },
    })
    if (request.source.status !== 'APPROVED') {
      await tx.kBVideoSource.update({
        where: { id: request.sourceId },
        data: { status: 'AWAITING_ADMIN' },
      })
    }
  })

  // Tell the other recipients; their links can still revoke.
  const others = await ctx.prisma.kBVideoApprovalRecipient.findMany({
    where: { requestId: request.id, id: { not: recipient.id } },
  })
  for (const other of others) {
    await sendApprovalGrantedNotice({
      to: other.email,
      recipientName: other.name,
      approverName: recipient.name,
      courseTitle: request.courseTitle,
      periodLabel: request.periodLabel,
      sourceName: request.source.name,
      ctx,
    })
  }

  return getVideoApprovalLink({ token }, ctx, deps)
}

export async function revokeVideoSourceByLink(
  { token }: { token: string },
  ctx: ContextWithUser,
  deps: { now?: () => Date } = {}
) {
  const now = deps.now?.() ?? new Date()
  const recipient = await resolveLink(token, ctx)
  const actor = await loadActor(ctx)
  assertEduId(actor)

  const { request } = recipient
  if (!linkCapabilities(recipient, now).canRevoke) {
    throw new GraphQLError('There is nothing left to revoke with this link.')
  }

  await ctx.prisma.$transaction((tx) =>
    revokeRequestInTx(tx, {
      requestId: request.id,
      decision: {
        kind: 'REVOKE',
        recipientId: recipient.id,
        userId: actor.id,
        userEmail: actor.email,
      },
    })
  )

  return getVideoApprovalLink({ token }, ctx, deps)
}

/**
 * Revokes one request. If it is the one the source currently runs on (or the
 * one it waits for), the source stops at once: the gateway checks the source
 * before every Kaltura call. The source keeps activeRequestId, so the worker
 * can remove the recordings ingested under the revoked request.
 */
async function revokeRequestInTx(
  tx: Tx,
  {
    requestId,
    decision,
  }: {
    requestId: string
    decision: {
      kind: 'REVOKE' | 'ADMIN_REVOKE'
      recipientId: string | null
      userId: string
      userEmail: string
    }
  }
) {
  const request = await tx.kBVideoApprovalRequest.findUnique({
    where: { id: requestId },
    include: { source: true },
  })
  if (!request) throw new GraphQLError('Approval request not found')

  const updated = await tx.kBVideoApprovalRequest.updateMany({
    where: { id: requestId, status: { in: ['OPEN', 'APPROVED', 'ACTIVE'] } },
    data: { status: 'REVOKED' },
  })
  if (updated.count !== 1) {
    throw new GraphQLError('There is nothing left to revoke with this link.')
  }
  await tx.kBVideoApprovalDecision.create({
    data: { requestId, ...decision },
  })

  const sourceRunsOnRequest = request.source.activeRequestId === requestId
  const sourceWaitsForRequest =
    request.source.status === 'PENDING_APPROVAL' ||
    request.source.status === 'AWAITING_ADMIN'
  if (sourceRunsOnRequest || sourceWaitsForRequest) {
    await tx.kBVideoSource.update({
      where: { id: request.sourceId },
      data: { status: 'REVOKED' },
    })
  }
}

// #endregion

// #region Emails

async function sendApprovalRequestEmail(args: {
  to: string
  recipientName: string
  requesterName: string
  requesterEmail: string
  courseTitle: string
  periodLabel: string
  sourceName: string
  chatbotNames: string[]
  grantExpiresAt: Date
  link: string
  ctx: ContextWithUser
}) {
  const chatbots = args.chatbotNames.join(', ') || 'the course chatbot'
  const expires = formatApprovalDate(args.grantExpiresAt)
  const variables = {
    RECIPIENT_NAME: args.recipientName,
    REQUESTER_NAME: args.requesterName,
    REQUESTER_EMAIL: args.requesterEmail,
    COURSE: args.courseTitle,
    PERIOD: args.periodLabel,
    SOURCE: args.sourceName,
    CHATBOTS: chatbots,
    GRANT_EXPIRES: expires,
  }
  const html = await EmailService.hydrateTemplate(
    {
      templateName: 'VideoSourceApprovalRequested',
      variables: {
        ...Object.fromEntries(
          Object.entries(variables).map(([k, v]) => [k, escapeHtml(v)])
        ),
        LINK: escapeHtml(args.link),
      },
    },
    args.ctx.prisma
  )
  if (!html) return false

  return EmailService.sendEmail({
    to: args.to,
    replyTo: args.requesterEmail,
    subject: `Approval requested: lecture recordings of ${args.courseTitle} (${args.periodLabel}) for KlickerUZH`,
    text: [
      `Dear ${args.recipientName}`,
      `${args.requesterName} (${args.requesterEmail}) asks you to approve that KlickerUZH processes the edited lecture recordings of ${args.courseTitle} in ${args.periodLabel} (${args.sourceName}) for ${chatbots}.`,
      `Review and decide here (sign in with edu-ID): ${args.link}`,
      `The link can approve until ${expires}. It can revoke the approval at any time, also after that date.`,
    ].join('\n\n'),
    html,
  })
}

async function sendApprovalGrantedNotice(args: {
  to: string
  recipientName: string
  approverName: string
  courseTitle: string
  periodLabel: string
  sourceName: string
  ctx: ContextWithUser
}) {
  const variables = {
    RECIPIENT_NAME: args.recipientName,
    APPROVER_NAME: args.approverName,
    COURSE: args.courseTitle,
    PERIOD: args.periodLabel,
    SOURCE: args.sourceName,
  }
  const html = await EmailService.hydrateTemplate(
    {
      templateName: 'VideoSourceApprovalGranted',
      variables: Object.fromEntries(
        Object.entries(variables).map(([k, v]) => [k, escapeHtml(v)])
      ),
    },
    args.ctx.prisma
  )
  if (!html) return false
  return EmailService.sendEmail({
    to: args.to,
    subject: `Approved: lecture recordings of ${args.courseTitle} (${args.periodLabel}) for KlickerUZH`,
    text: [
      `Dear ${args.recipientName}`,
      `${args.approverName} approved that KlickerUZH processes the edited lecture recordings of ${args.courseTitle} in ${args.periodLabel} (${args.sourceName}).`,
      'You can still revoke this approval with the link from the original email.',
    ].join('\n\n'),
    html,
  })
}

// #endregion

// #region Gateway scope check

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function bearerMatches(authorization: string | undefined, secret: string) {
  const digest = (value: string) =>
    createHash('sha256').update(value, 'utf8').digest()
  return timingSafeEqual(
    digest(`Bearer ${secret}`),
    digest(authorization ?? '')
  )
}

export type VideoSourceScopeResult =
  | { statusCode: 400 | 401 | 503; body: { error: string } }
  | {
      statusCode: 200
      body: {
        source: null | {
          sourceId: string
          status: DB.KBVideoSourceStatus
          activeRequestId: string | null
          validUntil: string | null
          kalturaCategoryId: string | null
          cutMode: DB.KBVideoCutMode | null
          namePattern: string | null
          captionLanguage: string | null
          approved: boolean
        }
      }
    }

/**
 * Read-only scope check for the Kaltura gateway, the only Kaltura token
 * holder. It must call this before every Kaltura call for a source and act
 * only when `approved` holds (isVideoSourceApprovedAt). Answers from the
 * database without caching.
 */
export async function handleVideoSourceScope({
  prisma,
  body,
  authorization,
  env = process.env,
  now = () => new Date(),
}: {
  prisma: DB.PrismaClient
  body: unknown
  authorization?: string
  env?: NodeJS.ProcessEnv
  now?: () => Date
}): Promise<VideoSourceScopeResult> {
  const secret = env.VIDEO_SOURCE_SCOPE_TOKEN?.trim()
  if (!secret) {
    return { statusCode: 503, body: { error: 'Service unavailable' } }
  }
  if (!bearerMatches(authorization, secret)) {
    return { statusCode: 401, body: { error: 'Unauthorized' } }
  }
  const sourceId =
    body && typeof body === 'object'
      ? (body as Record<string, unknown>).sourceId
      : undefined
  if (typeof sourceId !== 'string' || !UUID_PATTERN.test(sourceId)) {
    return { statusCode: 400, body: { error: 'Invalid sourceId' } }
  }

  const source = await prisma.kBVideoSource.findUnique({
    where: { id: sourceId },
  })
  const approved = source ? isVideoSourceApprovedAt(source, now()) : false
  return {
    statusCode: 200 as const,
    body: {
      source: source
        ? {
            sourceId: source.id,
            status: source.status,
            activeRequestId: source.activeRequestId,
            validUntil: source.validUntil?.toISOString() ?? null,
            kalturaCategoryId: source.kalturaCategoryId,
            cutMode: source.cutMode,
            namePattern: source.namePattern,
            captionLanguage: source.captionLanguage,
            approved,
          }
        : null,
    },
  }
}

export type VideoSourceListResult =
  | { statusCode: 401 | 503; body: { error: string } }
  | {
      statusCode: 200
      body: {
        sources: Array<{
          sourceId: string
          kbId: string
          kbDeleted: boolean
          captionLanguage: string | null
          activeRequestId: string | null
          approved: boolean
          approvals: Array<{
            requestId: string
            status: DB.KBVideoApprovalRequestStatus
            validUntil: string
          }>
        }>
      }
    }

/**
 * Every source that was ever approved, for the worker that ingests and purges
 * recordings. `approvals` holds each request that ever became active, oldest
 * first. The worker purges by the status of these requests: the source status
 * is overwritten when a new request follows a revocation. Sources of a deleted
 * knowledge base stay listed so their recordings are purged too.
 */
export async function handleVideoSourceList({
  prisma,
  authorization,
  env = process.env,
  now = () => new Date(),
}: {
  prisma: DB.PrismaClient
  authorization?: string
  env?: NodeJS.ProcessEnv
  now?: () => Date
}): Promise<VideoSourceListResult> {
  const secret = env.VIDEO_SOURCE_SCOPE_TOKEN?.trim()
  if (!secret) {
    return { statusCode: 503, body: { error: 'Service unavailable' } }
  }
  if (!bearerMatches(authorization, secret)) {
    return { statusCode: 401, body: { error: 'Unauthorized' } }
  }

  // Only admin approval sets validUntil, and nothing clears it afterwards.
  const everActive = { validUntil: { not: null } }
  const sources = await prisma.kBVideoSource.findMany({
    where: { requests: { some: everActive } },
    orderBy: { id: 'asc' },
    include: {
      kb: { select: { deletedAt: true } },
      requests: {
        where: everActive,
        orderBy: { createdAt: 'asc' },
        select: { id: true, status: true, validUntil: true },
      },
    },
  })
  const checkedAt = now()
  return {
    statusCode: 200 as const,
    body: {
      sources: sources.map((source) => ({
        sourceId: source.id,
        kbId: source.kbId,
        kbDeleted: source.kb.deletedAt !== null,
        captionLanguage: source.captionLanguage,
        activeRequestId: source.activeRequestId,
        approved: isVideoSourceApprovedAt(source, checkedAt),
        approvals: source.requests.map((request) => ({
          requestId: request.id,
          status: request.status,
          validUntil: request.validUntil!.toISOString(),
        })),
      })),
    },
  }
}

// #endregion
