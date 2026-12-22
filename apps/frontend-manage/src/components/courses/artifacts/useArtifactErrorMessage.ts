import { ApolloError } from '@apollo/client'
import { useTranslations } from 'next-intl'

const EXPLAINED = {
  ARTIFACT_ALREADY_ADDED: 'alreadyAdded',
  ARTIFACT_INVALID_CONTENT: 'invalidContent',
  ARTIFACT_TOO_LARGE: 'tooLarge',
  ARTIFACT_LIMIT_REACHED: 'limitReached',
  ARTIFACT_NOT_FOUND: 'notFound',
  ARTIFACT_HAND_IN_CHANGED: 'handInChanged',
} as const

function useArtifactErrorMessage() {
  const t = useTranslations()
  return (error: unknown) => {
    const code =
      error instanceof ApolloError
        ? error.graphQLErrors[0]?.extensions?.code
        : undefined
    const key = EXPLAINED[code as keyof typeof EXPLAINED] ?? 'unavailable'
    return t(`manage.artifacts.errors.${key}`)
  }
}

export default useArtifactErrorMessage
