import { type ApolloCache, useQuery } from '@apollo/client'
import {
  GetAnswerCollectionsInfoDocument,
  GetCatalogCollectionInfoDocument,
  GetCatalogObjectsDocument,
  GetCatalogSharingRequestsDocument,
  GetDerivedObjectPermissionsDocument,
  GetObjectPermissionsDocument,
  ObjectType,
  PermissionInfo,
} from '@klicker-uzh/graphql/dist/ops'

export function isAiResource(objectType: ObjectType) {
  return objectType === ObjectType.Kb || objectType === ObjectType.Chatbot
}

// A group grant may affect the caller, including when a different admin
// created it. Invalidate every page/filter and let active views use their
// current variables. An inactive view must check again when reopened.
export function invalidateSharedResource(
  cache: ApolloCache<unknown>,
  objectType: ObjectType,
  objectId: string | number
) {
  if (!isAiResource(objectType)) return
  cache.evict({ fieldName: 'getChatbotsInfo' })
  cache.evict({ fieldName: 'getKbChatbotBindings' })
  if (objectType === ObjectType.Kb) {
    cache.evict({ fieldName: 'getUserKbsConnection' })
    cache.evict({ fieldName: 'getKb', args: { id: String(objectId) } })
  }
}

export function sharingRefetchQueries({
  objectType,
  objectId,
  catalogCollectionId,
  revoke = false,
}: {
  objectType: ObjectType
  objectId: string | number
  catalogCollectionId?: string
  revoke?: boolean
}) {
  if (isAiResource(objectType)) return []
  return [
    { query: GetCatalogSharingRequestsDocument },
    { query: GetCatalogObjectsDocument, variables: { catalogCollectionId } },
    ...(revoke
      ? [
          {
            query: GetDerivedObjectPermissionsDocument,
            variables: { objectId: String(objectId), objectType },
          },
        ]
      : []),
    ...(objectType === ObjectType.CatalogCollection
      ? [
          {
            query: GetCatalogCollectionInfoDocument,
            variables: { catalogCollectionId: objectId },
          },
        ]
      : []),
    ...(objectType === ObjectType.AnswerCollection
      ? [{ query: GetAnswerCollectionsInfoDocument }]
      : []),
  ]
}

function useObjectPermissions({
  objectId,
  objectType,
  skip,
}: {
  objectId: string | number
  objectType: ObjectType
  skip: boolean
}): {
  permissions: PermissionInfo[]
  ownerPermission?: PermissionInfo
  isOwner: boolean
  loading: boolean
  recheckManagementAccess: () => Promise<boolean>
} {
  const { data, loading, refetch } = useQuery(GetObjectPermissionsDocument, {
    variables: { objectId: String(objectId), objectType },
    skip,
    fetchPolicy: isAiResource(objectType)
      ? 'network-only'
      : 'cache-and-network',
  })

  return {
    permissions: data?.getObjectPermissions?.permissions ?? [],
    ownerPermission: data?.getObjectPermissions?.ownerPermission ?? undefined,
    isOwner: data?.getObjectPermissions?.isOwner ?? false,
    loading,
    recheckManagementAccess: async () => {
      try {
        const result = await refetch()
        return Boolean(result.data?.getObjectPermissions?.ownerPermission)
      } catch {
        return false
      }
    },
  }
}

export default useObjectPermissions
