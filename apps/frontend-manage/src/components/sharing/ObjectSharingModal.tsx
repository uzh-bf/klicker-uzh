import { faEye } from '@fortawesome/free-regular-svg-icons'
import { ObjectType } from '@klicker-uzh/graphql/dist/ops'
import { Button, Modal, toast } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import DerivedPermissionsTable from './DerivedPermissionsTable'
import GrantedPermissionsTable from './GrantedPermissionsTable'
import PermissionsTable from './PermissionsTable'
import PropagatedPermissionsTable from './PropagatedPermissionsTable'
import useDerivedObjectPermissions from './useDerivedObjectPermissions'
import useObjectPermissions, { isAiResource } from './useObjectPermissions'
import useObjectSharing from './useObjectSharing'
import usePermissionLevelChange from './usePermissionLevelChange'
import usePermissionRevocation from './usePermissionRevocation'

function ObjectSharingModal({
  onClose,
  objectId,
  objectType,
  objectName,
  catalogCollectionId,
  onOwnershipTransfer,
  derivedPermissionsAvailable,
  refetchElements,
  refetchActivities,
}: {
  onClose: () => void
  objectId: number | string
  objectType: ObjectType
  objectName: string
  onOwnershipTransfer: () => void
  catalogCollectionId?: string
  derivedPermissionsAvailable: boolean // flag to conditionally show derived permissions (not defined for certain objects)
  refetchElements?: () => Promise<void>
  refetchActivities?: () => Promise<void>
}) {
  const t = useTranslations()
  const [showDerivedPermissions, setShowDerivedPermissions] = useState(false)

  const onSharingSuccess = () =>
    toast({
      type: 'success',
      message: t('manage.sharing.sharingSuccessful'),
      options: { duration: 3000 },
    })

  const onSharingFailure = () =>
    toast({
      type: 'error',
      message: t('manage.sharing.sharingFailed'),
      options: { duration: 3000 },
    })

  const onRemovalFailure = () =>
    toast({
      type: 'error',
      message: t('manage.sharing.accessRemovalFailed'),
      options: { duration: 6000 },
    })

  // boolean to determine whether to show the propagation option on the permissions
  const showPropagationSetting =
    objectType === ObjectType.Course ||
    objectType === ObjectType.LiveQuiz ||
    objectType === ObjectType.PracticeQuiz ||
    objectType === ObjectType.MicroLearning ||
    objectType === ObjectType.GroupActivity

  // get all permissions that have already been granted for this object
  const {
    permissions,
    ownerPermission,
    isOwner,
    recheckManagementAccess,
    loading: permissionsLoading,
  } = useObjectPermissions({
    objectId,
    objectType,
    skip: !open,
  })

  async function closeIfManagementLost() {
    if (!isAiResource(objectType) || isOwner) return
    // Sharing can also update an existing group grant. Keep the dialog open
    // only if the server confirms the caller still has management access.
    if (!(await recheckManagementAccess())) onClose()
  }

  // get all permissions that have already been granted for this object
  const { derivedPermissions, loading: derivedPermissionsLoading } =
    useDerivedObjectPermissions({
      objectId,
      objectType,
      skip: !open || !derivedPermissionsAvailable || !showDerivedPermissions,
    })

  // mutation to change the access level of a certain permission
  const { onPermissionLevelChange, permissionChanging } =
    usePermissionLevelChange({
      objectId,
      objectType,
      catalogCollectionId,
    })

  // mutation to revoke access for a certain permission
  const { onPermissionRevocation } = usePermissionRevocation({
    objectId,
    objectType,
    catalogCollectionId,
    onError: () => onRemovalFailure(),
    refetchElements,
    refetchActivities,
  })

  // mutation to create new permission entry for answer collection
  const { onShareObject } = useObjectSharing({
    objectId,
    objectType,
    catalogCollectionId,
    onSuccess: () => onSharingSuccess(),
    onError: () => onSharingFailure(),
  })

  return (
    <Modal
      open
      fullScreen
      title={t(`manage.sharing.share${objectType}`)}
      onClose={onClose}
      dataCloseButton={{ cy: 'close-share-object' }}
      className={{ content: 'h-max max-w-5xl pb-0' }}
    >
      <div className="wrap-anywhere">
        {t.rich(`manage.sharing.infoSharing${objectType}`, {
          objectName,
          b: (text) => <b>{text}</b>,
        })}
      </div>
      <div className="my-4 min-w-0 overflow-x-auto pb-1">
        <PermissionsTable objectType={objectType} />
      </div>

      <PropagatedPermissionsTable
        objectType={objectType}
        showPropagationSetting={showPropagationSetting}
      />

      <div className="mt-8">
        <GrantedPermissionsTable
          objectId={String(objectId)}
          type={objectType}
          permissions={permissions ?? []}
          ownerPermission={ownerPermission}
          permissionsLoading={permissionsLoading}
          changeLoading={permissionChanging}
          isOwner={isOwner}
          showPropagationSetting={showPropagationSetting}
          onPermissionLevelChange={async ({
            permissionId,
            newPermissionLevel,
            newPropagation,
          }) => {
            const changed = await onPermissionLevelChange({
              permissionId,
              newPermissionLevel,
              newPropagation,
            })
            if (changed) await closeIfManagementLost()
          }}
          onPermissionRemoval={async (permissionId, isOwn) => {
            try {
              const success = await onPermissionRevocation({
                permissionId,
                isOwn,
              })
              if (success) {
                await closeIfManagementLost()
                toast({
                  type: 'success',
                  message: t('manage.sharing.accessRemovalSuccessful'),
                  options: { duration: 3000 },
                })
              } else {
                onRemovalFailure()
              }
            } catch (error) {
              onRemovalFailure()
            }
          }}
          shareObjectCallback={async (values) => {
            const shared = await onShareObject(values)
            if (shared) await closeIfManagementLost()
            return shared
          }}
          onOwnershipTransfer={onOwnershipTransfer}
        />
      </div>
      {derivedPermissionsAvailable ? (
        <div className="mt-2 flex flex-col">
          {showDerivedPermissions ? (
            <div className="mt-8">
              <DerivedPermissionsTable
                derivedPermissions={derivedPermissions ?? []}
                derivedPermissionsLoading={derivedPermissionsLoading}
                setShowDerivedPermissions={setShowDerivedPermissions}
              />
            </div>
          ) : (
            <Button
              basic
              onClick={() => setShowDerivedPermissions(true)}
              className={{
                root: 'text-primary-100 hover:text-primary-100 self-end px-3 py-0.5 text-sm',
              }}
              data={{
                cy: 'show-derived-permissions',
              }}
            >
              <Button.Icon icon={faEye} />
              <Button.Label>
                {t('manage.sharing.showDerivedPermissions')}
              </Button.Label>
            </Button>
          )}
        </div>
      ) : null}
    </Modal>
  )
}

export default ObjectSharingModal
