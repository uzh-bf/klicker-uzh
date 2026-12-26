import Footer from '@klicker-uzh/shared-components/src/Footer'
import { Button, H1, UserNotification } from '@uzh-bf/design-system'
import type { GetServerSidePropsContext } from 'next'
import Image from 'next/image'
import { useTranslations } from 'next-intl'
import {
  type ConsentView,
  loadConsentView,
  readLecturerSession,
} from '../../../lib/oauth/interaction'
import { MCP_DRAFT_SCOPE, MCP_READ_SCOPE } from '../../../lib/oauth/scopes'
import { getOAuthServer } from '../../../lib/oauth/server'

// Consent page of an authorization request for the lecturer MCP server. It
// names the client and the access it asks for. The decision is posted below
// this page's path, so the provider's interaction cookie, which is limited to
// that path, comes along; next.config.mjs rewrites it to
// /api/oauth-interaction/[uid].
export default function OAuthConsent({ view }: { view: ConsentView | null }) {
  const t = useTranslations()

  return (
    <div className="md:grow-0! m-auto flex w-full grow flex-col md:max-w-2xl md:rounded-lg md:border md:shadow">
      <div className="flex flex-1 flex-col items-center justify-center gap-6 md:p-8">
        <div className="w-full border-b px-5 pb-4 text-center sm:px-8">
          <Image
            src="/KlickerLogo.png"
            width={300}
            height={90}
            alt="KlickerUZH Logo"
            className="mx-auto"
          />
        </div>
        <div className="flex w-full flex-col gap-4 px-6 sm:px-10">
          <H1 className={{ root: 'mb-0' }}>{t('auth.oauthConsent.title')}</H1>
          {view === null ? (
            <UserNotification type="warning">
              {t('auth.oauthConsent.expired')}
            </UserNotification>
          ) : (
            <>
              <p>{t('auth.oauthConsent.intro')}</p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="font-bold">{t('auth.oauthConsent.client')}</dt>
                <dd className="break-all" data-cy="oauth-consent-client">
                  {view.clientName ?? view.clientId}
                </dd>
                {view.clientUri && (
                  <>
                    <dt className="font-bold">
                      {t('auth.oauthConsent.clientWebsite')}
                    </dt>
                    <dd className="break-all">{view.clientUri}</dd>
                  </>
                )}
              </dl>
              <div>
                <p className="font-bold">
                  {t('auth.oauthConsent.permissions')}
                </p>
                <ul className="list-disc pl-6" data-cy="oauth-consent-scopes">
                  {view.scopes.includes(MCP_READ_SCOPE) && (
                    <li>{t('auth.oauthConsent.scopeRead')}</li>
                  )}
                  {view.scopes.includes(MCP_DRAFT_SCOPE) && (
                    <li>{t('auth.oauthConsent.scopeDraft')}</li>
                  )}
                </ul>
              </div>
              {view.keepsAccess && (
                <p data-cy="oauth-consent-duration">
                  {t('auth.oauthConsent.duration')}
                </p>
              )}
              <UserNotification type="info">
                {t('auth.oauthConsent.notice')}
              </UserNotification>
              <div className="flex flex-row gap-3">
                {(['deny', 'allow'] as const).map((decision) => (
                  <form
                    key={decision}
                    method="post"
                    action={`/oauth/interaction/${encodeURIComponent(view.uid)}/decision`}
                    className="flex-1"
                  >
                    <input type="hidden" name="decision" value={decision} />
                    <Button
                      type="submit"
                      primary={decision === 'allow'}
                      fluid
                      className={{ root: 'p-3' }}
                      data={{ cy: `oauth-consent-${decision}` }}
                    >
                      {t(`auth.oauthConsent.${decision}`)}
                    </Button>
                  </form>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      <div className="w-full flex-none">
        <Footer className="text-xs!" />
      </div>
    </div>
  )
}

export async function getServerSideProps({
  locale,
  params,
  req,
  res,
}: GetServerSidePropsContext) {
  const server = getOAuthServer()
  if (!server) return { notFound: true }

  const uid = String(params?.uid ?? '')
  const session = await readLecturerSession(req)
  if (!session) {
    return {
      redirect: {
        destination: `/?redirectTo=${encodeURIComponent(`/oauth/interaction/${uid}`)}`,
        permanent: false,
      },
    }
  }

  let view: ConsentView | null = null
  try {
    view = await loadConsentView(server.provider, req, res, session)
  } catch {
    view = null
  }

  res.setHeader('Cache-Control', 'no-store')
  return {
    props: {
      view,
      messages: (await import(`@klicker-uzh/i18n/messages/${locale}`)).default,
    },
  }
}
