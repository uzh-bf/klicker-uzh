import Loader from '@klicker-uzh/shared-components/src/Loader'
import type { ParticipantTokenSource } from '@lib/getParticipantToken'
import useParticipantToken from '@lib/useParticipantToken'

export default function ParticipantRedirect({
  redirectTo,
  ...session
}: {
  participantToken?: string | null
  redirectTo: string
  cookiesAvailable?: boolean
  tokenSource?: ParticipantTokenSource
  relayToServer?: boolean
}) {
  useParticipantToken({ ...session, replaceTo: redirectTo })
  return <Loader />
}
