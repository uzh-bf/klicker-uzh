import { GetServerSidePropsContext } from 'next'
import ParticipantRedirect from '../../../components/ParticipantRedirect'
import { initializeApollo } from '../../../lib/apollo'
import getParticipantToken from '../../../lib/getParticipantToken'
import {
  participantRedirect,
  preserveLtiQuery,
} from '../../../lib/participantRedirect'

// page should redirect to generic account management page with LTI logic, etc. (not course specific)
export async function getServerSideProps(ctx: GetServerSidePropsContext) {
  if (typeof ctx.params?.courseId !== 'string') return { notFound: true }

  const auth = await getParticipantToken({
    apolloClient: initializeApollo(),
    courseId: ctx.params.courseId,
    ctx,
  })
  const prefix = ctx.locale ? `/${ctx.locale}` : ''
  return participantRedirect({
    destination: auth.participantToken
      ? `${prefix}/editProfile`
      : preserveLtiQuery(`${prefix}/createAccount`, ctx.query),
    relayToServer: true,
    auth,
    ctx,
  })
}

export default ParticipantRedirect
