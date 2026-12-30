import { publicUrls } from '@klicker-uzh/shared-components/src/deployment/publicUrls'
import { useRouter } from 'next/router'
import { useEffect } from 'react'

function Login() {
  const router = useRouter()

  useEffect(() => {
    let origin = '/'
    const urlParams = new URLSearchParams(window?.location?.search)
    if (urlParams?.get('redirect_to')) {
      origin = decodeURIComponent(urlParams.get('redirect_to') as string)
    }

    const redirection = encodeURIComponent(
      `${publicUrls.control as string}${origin}`
    )

    router.push(`${publicUrls.auth}?redirectTo=${redirection}`)
  })

  return null
}

export default Login
