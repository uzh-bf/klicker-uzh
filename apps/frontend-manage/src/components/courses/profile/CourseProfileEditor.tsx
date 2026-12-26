import { useMutation } from '@apollo/client'
import { faPlus, faTrash } from '@fortawesome/free-solid-svg-icons'
import {
  type CourseProfileContentDataFragment,
  type CourseProfileContentInput,
  type CourseProfileDataFragment,
  CourseProfileGradedWorkRule,
  type CourseProfileSourceInput,
  CourseProfileSourceStatus,
  ElementGenerationBloomLevel,
  GetCourseProfileDocument,
  SaveCourseProfileDocument,
} from '@klicker-uzh/graphql/dist/ops'
import {
  COURSE_PROFILE_GOAL_MAX_LENGTH,
  COURSE_PROFILE_GOAL_MODULE_MAX_LENGTH,
  COURSE_PROFILE_MAX_GOALS,
  COURSE_PROFILE_MAX_TOPICS,
  COURSE_PROFILE_NOTE_MAX_LENGTH,
  COURSE_PROFILE_TOPIC_MAX_LENGTH,
  COURSE_PROFILE_TOPIC_PERIOD_MAX_LENGTH,
} from '@klicker-uzh/types'
import { Button, H2, UserNotification } from '@uzh-bf/design-system'
import { useFormatter, useTranslations } from 'next-intl'
import { type ReactNode, useState } from 'react'
import CourseProfileUpload from './CourseProfileUpload'
import {
  applyProposal,
  type CourseProfileField,
  describeField,
  editedSource,
  mergeExtraction,
  type PendingProposal,
  sourcesOf,
} from './courseProfileMerge'

const EMPTY_CONTENT: CourseProfileContentInput = {
  goals: [],
  topics: [],
  audience: null,
  examFormat: null,
  gradedWorkRule: CourseProfileGradedWorkRule.Standard,
  gradedWorkSource: null,
}

const INPUT_STYLE =
  'w-full min-w-0 rounded-md border border-slate-300 px-3 py-2 text-sm'

function toSourceInput(
  source: CourseProfileContentDataFragment['gradedWorkSource']
): CourseProfileSourceInput | null {
  if (!source) return null
  const { documentName, page, line, status } = source
  return { documentName, page, line, status }
}

// The mutation input accepts no type names from the query result.
function toInput(
  content: CourseProfileContentDataFragment | null | undefined
): CourseProfileContentInput {
  if (!content) return EMPTY_CONTENT
  return {
    goals: content.goals.map(({ id, module, text, bloomLevel, source }) => ({
      id,
      module,
      text,
      bloomLevel,
      source: toSourceInput(source),
    })),
    topics: content.topics.map(({ id, period, title, source }) => ({
      id,
      period,
      title,
      source: toSourceInput(source),
    })),
    audience: content.audience
      ? {
          text: content.audience.text,
          source: toSourceInput(content.audience.source),
        }
      : null,
    examFormat: content.examFormat
      ? {
          text: content.examFormat.text,
          source: toSourceInput(content.examFormat.source),
        }
      : null,
    gradedWorkRule: content.gradedWorkRule,
    gradedWorkSource: toSourceInput(content.gradedWorkSource),
  }
}

function Section({
  title,
  description,
  action,
  children,
}: {
  title: string
  description: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="rounded-md border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-3xl">
          <H2 className={{ root: 'mb-1' }}>{title}</H2>
          <p className="text-sm text-slate-600">{description}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

interface CourseProfileEditorProps {
  courseId: string
  profile: CourseProfileDataFragment | null
}

function CourseProfileEditor({ courseId, profile }: CourseProfileEditorProps) {
  const t = useTranslations('manage.courseProfile')
  const tGeneration = useTranslations('manage.elementGeneration')
  const format = useFormatter()

  const [content, setContent] = useState(() =>
    toInput(profile?.draft ?? profile?.published)
  )
  const [pending, setPending] = useState<
    Partial<Record<CourseProfileField, PendingProposal>>
  >({})
  const [dirty, setDirty] = useState(false)
  const [extracting, setExtracting] = useState(false)
  const [extracted, setExtracted] = useState(false)
  const [saveError, setSaveError] = useState<'conflict' | 'failed' | null>(null)
  const [saveProfile, { loading: saving }] = useMutation(
    SaveCourseProfileDocument
  )

  const busy = extracting || saving
  const canPublish = dirty || !!profile?.draft

  const change = (update: Partial<CourseProfileContentInput>) => {
    setContent((current) => ({ ...current, ...update }))
    setDirty(true)
  }

  const discard = () => {
    setContent(toInput(profile?.draft ?? profile?.published))
    setPending({})
    setExtracted(false)
    setDirty(false)
    setSaveError(null)
  }

  const save = async (publish: boolean) => {
    setSaveError(null)
    const cleaned = {
      ...content,
      goals: content.goals.filter((goal) => goal.text.trim()),
      topics: content.topics.filter((topic) => topic.title.trim()),
    }
    try {
      const { data } = await saveProfile({
        variables: {
          courseId,
          expectedVersion: profile?.version ?? 0,
          content: cleaned,
          publish,
        },
        update: (cache, { data: saved }) => {
          if (!saved?.saveCourseProfile) return
          cache.writeQuery({
            query: GetCourseProfileDocument,
            variables: { courseId },
            data: { courseProfile: saved.saveCourseProfile },
          })
        },
      })
      if (!data?.saveCourseProfile) {
        setSaveError('failed')
        return
      }
      setContent(cleaned)
      setDirty(false)
      setExtracted(false)
    } catch (error) {
      const codes =
        (
          error as {
            graphQLErrors?: { extensions?: { code?: string } }[]
          }
        ).graphQLErrors?.map(({ extensions }) => extensions?.code) ?? []
      setSaveError(
        codes.includes('COURSE_PROFILE_EDIT_CONFLICT') ? 'conflict' : 'failed'
      )
    }
  }

  const sourceLabel = (source: CourseProfileSourceInput | null | undefined) => {
    if (!source) return null
    const document = source.documentName ?? t('pastedText')
    if (source.status === CourseProfileSourceStatus.NotFound) {
      return (
        <span
          className="block text-xs font-medium break-words text-amber-800"
          data-cy="course-profile-unsupported"
        >
          {t('notFound', { document })}
        </span>
      )
    }
    const place = source.page
      ? t('sourcePage', { document, page: source.page })
      : source.line
        ? t('sourceLine', { document, line: source.line })
        : t('source', { document })
    return (
      <span
        className="block text-xs break-words text-slate-600"
        data-cy="course-profile-source"
      >
        {source.status === CourseProfileSourceStatus.Edited
          ? t('sourceEdited', { source: place })
          : place}
      </span>
    )
  }

  const decide = (field: CourseProfileField, use: boolean) => {
    const proposal = pending[field]
    if (proposal && use) {
      change(applyProposal(content, field, proposal.content))
    }
    setPending(({ [field]: _, ...rest }) => rest)
  }

  const otherProposal = (field: CourseProfileField) => {
    const proposal = pending[field]
    if (!proposal) return null
    return (
      <div
        className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm"
        role="group"
        aria-label={t('otherProposal')}
        data-cy={`course-profile-pending-${field}`}
      >
        <p className="font-medium">
          {proposal.documentName
            ? t('otherProposalFrom', { file: proposal.documentName })
            : t('otherProposal')}
        </p>
        <ul className="my-2 max-h-40 list-disc overflow-y-auto pl-5">
          {describeField(proposal.content, field).map((text, ix) => (
            <li key={ix}>
              {field === 'gradedWorkRule'
                ? t(`gradedWork.${proposal.content.gradedWorkRule}`)
                : text}{' '}
              {sourceLabel(sourcesOf(proposal.content, field)[ix])}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => decide(field, false)}
            disabled={busy}
            data={{ cy: `course-profile-keep-${field}` }}
          >
            <Button.Label>{t('keepCurrent')}</Button.Label>
          </Button>
          <Button
            onClick={() => decide(field, true)}
            disabled={busy}
            data={{ cy: `course-profile-use-${field}` }}
          >
            <Button.Label>{t('useProposal')}</Button.Label>
          </Button>
        </div>
      </div>
    )
  }

  const removeButton = (label: string, onClick: () => void, cy: string) => (
    <Button
      basic
      onClick={onClick}
      disabled={busy}
      className={{ root: 'h-9 w-9 shrink-0 justify-center text-slate-600' }}
      aria-label={label}
      data={{ cy }}
    >
      <Button.Icon icon={faTrash} />
    </Button>
  )

  const noteSection = (
    key: 'audience' | 'examFormat',
    title: string,
    description: string
  ) => (
    <Section title={title} description={description}>
      {otherProposal(key)}
      <textarea
        value={content[key]?.text ?? ''}
        onChange={(event) =>
          change({
            [key]: event.target.value
              ? {
                  text: event.target.value,
                  source: editedSource(content[key]?.source),
                }
              : null,
          })
        }
        rows={3}
        maxLength={COURSE_PROFILE_NOTE_MAX_LENGTH}
        disabled={busy}
        aria-label={title}
        className={INPUT_STYLE}
        data-cy={`course-profile-${key}`}
      />
      {sourceLabel(content[key]?.source)}
    </Section>
  )

  return (
    <div className="flex flex-col gap-6 pb-20">
      <CourseProfileUpload
        courseId={courseId}
        extracting={extracting}
        setExtracting={setExtracting}
        onExtracted={(result, documentName) => {
          const merged = mergeExtraction(content, {
            content: toInput(result.profile),
            documentName,
          })
          if (merged.content !== content) change(merged.content)
          setPending((current) => ({ ...current, ...merged.pending }))
          setExtracted(true)
        }}
      />

      {extracted ? (
        <div role="status">
          <UserNotification
            type="info"
            message={t('proposalNotice')}
            data={{ cy: 'course-profile-proposal-notice' }}
          />
        </div>
      ) : null}

      <Section
        title={t('goalsTitle')}
        description={t('goalsDescription', { max: COURSE_PROFILE_MAX_GOALS })}
        action={
          <Button
            onClick={() =>
              change({
                goals: [
                  ...content.goals,
                  { id: crypto.randomUUID(), text: '', bloomLevel: null },
                ],
              })
            }
            disabled={busy || content.goals.length >= COURSE_PROFILE_MAX_GOALS}
            data={{ cy: 'course-profile-add-goal' }}
          >
            <Button.Icon icon={faPlus} />
            <Button.Label>{t('addGoal')}</Button.Label>
          </Button>
        }
      >
        {otherProposal('goals')}
        <ol className="flex flex-col gap-3">
          {content.goals.map((goal, ix) => {
            const update = (value: Partial<typeof goal>) =>
              change({
                goals: content.goals.map((item) =>
                  item.id === goal.id ? { ...item, ...value } : item
                ),
              })
            return (
              <li key={goal.id}>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                  <input
                    type="text"
                    value={goal.module ?? ''}
                    onChange={(event) =>
                      update({
                        module: event.target.value,
                        source: editedSource(goal.source),
                      })
                    }
                    maxLength={COURSE_PROFILE_GOAL_MODULE_MAX_LENGTH}
                    disabled={busy}
                    placeholder={t('modulePlaceholder')}
                    aria-label={t('moduleLabel', { number: ix + 1 })}
                    className={`${INPUT_STYLE} sm:max-w-48`}
                    data-cy={`course-profile-goal-module-${ix}`}
                  />
                  <textarea
                    value={goal.text}
                    onChange={(event) =>
                      update({
                        text: event.target.value,
                        source: editedSource(goal.source),
                      })
                    }
                    rows={2}
                    maxLength={COURSE_PROFILE_GOAL_MAX_LENGTH}
                    disabled={busy}
                    aria-label={t('goalLabel', { number: ix + 1 })}
                    className={INPUT_STYLE}
                    data-cy={`course-profile-goal-${ix}`}
                  />
                  <div className="flex items-center gap-2">
                    <select
                      value={goal.bloomLevel ?? ''}
                      onChange={(event) =>
                        update({
                          bloomLevel:
                            (event.target
                              .value as ElementGenerationBloomLevel) || null,
                        })
                      }
                      disabled={busy}
                      aria-label={t('bloomLabel', { number: ix + 1 })}
                      className="h-9 w-40 rounded-md border border-slate-300 bg-white px-2 text-sm"
                      data-cy={`course-profile-goal-bloom-${ix}`}
                    >
                      <option value="">{t('noBloomLevel')}</option>
                      {Object.values(ElementGenerationBloomLevel).map(
                        (level) => (
                          <option key={level} value={level}>
                            {tGeneration(`bloom.${level}`)}
                          </option>
                        )
                      )}
                    </select>
                    {removeButton(
                      t('removeGoal', { number: ix + 1 }),
                      () =>
                        change({
                          goals: content.goals.filter(
                            (item) => item.id !== goal.id
                          ),
                        }),
                      `course-profile-remove-goal-${ix}`
                    )}
                  </div>
                </div>
                {sourceLabel(goal.source)}
              </li>
            )
          })}
        </ol>
      </Section>

      {noteSection('audience', t('audienceTitle'), t('audienceDescription'))}

      <Section
        title={t('topicsTitle')}
        description={t('topicsDescription')}
        action={
          <Button
            onClick={() =>
              change({
                topics: [
                  ...content.topics,
                  { id: crypto.randomUUID(), period: null, title: '' },
                ],
              })
            }
            disabled={
              busy || content.topics.length >= COURSE_PROFILE_MAX_TOPICS
            }
            data={{ cy: 'course-profile-add-topic' }}
          >
            <Button.Icon icon={faPlus} />
            <Button.Label>{t('addTopic')}</Button.Label>
          </Button>
        }
      >
        {otherProposal('topics')}
        <ol className="flex flex-col gap-3">
          {content.topics.map((topic, ix) => {
            const update = (value: Partial<typeof topic>) =>
              change({
                topics: content.topics.map((item) =>
                  item.id === topic.id ? { ...item, ...value } : item
                ),
              })
            return (
              <li key={topic.id}>
                <div className="flex items-start gap-2">
                  <input
                    type="text"
                    value={topic.period ?? ''}
                    onChange={(event) =>
                      update({
                        period: event.target.value,
                        source: editedSource(topic.source),
                      })
                    }
                    maxLength={COURSE_PROFILE_TOPIC_PERIOD_MAX_LENGTH}
                    disabled={busy}
                    placeholder={t('periodPlaceholder')}
                    aria-label={t('periodLabel', { number: ix + 1 })}
                    className={`${INPUT_STYLE} max-w-28`}
                    data-cy={`course-profile-topic-period-${ix}`}
                  />
                  <input
                    type="text"
                    value={topic.title}
                    onChange={(event) =>
                      update({
                        title: event.target.value,
                        source: editedSource(topic.source),
                      })
                    }
                    maxLength={COURSE_PROFILE_TOPIC_MAX_LENGTH}
                    disabled={busy}
                    aria-label={t('topicLabel', { number: ix + 1 })}
                    className={INPUT_STYLE}
                    data-cy={`course-profile-topic-${ix}`}
                  />
                  {removeButton(
                    t('removeTopic', { number: ix + 1 }),
                    () =>
                      change({
                        topics: content.topics.filter(
                          (item) => item.id !== topic.id
                        ),
                      }),
                    `course-profile-remove-topic-${ix}`
                  )}
                </div>
                {sourceLabel(topic.source)}
              </li>
            )
          })}
        </ol>
      </Section>

      {noteSection('examFormat', t('examTitle'), t('examDescription'))}

      <Section
        title={t('gradedWorkTitle')}
        description={t('gradedWorkDescription')}
      >
        {otherProposal('gradedWorkRule')}
        <select
          value={content.gradedWorkRule}
          onChange={(event) =>
            change({
              gradedWorkRule: event.target.value as CourseProfileGradedWorkRule,
              // The passage supported the other rule, not this one.
              gradedWorkSource: null,
            })
          }
          disabled={busy}
          aria-label={t('gradedWorkTitle')}
          className="h-9 w-full max-w-xl rounded-md border border-slate-300 bg-white px-2 text-sm"
          data-cy="course-profile-graded-work"
        >
          {Object.values(CourseProfileGradedWorkRule).map((rule) => (
            <option key={rule} value={rule}>
              {t(`gradedWork.${rule}`)}
            </option>
          ))}
        </select>
        <div>{sourceLabel(content.gradedWorkSource)}</div>
      </Section>

      {saveError ? (
        <div role="alert">
          <UserNotification
            type="error"
            message={t(
              saveError === 'conflict' ? 'saveConflict' : 'saveFailed'
            )}
            data={{ cy: 'course-profile-save-error' }}
          />
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p
          className="text-sm text-slate-600"
          role="status"
          data-cy="course-profile-status"
        >
          {dirty
            ? t('statusUnsaved')
            : profile?.draft
              ? t('statusDraft')
              : profile?.publishedAt
                ? t('statusPublished', {
                    date: format.dateTime(new Date(profile.publishedAt), {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }),
                  })
                : t('statusEmpty')}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            basic
            onClick={discard}
            disabled={busy || !dirty}
            data={{ cy: 'course-profile-discard' }}
          >
            <Button.Label>{t('discard')}</Button.Label>
          </Button>
          <Button
            onClick={() => save(false)}
            disabled={busy || !dirty}
            data={{ cy: 'course-profile-save-draft' }}
          >
            <Button.Label>{t('saveDraft')}</Button.Label>
          </Button>
          <Button
            primary
            onClick={() => save(true)}
            loading={saving}
            disabled={busy || !canPublish}
            data={{ cy: 'course-profile-publish' }}
          >
            <Button.Label>{t('publish')}</Button.Label>
          </Button>
        </div>
      </div>
    </div>
  )
}

export default CourseProfileEditor
