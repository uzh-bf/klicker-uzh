import type { EventEmitter } from 'node:events'
import type { Hatchet } from '@hatchet-dev/typescript-sdk'
import type {
  AiBetaDecision,
  FeatureFlagAttributes,
  FeatureFlagKey,
} from '@klicker-uzh/feature-flags'
import type {
  PrismaClient,
  UserLoginScope,
  UserRole,
} from '@klicker-uzh/prisma/client'
import type { PreparedHatchetTasks } from '@klicker-uzh/types'
import type { ActivityTeamMemberIdentity } from '@klicker-uzh/util'
import type { Request, Response } from 'express'
import type { PubSub } from 'graphql-yoga'
import type { Redis } from 'ioredis'
import type { QuestionGenerationRuntime } from '../services/questionGenerationRuntime.js'

interface BaseContext {
  req: Request & {
    locals: {
      user?: any
      activityTeamMember?: ActivityTeamMemberIdentity | null
    }
  }
  res: Response
}

export interface FeatureFlagEvaluator {
  isEnabled(key: FeatureFlagKey, attributes: FeatureFlagAttributes): boolean
  getAiBetaDecision(attributes: FeatureFlagAttributes): AiBetaDecision
  refresh(): Promise<void>
}

export interface Context extends BaseContext {
  prisma: PrismaClient
  redisExec: Redis
  redisAssessmentExec: Redis
  pubSub: PubSub<any>
  emitter: EventEmitter
  user?: {
    sub: string
    role: UserRole
    scope: UserLoginScope
    catalystInstitutional: boolean
    catalystIndividual: boolean
    // affiliations?: string[]
  }
  // Anonymous seat in an escape-room team, verified from its own cookie. The
  // activityTeamMember auth scope checks that the team still exists.
  activityTeamMember?: ActivityTeamMemberIdentity | null
  // hatchet client to access / modify existing hatchet tasks
  hatchet: Hatchet
  // available hatchet tasks
  tasks: PreparedHatchetTasks
  // request-local evaluations on a process-level, multi-user client
  featureFlags?: FeatureFlagEvaluator
  // Catalyst adapter for generated Klicker elements and immutable artifacts.
  elementGenerationRuntime?: QuestionGenerationRuntime
  betaPreference?: {
    userId: string
    value: Promise<boolean | null>
  }
}

export interface ContextWithUser extends Context {
  user: {
    sub: string
    role: UserRole
    scope: UserLoginScope
    catalystInstitutional: boolean
    catalystIndividual: boolean
    // affiliations?: string[]
  }
}

export interface ContextWithActivityTeamMember extends Context {
  activityTeamMember: ActivityTeamMemberIdentity
}

export type PrismaTransactionContextWithUser = Omit<
  ContextWithUser,
  'prisma'
> & {
  prisma: Omit<
    PrismaClient,
    '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'
  >
}

function enhanceContext(args = {}) {
  return ({ req }: BaseContext) => ({
    ...args,
    user: req?.locals?.user,
    activityTeamMember: req?.locals?.activityTeamMember,
  })
}

export default enhanceContext
