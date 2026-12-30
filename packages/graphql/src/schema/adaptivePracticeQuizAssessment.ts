import { createAdaptivePracticeQuizAssessmentSchema } from '@klicker-uzh/adaptive-server/schema/adaptivePracticeQuizAssessment'
import builder from '../builder.js'

export const {
  AdaptivePracticeQuizAssessmentResultsRef,
  AdaptivePracticeQuizCourseAssessmentQuizRef,
  AdaptivePracticeQuizCourseAssessmentStudentQuizRef,
} = createAdaptivePracticeQuizAssessmentSchema(builder)
