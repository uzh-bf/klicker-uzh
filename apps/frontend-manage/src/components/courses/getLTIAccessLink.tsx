import { faLink } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { publicUrls } from '@klicker-uzh/shared-components/src/deployment/publicUrls'
import { toast } from '@uzh-bf/design-system'

function getLTIAccessLink({
  t,
  name,
  href,
  label,
}: {
  t: any
  name: string
  href: string
  label?: string
}) {
  return {
    id: `copy-lti-link-${name}`,
    label: (
      <span className="text-primary-100 flex cursor-pointer flex-row items-center gap-1">
        <FontAwesomeIcon icon={faLink} size="sm" className="w-4" />
        <span>
          {t('manage.course.copyLTIAccessLink')}
          {typeof label === 'string' && ` (${label})`}
        </span>
      </span>
    ),
    onClick: async () => {
      try {
        const link = `${publicUrls.lti}?redirectTo=${href}`
        await navigator.clipboard.writeText(link)
        toast({
          type: 'success',
          message: t('manage.course.linkLTICopied'),
        })
      } catch (e) {
        console.error(e)
        toast({
          type: 'error',
          message: t('manage.course.linkLTIError'),
        })
      }
    },
    data: {
      cy: `copy-lti-link-${name}`,
    },
  }
}

export default getLTIAccessLink
