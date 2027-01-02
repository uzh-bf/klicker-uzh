import { useMutation } from '@apollo/client'
import {
  GetObjectPermissionsDocument,
  ObjectType,
  PermissionLevel,
  ShareObjectDocument,
} from '@klicker-uzh/graphql/dist/ops'
import {
  invalidateSharedResource,
  sharingRefetchQueries,
} from './useObjectPermissions'

// function to revoke the permission for a certain object
function useObjectSharing({
  objectId,
  objectType,
  catalogCollectionId,
  onSuccess,
  onError,
}: {
  objectId: string | number
  objectType: ObjectType
  catalogCollectionId?: string
  onSuccess?: () => void
  onError: () => void
}): {
  onShareObject: ({
    shortnameOrEmail,
    userGroupId,
    permissionLevel,
    propagation,
  }: {
    shortnameOrEmail?: string
    userGroupId?: number
    permissionLevel: PermissionLevel
    propagation: boolean
  }) => Promise<boolean>
  objectSharing: boolean
} {
  const [shareObject, { loading: sharingObject }] =
    useMutation(ShareObjectDocument)

  const onShareObject = async ({
    shortnameOrEmail,
    userGroupId,
    permissionLevel,
    propagation,
  }: {
    shortnameOrEmail?: string
    userGroupId?: number
    permissionLevel: PermissionLevel
    propagation: boolean
  }) => {
    try {
      const res = await shareObject({
        variables: {
          objectId: String(objectId),
          objectType,
          shortnameOrEmail:
            typeof shortnameOrEmail !== 'undefined' && shortnameOrEmail !== ''
              ? shortnameOrEmail
              : undefined,
          userGroupId:
            typeof shortnameOrEmail === 'undefined' ? userGroupId : undefined,
          permissionLevel,
          propagation,
        },
        update: (cache, { data }) => {
          // verify that the sharing action was successful
          const grant = data?.shareObject
          if (!grant) return
          invalidateSharedResource(cache, objectType, objectId)

          // update the list of permissions for the given object
          cache.updateQuery(
            {
              query: GetObjectPermissionsDocument,
              variables: { objectId: String(objectId), objectType },
            },
            (qData) => {
              if (!qData?.getObjectPermissions) return qData
              const { permissions } = qData.getObjectPermissions
              const existing = permissions.findIndex(
                (permission) => permission.permissionId === grant.permissionId
              )
              return {
                getObjectPermissions: {
                  ...qData.getObjectPermissions,
                  permissions:
                    existing < 0
                      ? [...permissions, grant]
                      : permissions.map((permission, index) =>
                          index === existing ? grant : permission
                        ),
                },
              }
            }
          )
        },
        refetchQueries: sharingRefetchQueries({
          objectId,
          objectType,
          catalogCollectionId,
        }),
      })

      if (typeof res?.data?.shareObject?.permissionId !== 'undefined') {
        onSuccess?.()
        return true
      } else {
        onError()
        return false
      }
    } catch (error) {
      console.error(error)
      onError()
      return false
    }
  }

  return {
    onShareObject,
    objectSharing: sharingObject,
  }
}

export default useObjectSharing
