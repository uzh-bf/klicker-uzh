import { PermissionLevel, SharingType } from '@klicker-uzh/graphql/dist/ops'
import { useTranslations } from 'next-intl'
import ObjectPermissionLevel from './ObjectPermissionLevel'
import SharingTypeBadge from './SharingTypeBadge'

function SharedResourceAccess({
  name,
  permissionLevel,
  ownerShortname,
}: {
  name: string
  permissionLevel?: PermissionLevel | null
  ownerShortname?: string | null
}) {
  const t = useTranslations()
  if (!permissionLevel || permissionLevel === PermissionLevel.Owner) return null

  return (
    <div className="flex flex-wrap items-center gap-1 text-sm text-gray-600">
      <ObjectPermissionLevel
        objectName={name}
        permissionLevel={permissionLevel}
      />
      <SharingTypeBadge
        sharingType={SharingType.Shared}
        className={{ root: 'h-5' }}
      />
      {ownerShortname ? (
        <span>{t('manage.resources.byOwner', { owner: ownerShortname })}</span>
      ) : null}
    </div>
  )
}

export default SharedResourceAccess
