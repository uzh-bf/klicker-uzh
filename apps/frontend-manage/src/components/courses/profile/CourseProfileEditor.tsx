import { useMutation } from '@apollo/client'
import {
  type CourseProfileContentDataFragment,
  type CourseProfileContentInput,
  type CourseProfileDataFragment,
  type CourseProfileGoalInput,
  CourseProfileGradedWorkRule,
  type CourseProfileSourceInput,
  CourseProfileSourceStatus,
  type CourseProfileTopicInput,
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
import {
  buildUzhCatalogueLink,
  parseUzhCatalogueLink,
} from '@klicker-uzh/util/uzh-catalogue'
import { Button, H2, UserNotification } from '@uzh-bf/design-system'
import { useFormatter, useTranslations } from 'next-intl'
import { type ReactNode, useState } from 'react'
import CourseCatalogueLink from './CourseCatalogueLink'
import CourseProfileTable, { CELL_INPUT_STYLE } from './CourseProfileTable'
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
  catalogueUrl: null,
}

const INPUT_STYLE =
  'w-full min-w-0 rounded-md border border-slate-300 px-3 py-2 text-sm'

// Textareas let long names wrap, but a name itself has no line breaks.
function toSingleLine(text: string) {
  return text.replace(/\s*\n\s*/g, ' ')
}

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
    catalogueUrl: content.catalogueUrl,
  }
}

function Section({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <section className="rounded-md border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 max-w-3xl">
        <H2 className={{ root: 'mb-1' }}>{title}</H2>
        <p className="text-sm text-slate-600">{description}</p>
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
  const [saveError, setSaveError] = useState<
    'conflict' | 'failed' | 'catalogueLink' | null
  >(null)
  const [saveProfile, { loading: saving }] = useMutation(
    SaveCourseProfileDocument
  )

  const busy = extracting || saving
  const canPublish = dirty || !!profile?.draft

  const change = (update: Partial<CourseProfileContentInput>) => {
    setContent((current) => ({ ...current, ...update }))
    setDirty(true)
  }

  const updateGoal = (
    goal: CourseProfileGoalInput,
    value: Partial<CourseProfileGoalInput>,
    cited = false
  ) => {
    const updated = {
      ...goal,
      ...value,
      ...(cited && { source: editedSource(goal.source) }),
    }
    change({
      goals: content.goals.map((item) =>
        item.id === goal.id ? updated : item
      ),
    })
  }

  const updateTopic = (
    topic: CourseProfileTopicInput,
    value: Partial<CourseProfileTopicInput>
  ) => {
    const updated = { ...topic, ...value, source: editedSource(topic.source) }
    change({
      topics: content.topics.map((item) =>
        item.id === topic.id ? updated : item
      ),
    })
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
    const link = parseUzhCatalogueLink(content.catalogueUrl ?? '')
    if (content.catalogueUrl?.trim() && !link?.semester) {
      setSaveError('catalogueLink')
      return
    }
    const cleaned = {
      ...content,
      catalogueUrl: link?.semester
        ? buildUzhCatalogueLink(link.moduleId, link.semester)
        : null,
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
      >
        {otherProposal('goals')}
        <CourseProfileTable
          name="goal"
          label={t('goalsTitle')}
          rows={content.goals}
          rowClassName="max-md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.25rem]"
          firstField={1}
          maxRows={COURSE_PROFILE_MAX_GOALS}
          disabled={busy}
          addLabel={t('addGoal')}
          removeLabel={(number) => t('removeGoal', { number })}
          onAdd={() =>
            change({
              goals: [
                ...content.goals,
                {
                  id: crypto.randomUUID(),
                  // Goals of one module usually follow each other.
                  module: content.goals.at(-1)?.module,
                  text: '',
                  bloomLevel: null,
                },
              ],
            })
          }
          onRemove={(id) =>
            change({ goals: content.goals.filter((goal) => goal.id !== id) })
          }
          columns={[
            {
              header: t('moduleHeader'),
              className: 'w-28 lg:w-44 max-md:order-3 max-md:w-auto',
              render: (goal, ix) => (
                <textarea
                  value={goal.module ?? ''}
                  onChange={(event) =>
                    updateGoal(
                      goal,
                      { module: toSingleLine(event.target.value) },
                      true
                    )
                  }
                  rows={1}
                  maxLength={COURSE_PROFILE_GOAL_MODULE_MAX_LENGTH}
                  disabled={busy}
                  placeholder={t('modulePlaceholder')}
                  aria-label={t('moduleLabel', { number: ix + 1 })}
                  className={`${CELL_INPUT_STYLE} field-sizing-content resize-none md:min-h-full`}
                  data-field
                  data-cy={`course-profile-goal-module-${ix}`}
                />
              ),
            },
            {
              header: t('goalHeader'),
              className: 'max-md:order-1 max-md:col-span-2',
              render: (goal, ix) => (
                <textarea
                  value={goal.text}
                  onChange={(event) =>
                    updateGoal(goal, { text: event.target.value }, true)
                  }
                  rows={2}
                  maxLength={COURSE_PROFILE_GOAL_MAX_LENGTH}
                  disabled={busy}
                  aria-label={t('goalLabel', { number: ix + 1 })}
                  className={`${CELL_INPUT_STYLE} field-sizing-content resize-none md:min-h-full`}
                  data-field
                  data-cy={`course-profile-goal-${ix}`}
                />
              ),
            },
            {
              header: t('bloomHeader'),
              className: 'w-36 max-md:order-4 max-md:col-span-2 max-md:w-auto',
              render: (goal, ix) => (
                <select
                  value={goal.bloomLevel ?? ''}
                  onChange={(event) =>
                    updateGoal(goal, {
                      bloomLevel:
                        (event.target.value as ElementGenerationBloomLevel) ||
                        null,
                    })
                  }
                  disabled={busy}
                  aria-label={t('bloomLabel', { number: ix + 1 })}
                  className={`${CELL_INPUT_STYLE} h-9`}
                  data-field
                  data-cy={`course-profile-goal-bloom-${ix}`}
                >
                  <option value="">{t('noBloomLevel')}</option>
                  {Object.values(ElementGenerationBloomLevel).map((level) => (
                    <option key={level} value={level}>
                      {tGeneration(`bloom.${level}`)}
                    </option>
                  ))}
                </select>
              ),
            },
          ]}
        />
      </Section>

      {noteSection('audience', t('audienceTitle'), t('audienceDescription'))}

      <Section title={t('topicsTitle')} description={t('topicsDescription')}>
        {otherProposal('topics')}
        <CourseProfileTable
          name="topic"
          label={t('topicsTitle')}
          rows={content.topics}
          rowClassName="max-md:grid-cols-[6rem_minmax(0,1fr)_2.25rem]"
          firstField={1}
          maxRows={COURSE_PROFILE_MAX_TOPICS}
          disabled={busy}
          addLabel={t('addTopic')}
          removeLabel={(number) => t('removeTopic', { number })}
          onAdd={() =>
            change({
              topics: [
                ...content.topics,
                { id: crypto.randomUUID(), period: null, title: '' },
              ],
            })
          }
          onRemove={(id) =>
            change({
              topics: content.topics.filter((topic) => topic.id !== id),
            })
          }
          columns={[
            {
              header: t('periodHeader'),
              className: 'w-32 max-md:order-1 max-md:w-auto',
              render: (topic, ix) => (
                <input
                  type="text"
                  value={topic.period ?? ''}
                  onChange={(event) =>
                    updateTopic(topic, { period: event.target.value })
                  }
                  maxLength={COURSE_PROFILE_TOPIC_PERIOD_MAX_LENGTH}
                  disabled={busy}
                  placeholder={t('periodPlaceholder')}
                  aria-label={t('periodLabel', { number: ix + 1 })}
                  className={CELL_INPUT_STYLE}
                  data-field
                  data-cy={`course-profile-topic-period-${ix}`}
                />
              ),
            },
            {
              header: t('topicHeader'),
              className: 'max-md:order-1',
              render: (topic, ix) => (
                <textarea
                  value={topic.title}
                  onChange={(event) =>
                    updateTopic(topic, {
                      title: toSingleLine(event.target.value),
                    })
                  }
                  rows={1}
                  maxLength={COURSE_PROFILE_TOPIC_MAX_LENGTH}
                  disabled={busy}
                  aria-label={t('topicLabel', { number: ix + 1 })}
                  className={`${CELL_INPUT_STYLE} field-sizing-content resize-none md:min-h-full`}
                  data-field
                  data-cy={`course-profile-topic-${ix}`}
                />
              ),
            },
          ]}
        />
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

      <Section
        title={t('catalogueTitle')}
        description={t('catalogueDescription')}
      >
        <CourseCatalogueLink
          value={content.catalogueUrl ?? ''}
          onChange={(catalogueUrl) => change({ catalogueUrl })}
          disabled={busy}
          inputClassName={INPUT_STYLE}
        />
      </Section>

      {saveError ? (
        <div role="alert">
          <UserNotification
            type="error"
            message={t(
              saveError === 'conflict'
                ? 'saveConflict'
                : saveError === 'catalogueLink'
                  ? 'saveCatalogueLink'
                  : 'saveFailed'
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
