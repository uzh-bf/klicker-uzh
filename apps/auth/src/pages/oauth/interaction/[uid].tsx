import useStickyState from '@klicker-uzh/shared-components/src/hooks/useStickyState'
import { Button, Checkbox, H1, UserNotification } from '@uzh-bf/design-system'
import type { GetServerSideProps } from 'next'
import Head from 'next/head'
import Image from 'next/image'
import { signIn, signOut } from 'next-auth/react'
import { useTranslations } from 'next-intl'
import {
  type ConsentRequest,
  getEduIdLecturer,
  loadConsentRequest,
} from '@/lib/oauth/interaction'
import { getOAuthProvider } from '@/lib/oauth/provider'

type Props = {
  uid: string
  // Null once the request has expired or was already answered.
  request: ConsentRequest | null
  account: { id: string; email: string } | null
  messages: Record<string, unknown>
}

function SignIn() {
  const t = useTranslations()
  // Shared with the lecturer login page, so consent given there counts here.
  const { value, setValue } = useStickyState('tos-agreement-2024-v2', 'false')
  const tosChecked = value === 'true'

  const link = (href: string, label: string) => (
    <a
      className="text-blue-500 underline hover:text-red-500"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {label}
    </a>
  )

  return (
    <div className="flex flex-col gap-4">
      <p>{t('auth.oauth.signInInfo')}</p>
      <Checkbox
        className={{
          root: !tosChecked ? 'border border-red-500 bg-red-100' : undefined,
        }}
        data={{ cy: 'oauth-tos-checkbox' }}
        label={
          <div className="text-sm">
            {t.rich('auth.tosAgreement', {
              privacy: () =>
                link(t('auth.privacyUrl'), t('auth.privacyPolicy')),
              tos: () => link(t('auth.tosUrl'), t('auth.termsOfService')),
            })}
          </div>
        }
        onCheck={() => setValue(tosChecked ? 'false' : 'true')}
        checked={tosChecked}
      />
      <Button
        fluid
        disabled={!tosChecked}
        className={{ root: 'p-4 disabled:opacity-50' }}
        data={{ cy: 'oauth-eduid-login' }}
        onClick={() =>
          signIn(process.env.NEXT_PUBLIC_EDUID_ID, {
            callbackUrl: window.location.href,
          })
        }
      >
        <Image
          src="/edu-id-logo.svg"
          width={300}
          height={90}
          alt="SWITCH edu-ID"
          className="mx-auto h-auto"
        />
      </Button>
    </div>
  )
}

function Consent({
  uid,
  request,
  account,
}: {
  uid: string
  request: ConsentRequest
  account: NonNullable<Props['account']>
}) {
  const t = useTranslations()

  return (
    <form
      action={`/oauth/interaction/${uid}/decision`}
      method="post"
      className="flex flex-col gap-4"
    >
      <input type="hidden" name="account" value={account.id} />
      <p>{t('auth.oauth.accessInfo')}</p>
      <ul className="list-disc pl-6">
        {request.scopes.includes('manage:read') && (
          <li>{t('auth.oauth.scopeManageRead')}</li>
        )}
      </ul>
      {request.keepsAccess && <p>{t('auth.oauth.keepsAccess')}</p>}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded border border-slate-300 bg-slate-100 p-3 text-sm">
        <dt className="font-bold">{t('auth.oauth.account')}</dt>
        <dd className="break-all">{account.email}</dd>
        {request.clientHost && (
          <>
            <dt className="font-bold">{t('auth.oauth.publisher')}</dt>
            <dd className="break-all" data-cy="oauth-client-host">
              {request.clientHost}
            </dd>
          </>
        )}
        <dt className="font-bold">{t('auth.oauth.redirect')}</dt>
        <dd className="break-all" data-cy="oauth-redirect-host">
          {request.redirectHost}
        </dd>
      </dl>
      {request.redirectIsLoopback && (
        <UserNotification
          type="warning"
          message={t('auth.oauth.loopbackWarning')}
        />
      )}
      <div className="flex flex-row justify-between gap-2">
        <Button
          type="submit"
          name="decision"
          value="deny"
          data={{ cy: 'oauth-deny' }}
        >
          {t('auth.oauth.deny')}
        </Button>
        <Button
          primary
          type="submit"
          name="decision"
          value="approve"
          data={{ cy: 'oauth-approve' }}
        >
          {t('auth.oauth.approve')}
        </Button>
      </div>
      <button
        type="button"
        className="self-start text-sm text-blue-500 underline"
        onClick={() => signOut({ callbackUrl: window.location.href })}
      >
        {t('auth.oauth.switchAccount')}
      </button>
    </form>
  )
}

export default function OAuthInteraction({ uid, request, account }: Props) {
  const t = useTranslations()
  const title = request
    ? t('auth.oauth.title', { client: request.clientName })
    : t('auth.oauth.expiredTitle')

  return (
    <div className="md:grow-0! m-auto flex w-full grow flex-col gap-6 p-6 md:max-w-2xl md:rounded-lg md:border md:p-8 md:shadow">
      <Head>
        <title>{title}</title>
      </Head>
      <Image
        src="/KlickerLogo.png"
        width={300}
        height={90}
        alt="KlickerUZH Logo"
        className="mx-auto"
      />
      <H1 className={{ root: 'mb-0 break-words' }}>{title}</H1>
      {!request && <p>{t('auth.oauth.expiredInfo')}</p>}
      {request && !account && <SignIn />}
      {request && account && (
        <Consent uid={uid} request={request} account={account} />
      )}
    </div>
  )
}

export const getServerSideProps: GetServerSideProps<Props> = async ({
  req,
  res,
  params,
  locale,
}) => {
  const provider = getOAuthProvider()
  if (!provider) return { notFound: true }

  // The page asks for a security decision, so it must not be framed or cached.
  res.setHeader('Content-Security-Policy', "frame-ancestors 'none'")
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'same-origin')
  res.setHeader('Cache-Control', 'no-store')

  const uid = String(params?.uid)
  const request = await loadConsentRequest(provider, req, res, uid).catch(
    () => null
  )
  const lecturer = request
    ? await getEduIdLecturer(req as Parameters<typeof getEduIdLecturer>[0])
    : null

  const { auth } = (await import(`@klicker-uzh/i18n/messages/${locale}`))
    .default

  return {
    props: {
      uid,
      request,
      account: lecturer && { id: lecturer.id, email: lecturer.email },
      // The full catalogue would be inlined into every response.
      messages: { auth },
    },
  }
}
