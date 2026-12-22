// Transport-neutral entry point for `@klicker-uzh/api`. tRPC procedures call
// these services directly, so business rules and object-level permission checks
// keep a single implementation while both APIs are served.
export type { Context, ContextWithUser } from './lib/context.js'
export {
  getCourseAssessmentReportRecordCount,
  getCourseAssessmentReportRecords,
  revokeAssessmentReport,
} from './services/verification.js'
