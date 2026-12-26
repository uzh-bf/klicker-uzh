import builder from '../builder.js'
import type {
  ICourseArtifact,
  ICourseArtifactHandIn,
  IParticipantCourseArtifact,
} from '../services/courseArtifacts.js'

export const UserArtifactRef = builder.objectRef<{
  id: string
  title: string
  version: number
  updatedAt: string
}>('UserArtifact')
export const UserArtifact = UserArtifactRef.implement({
  fields: (t) => ({
    id: t.exposeID('id'),
    title: t.exposeString('title'),
    version: t.exposeInt('version'),
    updatedAt: t.field({
      type: 'Date',
      resolve: (artifact) => new Date(artifact.updatedAt),
    }),
  }),
})

// a short-lived address that shows one version inside a frame
export const ArtifactViewRef = builder.objectRef<{ url: string }>(
  'ArtifactView'
)
export const ArtifactView = ArtifactViewRef.implement({
  fields: (t) => ({ url: t.exposeString('url') }),
})

export const CourseArtifactRef =
  builder.objectRef<ICourseArtifact>('CourseArtifact')
export const CourseArtifact = CourseArtifactRef.implement({
  fields: (t) => ({
    id: t.exposeID('id'),
    artifactId: t.exposeString('artifactId'),
    title: t.exposeString('title'),
    instructions: t.exposeString('instructions', { nullable: true }),
    isHandInEnabled: t.exposeBoolean('isHandInEnabled'),
    handInDeadline: t.expose('handInDeadline', {
      type: 'Date',
      nullable: true,
    }),
    withdrawnAt: t.expose('withdrawnAt', { type: 'Date', nullable: true }),
    numOfHandIns: t.exposeInt('numOfHandIns'),
  }),
})

export const CourseArtifactHandInRef = builder.objectRef<ICourseArtifactHandIn>(
  'CourseArtifactHandIn'
)
export const CourseArtifactHandIn = CourseArtifactHandInRef.implement({
  fields: (t) => ({
    id: t.exposeID('id'),
    username: t.string({ resolve: (handIn) => handIn.participant.username }),
    revisionId: t.exposeString('handedInRevisionId', { nullable: true }),
    version: t.exposeInt('handedInVersion', { nullable: true }),
    handedInAt: t.expose('handedInAt', { type: 'Date', nullable: true }),
    points: t.exposeFloat('points', { nullable: true }),
    feedback: t.exposeString('feedback', { nullable: true }),
    reviewedAt: t.expose('reviewedAt', { type: 'Date', nullable: true }),
  }),
})

export const ParticipantCourseArtifactRef =
  builder.objectRef<IParticipantCourseArtifact>('ParticipantCourseArtifact')
export const ParticipantCourseArtifact = ParticipantCourseArtifactRef.implement(
  {
    fields: (t) => ({
      id: t.exposeID('id'),
      courseId: t.exposeString('courseId'),
      title: t.exposeString('title'),
      instructions: t.exposeString('instructions', { nullable: true }),
      isHandInEnabled: t.exposeBoolean('isHandInEnabled'),
      isHandInOpen: t.exposeBoolean('isHandInOpen'),
      handInDeadline: t.expose('handInDeadline', {
        type: 'Date',
        nullable: true,
      }),
      hasRemix: t.exposeBoolean('hasRemix'),
      handedInAt: t.expose('handedInAt', { type: 'Date', nullable: true }),
      handedInVersion: t.exposeInt('handedInVersion', { nullable: true }),
      points: t.exposeFloat('points', { nullable: true }),
      feedback: t.exposeString('feedback', { nullable: true }),
      reviewedAt: t.expose('reviewedAt', { type: 'Date', nullable: true }),
    }),
  }
)

export const ArtifactReplyMessageInput = builder.inputType(
  'ArtifactReplyMessageInput',
  {
    fields: (t) => ({
      role: t.string({ required: true }),
      content: t.string({ required: true }),
    }),
  }
)
