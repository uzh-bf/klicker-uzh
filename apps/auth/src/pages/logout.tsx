import { isolated } from '@klicker-uzh/shared-components/src/deployment/publicUrls'
import { signOut } from 'next-auth/react'
import { useRouter } from 'next/router'
import { useEffect } from 'react'

export default function Logout() {
  const router = useRouter()

  useEffect(() => {
    async function exec() {
      try {
        // Sign out from NextAuth first
        await signOut({ redirect: false })

        // Return to the local sign-in page in an isolated deployment
        router.push(isolated ? '/' : 'https://www.klicker.uzh.ch')
      } catch (error) {
        console.error('Error during logout:', error)
        // Still redirect even if there's an error
        router.push(isolated ? '/' : 'https://www.klicker.uzh.ch')
      }
    }
    exec()
  }, [router])

  return (
    <div className="flex h-full flex-col items-center justify-center">
      <div className="text-center">
        <h1 className="mb-4 text-2xl font-semibold">Signing Out...</h1>
        <p className="text-gray-600">
          Please wait while we sign you out and clear all sessions.
        </p>
      </div>
    </div>
  )
}
