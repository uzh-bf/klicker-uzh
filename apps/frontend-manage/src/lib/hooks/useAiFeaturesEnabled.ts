import { useFeatureFlag } from '@klicker-uzh/feature-flags/react'
import { UserLoginScope } from '@klicker-uzh/graphql/dist/ops'
import { useManageAiCapability } from '../../components/featureFlags/ManageFeatureFlagProvider'

/**
 * Compatibility boolean for callers that only need to render the fully
 * enabled AI surface. The root Manage capability provider owns the query and
 * keeps temporary GrowthBook failures separate from explicit denial.
 */
export function useAiFeaturesEnabled(): boolean {
  return useManageAiCapability().state === 'enabled'
}

export function useChatbotAuthoringAccess(
  catalyst: boolean | null | undefined,
  scope: UserLoginScope | null | undefined
) {
  const { state: aiCapability, betaEnabled } = useManageAiCapability()
  const aiBetaEnabled = useFeatureFlag('ai-beta')
  const showBroaderAi =
    aiCapability === 'enabled' || aiCapability === 'temporarilyUnavailable'
  const canAuthorChatbots =
    showBroaderAi &&
    aiBetaEnabled &&
    betaEnabled &&
    catalyst === true &&
    (scope === UserLoginScope.FullAccess ||
      scope === UserLoginScope.AccountOwner)

  return { aiCapability, showBroaderAi, canAuthorChatbots }
}
