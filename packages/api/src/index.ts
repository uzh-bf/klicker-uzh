import type { inferRouterOutputs } from '@trpc/server'
import { assessmentReportRouter } from './routers/assessmentReport.js'
import { router } from './trpc.js'

export const appRouter = router({
  assessmentReport: assessmentReportRouter,
})

export type AppRouter = typeof appRouter
export type RouterOutputs = inferRouterOutputs<AppRouter>
