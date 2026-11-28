import { gql, useMutation, useQuery } from '@apollo/client'
import { useFeatureFlag } from '@klicker-uzh/feature-flags/react'
import { useRef, useState } from 'react'
import Link from 'next/link'
import { Button } from '@uzh-bf/design-system'
import { useLocale, useTranslations } from 'next-intl'

const overviewQuery = gql`
  query ArtifactVariantOverview($i: Int!) {
    artifactAssignmentVariants(instanceId: $i)
  }
`
const generateMutation = gql`
  mutation GenerateArtifactVariants($i: Int!) {
    generateArtifactVariants(instanceId: $i)
  }
`
type Group = { key: string; label: string; description: string; count: number }
type Overview = {
  ready: boolean
  canGenerate: boolean
  total: number
  analyzed?: number
  stale?: boolean
  snapshot?: string
  summary?: string
  discussion?: string
  groups?: Group[]
}

export default function ArtifactAssignmentEvaluation({
  instanceId,
  total,
}: {
  instanceId: number
  total: number
}) {
  const locale = useLocale()
  const t = useTranslations('manage.evaluation.artifactReview')
  const enabled = useFeatureFlag('activity-artifacts')
  const { data, loading, error, refetch } = useQuery<{
    artifactAssignmentVariants: Overview
  }>(overviewQuery, {
    variables: { i: instanceId },
    skip: !enabled,
    fetchPolicy: 'network-only',
  })
  const [generate, { loading: generating, error: generationError }] =
    useMutation(generateMutation)
  const dialog = useRef<HTMLDialogElement>(null)
  const [present, setPresent] = useState(false)
  const view = data?.artifactAssignmentVariants
  const review = (group: string) => ({
    pathname: '/artifacts/review',
    query: { instance: instanceId, group, snapshot: view?.snapshot },
  })
  const content = (projected: boolean) => (
    <div
      className={
        projected
          ? 'mx-auto max-w-7xl space-y-5 px-8 py-5 text-lg md:px-12'
          : 'mx-auto max-w-6xl space-y-4'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-uzh-grey-40 pb-3">
        <h2
          className={
            projected
              ? 'text-3xl font-semibold text-uzh-blue'
              : 'text-2xl font-semibold text-uzh-blue'
          }
        >
          {t('title')}
        </h2>
        {view?.ready && (
          <Button
            basic={!projected}
            onClick={() => {
              if (projected) dialog.current?.close()
              else {
                setPresent(true)
                dialog.current?.showModal()
              }
            }}
          >
            <Button.Label>{t(projected ? 'exit' : 'present')}</Button.Label>
          </Button>
        )}
      </div>
      {!enabled ? (
        <p>{t('submitted', { total })}</p>
      ) : loading ? (
        <p role="status">{t('loading')}</p>
      ) : error ? (
        <p role="alert">{t('unavailable')}</p>
      ) : !view?.ready ? (
        <p>
          {t('submitted', { total: view?.total ?? total })} · {t('empty')}
        </p>
      ) : (
        <>
          <div className="rounded-md bg-uzh-blue-20/50 px-5 py-4">
            <div className="mb-1 text-sm font-semibold text-uzh-blue">
              {t('coverage', {
                analyzed: view.analyzed ?? 0,
                total: view.total,
              })}{' '}
              · GPT-6 Luna {locale !== 'en' && <> · {t('analysisLanguage')}</>}
            </div>
            <p className="max-w-prose text-pretty">{view.summary}</p>
          </div>
          {view.stale && <p role="status">{t('stale')}</p>}
          <div className="grid gap-3 md:grid-cols-2">
            {view.groups?.map((group) => (
              <article
                key={group.key}
                className="rounded-md border border-uzh-grey-40 bg-white px-5 py-3"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-lg font-semibold">
                    {group.key === 'unclassified'
                      ? t('unclassified')
                      : group.label}
                  </h3>
                  <strong className="text-2xl tabular-nums text-uzh-blue">
                    {group.count}
                  </strong>
                </div>
                <div aria-hidden className="mt-1 h-1 rounded bg-uzh-grey-20">
                  <div
                    className="h-full rounded bg-uzh-blue-60"
                    style={{
                      width:
                        (100 * group.count) / Math.max(view.total, 1) + '%',
                    }}
                  />
                </div>
                <p className="my-2">
                  {group.key === 'unclassified'
                    ? t('unclassifiedText')
                    : group.description}
                </p>
                {!projected && (
                  <Link
                    href={review(group.key)}
                    target="_blank"
                    rel="noopener"
                    className="font-medium text-uzh-blue underline underline-offset-2"
                  >
                    {t('inspect', { count: group.count })}{' '}
                    <span aria-hidden>↗</span>
                    <span className="sr-only"> ({t('privateTab')})</span>
                  </Link>
                )}
              </article>
            ))}
          </div>
          <p className="text-sm text-slate-600">{t('overlap')}</p>
          <aside className="border-l-4 border-uzh-blue-60 pl-4">
            <h3 className="font-semibold">{t('discussion')}</h3>
            <p>{view.discussion}</p>
          </aside>
        </>
      )}
      {!projected && (
        <div className="flex flex-wrap items-center gap-4">
          {view?.ready && (
            <Link
              className="font-medium text-uzh-blue underline"
              href={review('all')}
              target="_blank"
              rel="noopener"
            >
              {t('all')} <span aria-hidden>↗</span>
              <span className="sr-only"> ({t('privateTab')})</span>
            </Link>
          )}
          {view?.total && view.canGenerate && (!view.ready || view.stale) ? (
            <Button
              disabled={generating}
              onClick={async () => {
                try {
                  await generate({ variables: { i: instanceId } })
                  await refetch()
                } catch {
                  /* Apollo exposes the error below. */
                }
              }}
            >
              <Button.Label>
                {t(
                  generating ? 'analyzing' : view.ready ? 'refresh' : 'analyze'
                )}
              </Button.Label>
            </Button>
          ) : null}
          {generationError && <p role="alert">{t('unavailable')}</p>}
        </div>
      )}
    </div>
  )
  return (
    <section className="overflow-auto p-4" data-cy="artifact-variant-overview">
      {content(false)}
      <dialog
        ref={dialog}
        onClose={() => setPresent(false)}
        aria-label={t('presentLabel')}
        className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-auto bg-white text-slate-900"
      >
        {present && content(true)}
      </dialog>
    </section>
  )
}
