import { publicUrls } from '@klicker-uzh/shared-components/src/deployment/publicUrls'
import { GetServerSideProps } from 'next'

function Login() {
  return null
}

export const getServerSideProps: GetServerSideProps = async ({ query }) => {
  const manageUrl = publicUrls.manage as string
  const authUrl = publicUrls.auth as string
  const manageOrigin = new URL(manageUrl)
  const redirectTo = Array.isArray(query.redirect_to)
    ? query.redirect_to[0]
    : query.redirect_to

  let target = new URL('/', manageOrigin)
  try {
    const requestedTarget = new URL(redirectTo ?? '/', manageOrigin)
    if (requestedTarget.origin === manageOrigin.origin) {
      target = requestedTarget
    }
  } catch {
    // Fall back to the manage root for malformed return targets.
  }

  return {
    redirect: {
      destination: `${authUrl}?redirectTo=${encodeURIComponent(target.toString())}`,
      permanent: false,
    },
  }
}

export default Login
