import { randomUUID } from 'node:crypto'
import { ViteMCP } from '@vitemcp/server'
import { z } from 'zod'
import { writeAuditLog } from './auditLog.js'
import {
  type AccessTokenKeys,
  bearerTokenFromHeaders,
  createAccessTokenVerifier,
  isAccessTokenFormat,
  LecturerMcpAuthError,
  type LecturerMcpSession,
  verifyLecturerSession,
} from './auth.js'
import {
  getLecturerCapabilities,
  type LecturerMcpCapabilities,
} from './capabilities.js'
import type { RuntimeSettings } from './config.js'
import {
  activityGetSchema,
  type CourseContentService,
  courseActivitiesSchema,
} from './courseContent.js'
import { signLecturerJwt } from './jwt.js'
import {
  insufficientScopeResponse,
  protectedResourceMetadata,
} from './oauthResource.js'
import {
  createRequestLimiter,
  type RequestLimits,
  refuseBatch,
} from './rateLimits.js'
import {
  choicesDraftSchema,
  courseGetSchema,
  courseListSchema,
  elementCreateDraftProposalSchema,
  elementGetSchema,
  elementSearchSchema,
  feedbackDraftSchema,
  type LecturerReadService,
  questionDraftSchema,
} from './service.js'
import {
  LECTURER_MCP_TOOL_NAMES,
  type LecturerMcpToolName,
  toolDefinition,
} from './toolPolicy.js'
import { runLecturerTool } from './toolRunner.js'

export {
  getLecturerCapabilities,
  LECTURER_MCP_TOOL_NAMES,
  type LecturerMcpCapabilities,
  type LecturerMcpToolName,
}

async function signProposalToken(
  settings: RuntimeSettings,
  session: LecturerMcpSession,
  proposal: {
    kind: string
    payload: unknown
    summary?: string
  }
) {
  return signLecturerJwt(
    {
      jti: randomUUID(),
      kind: proposal.kind,
      payload: proposal.payload,
      purpose: 'manage-assistant-proposal',
      summary: proposal.summary,
      sub: session.userId,
    },
    settings.jwtSecret,
    {
      expiresIn: '15m',
      issuer: settings.jwtIssuer,
    }
  )
}

export function createLecturerMcpServer(
  settings: RuntimeSettings,
  service: LecturerReadService & CourseContentService,
  options: {
    accessTokenKeys?: AccessTokenKeys
    /** Refuses every token that the authorization server did not issue. */
    accessTokensOnly?: boolean
    /** Limits on requests with an access token; absent means none. */
    requestLimits?: RequestLimits
  } = {}
): ViteMCP<LecturerMcpSession> {
  const { oauth } = settings
  const verifyAccessToken = oauth
    ? createAccessTokenVerifier(oauth, options.accessTokenKeys)
    : null
  const limitRequest = options.requestLimits
    ? createRequestLimiter(options.requestLimits)
    : null

  const server = new ViteMCP<LecturerMcpSession>({
    // A nullish result is how the server is told authentication failed; it
    // then answers with 401 and a WWW-Authenticate header that points OAuth
    // clients at the protected-resource metadata. A thrown Response is sent
    // as it is. Letting any other error escape would be answered as a 500.
    authenticate: async (request: Request) => {
      const token = bearerTokenFromHeaders(request.headers)
      if (!token) return null

      try {
        // ES256 tokens come from the Klicker authorization server; the
        // Manage assistant still sends its own HS256 token.
        if (verifyAccessToken && oauth && isAccessTokenFormat(token)) {
          const session = await verifyAccessToken(token)
          const limited = limitRequest?.(session)
          if (limited) {
            writeAuditLog(session, {
              event: 'mcp_request_refused',
              outcome: 'error',
              errorCode: 'RATE_LIMITED',
            })
            throw limited
          }
          const batch = limitRequest ? await refuseBatch(request) : null
          if (batch) {
            writeAuditLog(session, {
              event: 'mcp_request_refused',
              outcome: 'error',
              errorCode: 'BATCH',
            })
            throw batch
          }
          const stepUp = await insufficientScopeResponse(
            request,
            session,
            oauth
          )
          if (stepUp) {
            writeAuditLog(session, {
              event: 'mcp_request_refused',
              outcome: 'error',
              errorCode: 'INSUFFICIENT_SCOPE',
            })
            throw stepUp
          }
          return session
        }
        if (options.accessTokensOnly) return null
        return await verifyLecturerSession(token, settings)
      } catch (error) {
        if (error instanceof LecturerMcpAuthError) return null
        throw error
      }
    },
    health: {
      enabled: true,
      message: 'healthy',
      path: '/healthz',
      status: 200,
    },
    name: 'KlickerUZH Lecturer MCP',
    ...(oauth
      ? { oauth: { protectedResource: protectedResourceMetadata(oauth) } }
      : {}),
    version: '0.1.0',
  })

  server.addTool({
    ...toolDefinition(
      'klicker_lecturer_capabilities',
      'Lecturer MCP Capabilities'
    ),
    description:
      'Return the current lecturer MCP service capabilities. This scaffold tool does not access Klicker data.',
    execute: (_args, context) =>
      runLecturerTool({
        execute: () => getLecturerCapabilities(settings),
        session: context.auth,
        toolName: 'klicker_lecturer_capabilities',
      }),
    parameters: z.object({}),
    timeoutMs: 5_000,
  })

  server.addTool({
    ...toolDefinition('klicker_lecturer_course_list', 'List Lecturer Courses'),
    description:
      'List courses readable by the authenticated lecturer. Returns compact metadata only and never includes PIN codes.',
    execute: (args, context) =>
      runLecturerTool({
        execute: (session) => service.listCourses(args, session),
        session: context.auth,
        toolName: 'klicker_lecturer_course_list',
      }),
    parameters: courseListSchema,
    timeoutMs: 10_000,
  })

  server.addTool({
    ...toolDefinition('klicker_lecturer_course_get', 'Get Lecturer Course'),
    description:
      'Get compact metadata and activity counts for a course readable by the authenticated lecturer.',
    execute: (args, context) =>
      runLecturerTool({
        execute: (session) => service.getCourse(args, session),
        session: context.auth,
        toolName: 'klicker_lecturer_course_get',
      }),
    parameters: courseGetSchema,
    timeoutMs: 10_000,
  })

  server.addTool({
    ...toolDefinition(
      'klicker_lecturer_course_activities',
      'List Course Activities'
    ),
    description:
      'List the live quizzes, practice quizzes, microlearnings and group activities of a course readable by the authenticated lecturer, newest first. outdatedQuestionCount says how many questions of an activity are copies of an older version than the one in the question pool.',
    execute: (args, context) =>
      runLecturerTool({
        execute: (session) => service.listCourseActivities(args, session),
        session: context.auth,
        toolName: 'klicker_lecturer_course_activities',
      }),
    parameters: courseActivitiesSchema,
    timeoutMs: 10_000,
  })

  server.addTool({
    ...toolDefinition('klicker_lecturer_activity_get', 'Get Course Activity'),
    description:
      'Get one activity and the copies of questions it holds, which is what participants see. copyState OUTDATED means the question pool has a newer version, and changedFields names what differs (null if the lecturer cannot read the question in the pool; options are not compared for selection and case study questions). Read the current version with klicker_lecturer_element_get.',
    execute: (args, context) =>
      runLecturerTool({
        execute: (session) => service.getActivity(args, session),
        session: context.auth,
        toolName: 'klicker_lecturer_activity_get',
      }),
    parameters: activityGetSchema,
    timeoutMs: 10_000,
  })

  server.addTool({
    ...toolDefinition(
      'klicker_lecturer_element_search',
      'Search Lecturer Elements'
    ),
    description:
      'Search question elements readable by the authenticated lecturer. Results are capped and include plain-text snippets only.',
    execute: (args, context) =>
      runLecturerTool({
        execute: (session) => service.searchElements(args, session),
        session: context.auth,
        toolName: 'klicker_lecturer_element_search',
      }),
    parameters: elementSearchSchema,
    timeoutMs: 10_000,
  })

  server.addTool({
    ...toolDefinition('klicker_lecturer_element_get', 'Get Lecturer Element'),
    description:
      'Get one question element readable by the authenticated lecturer. Text fields and options are capped.',
    execute: (args, context) =>
      runLecturerTool({
        execute: (session) => service.getElement(args, session),
        session: context.auth,
        toolName: 'klicker_lecturer_element_get',
      }),
    parameters: elementGetSchema,
    timeoutMs: 10_000,
  })

  server.addTool({
    ...toolDefinition(
      'klicker_lecturer_question_draft',
      'Draft Lecturer Question'
    ),
    description:
      'Create a validated draft-only question payload for SC, MC, or FREE_TEXT questions. This never persists data. If courseId is provided, the course must be readable by the authenticated lecturer.',
    execute: (args, context) =>
      runLecturerTool({
        execute: (session) => service.createQuestionDraft(args, session),
        session: context.auth,
        toolName: 'klicker_lecturer_question_draft',
      }),
    parameters: questionDraftSchema,
    timeoutMs: 10_000,
  })

  server.addTool({
    ...toolDefinition(
      'klicker_lecturer_choices_draft',
      'Draft Lecturer Choices'
    ),
    description:
      'Create validated draft-only choice scaffolding for a question. This never persists data.',
    execute: (args, context) =>
      runLecturerTool({
        execute: (session) => service.createChoicesDraft(args, session),
        session: context.auth,
        toolName: 'klicker_lecturer_choices_draft',
      }),
    parameters: choicesDraftSchema,
    timeoutMs: 5_000,
  })

  server.addTool({
    ...toolDefinition(
      'klicker_lecturer_feedback_draft',
      'Draft Lecturer Feedback'
    ),
    description:
      'Create validated draft-only answer feedback scaffolding for a question and its choices. This never persists data.',
    execute: (args, context) =>
      runLecturerTool({
        execute: (session) => service.createFeedbackDraft(args, session),
        session: context.auth,
        toolName: 'klicker_lecturer_feedback_draft',
      }),
    parameters: feedbackDraftSchema,
    timeoutMs: 5_000,
  })

  server.addTool({
    ...toolDefinition(
      'klicker_lecturer_element_create_draft_proposal',
      'Propose Draft Question Creation'
    ),
    description:
      'Create a signed proposal for a DRAFT SC, MC, or FREE_TEXT question. This does not persist data; the lecturer must explicitly confirm the proposal in the Manage assistant UI.',
    execute: (args, context) =>
      runLecturerTool({
        execute: async (session) => {
          const proposal = service.createElementDraftProposal(args, session)
          return {
            ...proposal,
            proposalToken: await signProposalToken(settings, session, proposal),
          }
        },
        session: context.auth,
        toolName: 'klicker_lecturer_element_create_draft_proposal',
      }),
    parameters: elementCreateDraftProposalSchema,
    timeoutMs: 10_000,
  })

  return server
}
