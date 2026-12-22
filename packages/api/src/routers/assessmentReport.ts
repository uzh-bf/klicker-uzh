import {
  getCourseAssessmentReportRecordCount,
  getCourseAssessmentReportRecords,
  revokeAssessmentReport,
} from '@klicker-uzh/graphql/dist/services.js'
import { CredentialStatus } from '@klicker-uzh/prisma/client'
import { z } from 'zod'
import { router, userFullAccessProcedure } from '../trpc.js'

type ServiceRecord = Awaited<ReturnType<typeof revokeAssessmentReport>>

// Explicit projection: a column added to the service's select must not reach
// clients by accident.
function toRecord(record: ServiceRecord) {
  return {
    id: record.id,
    subjectEmail: record.subjectEmail,
    status: record.status,
    issuedAt: record.issuedAt,
    revokedAt: record.revokedAt,
    supersededAt: record.supersededAt,
    verificationToken: record.token,
  }
}

// Course ADMIN permission is enforced inside the services.
export const assessmentReportRouter = router({
  list: userFullAccessProcedure
    .input(
      z.object({
        courseId: z.string(),
        statusFilter: z.array(z.enum(CredentialStatus)).optional(),
        searchString: z.string().optional(),
        numEntries: z.number().int().min(1).max(100).optional(),
        offset: z.number().int().min(0).optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      const page = await getCourseAssessmentReportRecords(input, ctx)
      return {
        totalCount: page.totalCount,
        records: page.records.map(toRecord),
      }
    }),

  count: userFullAccessProcedure
    .input(z.object({ courseId: z.string() }))
    .query(({ ctx, input }) =>
      getCourseAssessmentReportRecordCount(input, ctx)
    ),

  revoke: userFullAccessProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) =>
      toRecord(await revokeAssessmentReport(input, ctx))
    ),
})
