import { gql, useApolloClient, useQuery } from '@apollo/client'
import { useFeatureFlag } from '@klicker-uzh/feature-flags/react'
import ActivityArtifactFrame from '@klicker-uzh/shared-components/src/ActivityArtifactFrame'
import type {
  ArtifactAssignmentAnswer,
  HedgingExercise,
} from '@klicker-uzh/types'
import type { GetStaticPropsContext } from 'next'
import { useRouter } from 'next/router'
import { useCallback, useMemo, useState } from 'react'
import { Button } from '@uzh-bf/design-system'
import { useLocale, useTranslations } from 'next-intl'
import {
  AssistantRuntimeProvider,
  ThreadPrimitive,
  MessagePrimitive,
  useExternalStoreRuntime,
  type ThreadMessageLike,
} from '@assistant-ui/react'
import ArtifactHistoryView from '@klicker-uzh/shared-components/src/ArtifactHistoryView'
import Layout from '../../components/Layout'

const members = gql`
  query ArtifactVariantMembers(
    $i: Int!
    $group: String!
    $snapshot: String!
    $after: Int
  ) {
    artifactAssignmentVariants(
      instanceId: $i
      group: $group
      snapshot: $snapshot
      after: $after
    )
  }
`
const detail = gql`
  query ArtifactVariantResponse($i: Int!, $receipt: Int!, $run: Boolean!) {
    artifactAssignmentAnswers(
      instanceId: $i
      receipt: $receipt
      includeRunnable: $run
    )
  }
`
type Page = { label: string; receipts: number[]; more: boolean }
type Response = {
  receipt: number
  runAllowed: boolean
  answer: Omit<ArtifactAssignmentAnswer, 'model'> & {
    model?: ArtifactAssignmentAnswer['model']
  }
  starter: HedgingExercise
  url: string
  frameUrl: string | null
}

function PromptHistory({
  prompts,
  select,
  selected,
}: {
  prompts: string[]
  select?: (i: number) => void
  selected?: number
}) {
  const t = useTranslations('manage.evaluation.artifactReview')
  const messages = useMemo<ThreadMessageLike[]>(
    () =>
      prompts.map((text, index) => ({
        id: String(index + 1),
        role: 'user',
        content: text,
      })),
    [prompts]
  )
  const runtime = useExternalStoreRuntime({
    messages,
    convertMessage: (m) => m,
    isDisabled: true,
    isRunning: false,
    onNew: async () => {},
  })
  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ThreadPrimitive.Root
        role="list"
        aria-label={t('history')}
        className="space-y-3"
      >
        {messages.length === 0 ? (
          <p className="text-sm">{t('noPrompts')}</p>
        ) : (
          <ThreadPrimitive.Messages>
            {({ message }) => (
              <MessagePrimitive.Root
                role="listitem"
                className="flex flex-col items-end gap-1"
              >
                <span className="text-xs font-semibold text-slate-600">
                  {t('student')} · {message.id}
                </span>
                <div className="w-fit max-w-[min(95%,68ch)] whitespace-pre-wrap break-words rounded-xl rounded-tr-sm bg-uzh-blue-20/50 px-4 py-2 text-left">
                  {select ? (
                    <button
                      type="button"
                      aria-pressed={selected === Number(message.id) - 1}
                      className="text-left aria-pressed:font-semibold"
                      onClick={() => select(Number(message.id) - 1)}
                    >
                      <MessagePrimitive.Content />
                    </button>
                  ) : (
                    <MessagePrimitive.Content />
                  )}
                </div>
              </MessagePrimitive.Root>
            )}
          </ThreadPrimitive.Messages>
        )}
      </ThreadPrimitive.Root>
    </AssistantRuntimeProvider>
  )
}

function Review({
  instance,
  group,
  snapshot,
}: {
  instance: number
  group: string
  snapshot: string
}) {
  const t = useTranslations('manage.evaluation.artifactReview')
  const [cursors, setCursors] = useState<number[]>([0]),
    [choice, setChoice] = useState<number>(),
    [run, setRun] = useState<'submitted' | 'assigned' | null>(null)
  const listing = useQuery<{ artifactAssignmentVariants: Page }>(members, {
    variables: {
      i: instance,
      group,
      snapshot,
      after: cursors[cursors.length - 1],
    },
    fetchPolicy: 'network-only',
  })
  const page = listing.data?.artifactAssignmentVariants
  const receipt = page?.receipts.includes(choice ?? -1)
    ? choice
    : page?.receipts[0]
  const answer = useQuery<{ artifactAssignmentAnswers: Response[] }>(detail, {
    variables: { i: instance, receipt, run: false },
    skip: !receipt,
    fetchPolicy: 'network-only',
  })
  const item = receipt
    ? answer.data?.artifactAssignmentAnswers.find(
        (row) => row.receipt === receipt
      )
    : undefined
  const client = useApolloClient()
  const locale = useLocale()
  const [turnIndex, setTurnIndex] = useState(0)
  const loadImage = useCallback(
    async (digest: string, signal: AbortSignal) => {
      const { data } = await client.query({
        query: gql`query ReceiptImage($i:Int!,$r:Int!,$d:String!){artifactAssignmentAnswers(instanceId:$i,receipt:$r,preview:$d)}`,
        variables: { i: instance, r: receipt, d: digest },
        fetchPolicy: 'no-cache',
        context: { queryDeduplication: false, fetchOptions: { signal } },
      })
      return data?.artifactAssignmentAnswers?.[0]?.thumbnail ?? null
    },
    [client, instance, receipt]
  )
  const goto = (id: number | undefined) => {
    setTurnIndex(0)
    setChoice(id)
    setRun(null)
  }
  const runnable = useQuery<{ artifactAssignmentAnswers: Response[] }>(detail, {
    variables: { i: instance, receipt, run: true },
    skip: run !== 'submitted' || !receipt || !item?.runAllowed,
    fetchPolicy: 'no-cache',
  })
  const loaded = runnable.data?.artifactAssignmentAnswers.find(
    (row) =>
      row.receipt === receipt &&
      row.answer.revisionId === item?.answer.revisionId
  )
  const currentModel = run === 'assigned' ? item?.starter : loaded?.answer.model
  const groupHeading =
    group === 'all'
      ? t('allLabel')
      : group === 'unclassified'
        ? t('unclassified')
        : page?.label
  return (
    <main className="mx-auto w-full max-w-7xl space-y-5 p-5">
      <h1 className="border-b border-uzh-grey-40 pb-3 text-2xl font-semibold text-uzh-blue">
        {t('private')}
      </h1>
      {listing.error ? (
        <p role="alert">{t('error')}</p>
      ) : listing.loading ? (
        <p role="status">{t('pending')}</p>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(12rem,17rem)_1fr]">
          <aside className="rounded-md border border-uzh-grey-40">
            <h2 className="border-b border-uzh-grey-40 px-3 py-2 font-semibold">
              {groupHeading}
            </h2>
            <ul>
              {page?.receipts.map((id) => (
                <li key={id}>
                  <button
                    aria-current={id === receipt}
                    className="w-full border-l-4 border-transparent px-3 py-2 text-left hover:bg-uzh-grey-20 aria-current:border-uzh-blue aria-current:bg-uzh-blue-20/50 aria-current:font-semibold"
                    onClick={() => goto(id)}
                  >
                    {t('response', { id })}
                  </button>
                </li>
              ))}
            </ul>
            {(cursors.length > 1 || page?.more) && (
              <div className="flex flex-wrap gap-2 p-2">
                <Button
                  basic
                  disabled={cursors.length === 1}
                  onClick={() => {
                    goto(undefined)
                    setCursors(cursors.slice(0, -1))
                  }}
                >
                  <Button.Label>{t('previous')}</Button.Label>
                </Button>
                <Button
                  basic
                  disabled={!page?.more}
                  onClick={() => {
                    goto(undefined)
                    setCursors([...cursors, page!.receipts.at(-1)!])
                  }}
                >
                  <Button.Label>{t('next')}</Button.Label>
                </Button>
              </div>
            )}
          </aside>
          <section className="min-w-0 space-y-4">
            {item ? (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-xl font-semibold">
                    {t('response', { id: item.receipt })}
                  </h2>
                  <span className="text-sm text-slate-600">
                    {t('revision')}{' '}
                    <code className="break-all">{item.answer.revisionId}</code>
                  </span>
                </div>
                <div className="border-l-4 border-uzh-blue-60 pl-4">
                  <h3 className="font-semibold">{t('reflection')}</h3>
                  <p className="whitespace-pre-wrap">
                    {item.answer.reflection}
                  </p>
                </div>
                <div className="rounded-md border border-uzh-grey-40 bg-white p-4">
                  <h3 className="font-semibold">{t('model')}</h3>
                  <p id="artifact-execution-status" className="my-2 text-sm">
                    {t(item.runAllowed ? 'ready' : 'blocked')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      primary
                      aria-describedby="artifact-execution-status"
                      disabled={!item.runAllowed || run === 'submitted'}
                      onClick={() => setRun('submitted')}
                    >
                      <Button.Label>{t('run')}</Button.Label>
                    </Button>
                    <Button
                      basic
                      disabled={run === 'assigned'}
                      onClick={() => setRun('assigned')}
                    >
                      <Button.Label>{t('compare')}</Button.Label>
                    </Button>
                    {run && (
                      <Button basic onClick={() => setRun(null)}>
                        <Button.Label>{t('stop')}</Button.Label>
                      </Button>
                    )}
                  </div>
                  {run === 'submitted' && !currentModel && (
                    <p role="status">
                      {t(runnable.loading ? 'awaitPreview' : 'runFailed')}
                    </p>
                  )}
                  {run && currentModel && item.frameUrl && (
                    <ActivityArtifactFrame
                      key={String(receipt) + run}
                      frameUrl={item.frameUrl}
                      canonicalUrl={item.url}
                      title={t(run === 'submitted' ? 'model' : 'assigned')}
                      exercise={currentModel}
                      className="mt-3 h-[52vh] min-h-60 w-full rounded border border-uzh-grey-40"
                    />
                  )}
                </div>
                <div className="rounded-md border border-uzh-grey-40 p-4">
                  <h3 className="mb-3 font-semibold">
                    {t('history')}{' '}
                    <span className="ml-1 text-sm text-slate-600">
                      {item.answer.history?.length ||
                        item.answer.prompts.length}
                    </span>
                  </h3>
                  <p className="mb-3 text-sm text-slate-600">
                    {t('promptHelp')}
                  </p>
                  {item.answer.history?.length ? (
                    <div className="grid items-start gap-4 lg:grid-cols-2">
                      <PromptHistory
                        key={receipt}
                        prompts={item.answer.history.map((e) => e.prompt)}
                        selected={turnIndex}
                        select={setTurnIndex}
                      />
                      <ArtifactHistoryView
                        key={String(receipt) + ':' + turnIndex}
                        turns={item.answer.history}
                        load={loadImage}
                        locale={locale}
                        selected={turnIndex}
                      />
                    </div>
                  ) : (
                    <PromptHistory
                      key={receipt}
                      prompts={item.answer.prompts}
                    />
                  )}
                </div>
              </>
            ) : (
              <p role="status">
                {answer.error
                  ? t('error')
                  : receipt
                    ? t('loadResponse')
                    : t('noItems')}
              </p>
            )}
          </section>
        </div>
      )}
    </main>
  )
}

export default function ArtifactReviewPage() {
  const t = useTranslations('manage.evaluation.artifactReview')
  const router = useRouter(),
    enabled = useFeatureFlag('activity-artifacts')
  const { instance, group, snapshot } = router.query
  return (
    <Layout displayName={t('private')}>
      {enabled &&
      Number.isSafeInteger(Number(instance)) &&
      typeof group === 'string' &&
      typeof snapshot === 'string' ? (
        <Review
          key={JSON.stringify([instance, group, snapshot])}
          instance={Number(instance)}
          group={group}
          snapshot={snapshot}
        />
      ) : (
        <p>{t('noReview')}</p>
      )}
    </Layout>
  )
}
export async function getStaticProps({ locale }: GetStaticPropsContext) {
  return {
    props: {
      messages: (await import('@klicker-uzh/i18n/messages/' + (locale ?? 'en')))
        .default,
    },
  }
}
