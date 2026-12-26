import { routing } from '@klicker-uzh/i18n'
import Footer from '@klicker-uzh/shared-components/src/Footer'
import { Button, H1, UserNotification } from '@uzh-bf/design-system'
import type { GetServerSidePropsContext } from 'next'
import Image from 'next/image'
import { signOut } from 'next-auth/react'
import { useTranslations } from 'next-intl'
import {
  type ConsentView,
  loadConsentView,
  readLecturerSession,
} from '../../../lib/oauth/interaction'
import { MCP_DRAFT_SCOPE, MCP_READ_SCOPE } from '../../../lib/oauth/scopes'
import { getOAuthServer } from '../../../lib/oauth/server'

// The interaction cookie is limited to the path without a language prefix, so
// the page cannot move to /de like the others. It follows the browser instead.
function pageLocale(acceptLanguage: string | undefined) {
  const preferred = (acceptLanguage ?? '')
    .split(',')
    .map((entry) => {
      const [language = '', ...parameters] = entry.trim().split(';')
      const quality = parameters.find((value) => value.trim().startsWith('q='))
      return {
        locale: language.slice(0, 2).toLowerCase(),
        quality: quality ? Number(quality.trim().slice(2)) : 1,
      }
    })
    .sort((a, b) => b.quality - a.quality)
    .find(({ locale }) => routing.locales.some((known) => known === locale))
  return preferred?.locale ?? routing.defaultLocale
}

function loginPath(uid: string) {
  return `/?redirectTo=${encodeURIComponent(`/oauth/interaction/${uid}`)}`
}

// Signs out first: signing in with a new Edu-ID while another session is
// active would link that Edu-ID to the account of the active session.
function signInAgain(uid: string) {
  return signOut({ callbackUrl: loginPath(uid) })
}

type Props = {
  uid: string
  // Null once the request has expired or was already answered.
  view: ConsentView | null
  // Signed in, but not with a personal Edu-ID.
  needsEduId: boolean
}

// Consent page of an authorization request for the lecturer MCP server. It
// names the client and the access it asks for. The decision is posted below
// this page's path, so the provider's interaction cookie, which is limited to
// that path, comes along; next.config.mjs rewrites it to
// /api/oauth-interaction/[uid].
export default function OAuthConsent({ uid, view, needsEduId }: Props) {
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
          {needsEduId ? (
            <>
              <UserNotification type="warning">
                {t('auth.oauthConsent.needsEduId')}
              </UserNotification>
              <Button
                primary
                fluid
                className={{ root: 'p-3' }}
                data={{ cy: 'oauth-consent-use-eduid' }}
                onClick={() => signInAgain(uid)}
              >
                {t('auth.oauthConsent.useEduId')}
              </Button>
            </>
          ) : view === null ? (
            <UserNotification type="warning">
              {t('auth.oauthConsent.expired')}
            </UserNotification>
          ) : (
            <>
              <p>{t('auth.oauthConsent.intro')}</p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="font-bold">{t('auth.oauthConsent.client')}</dt>
                <dd className="break-all" data-cy="oauth-consent-client">
                  {view.clientName}
                </dd>
                {view.clientHost && (
                  <>
                    <dt className="font-bold">
                      {t('auth.oauthConsent.clientHost')}
                    </dt>
                    <dd
                      className="break-all"
                      data-cy="oauth-consent-client-host"
                    >
                      {view.clientHost}
                    </dd>
                  </>
                )}
                <dt className="font-bold">{t('auth.oauthConsent.redirect')}</dt>
                <dd className="break-all" data-cy="oauth-consent-redirect">
                  {view.redirectTarget}
                </dd>
                <dt className="font-bold">{t('auth.oauthConsent.account')}</dt>
                <dd className="break-all" data-cy="oauth-consent-account">
                  {view.account.email ?? view.account.id}
                </dd>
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
              <UserNotification
                type={view.redirectIsLoopback ? 'warning' : 'info'}
              >
                {t(
                  view.redirectIsLoopback
                    ? 'auth.oauthConsent.noticeLoopback'
                    : 'auth.oauthConsent.notice'
                )}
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
                    <input
                      type="hidden"
                      name="account"
                      value={view.account.id}
                    />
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
              <button
                type="button"
                className="self-start text-sm text-blue-500 underline"
                data-cy="oauth-consent-switch-account"
                onClick={() => signInAgain(uid)}
              >
                {t('auth.oauthConsent.switchAccount')}
              </button>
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
  params,
  req,
  res,
}: GetServerSidePropsContext) {
  const server = getOAuthServer()
  if (!server) return { notFound: true }

  // The page asks for a security decision, so no site may frame it and no
  // cache may keep it.
  res.setHeader('Content-Security-Policy', "frame-ancestors 'none'")
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Cache-Control', 'no-store')

  const uid = String(params?.uid ?? '')
  const session = await readLecturerSession(req)
  if (!session) {
    return {
      redirect: {
        destination: loginPath(uid),
        permanent: false,
      },
    }
  }

  let view: ConsentView | null = null
  if (session.viaEduId) {
    try {
      view = await loadConsentView(server.provider, req, res, session)
    } catch {
      view = null
    }
  }

  return {
    props: {
      uid,
      view,
      needsEduId: !session.viaEduId,
      messages: (
        await import(
          `@klicker-uzh/i18n/messages/${pageLocale(req.headers['accept-language'])}`
        )
      ).default,
    },
  }
}
