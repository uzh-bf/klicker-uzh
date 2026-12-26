import { useMutation, useSuspenseQuery } from '@apollo/client'
import {
  DisconnectAppDocument,
  GetConnectedAppsDocument,
} from '@klicker-uzh/graphql/dist/ops'
import { Button, Modal, Prose, toast } from '@uzh-bf/design-system'
import dayjs from 'dayjs'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import Setting from './Setting'

// The id is the only part of an app that Klicker has verified, so it is shown
// instead of the name the app chose for itself.
function describeApp(clientId: string) {
  if (!URL.canParse(clientId)) return { name: clientId, detail: null }
  const { host, pathname } = new URL(clientId)
  return { name: host, detail: `${host}${pathname}` }
}

function ConnectedAppsSettings() {
  const t = useTranslations()
  const { data } = useSuspenseQuery(GetConnectedAppsDocument, {
    fetchPolicy: 'cache-and-network',
  })
  const [disconnectApp, { loading }] = useMutation(DisconnectAppDocument, {
    refetchQueries: [GetConnectedAppsDocument],
    awaitRefetchQueries: true,
  })
  const [selected, setSelected] = useState<string | null>(null)

  if (!data.connectedApps?.length) return null

  const formatDate = (date: string) => dayjs(date).format('DD.MM.YYYY')

  return (
    <Setting title={t('manage.settings.connectedApps')}>
      <Prose className={{ root: 'mb-3 max-w-none' }}>
        {t('manage.settings.connectedAppsDescription')}
      </Prose>
      <ul className="mb-5 flex flex-col gap-1" data-cy="connected-apps">
        {data.connectedApps.map((app) => {
          const { name, detail } = describeApp(app.clientId)
          return (
            <li
              key={app.clientId}
              className="flex flex-row items-center justify-between gap-3 rounded-md border border-solid px-2.5 py-1.5 shadow-sm"
              data-cy={`connected-app-${app.clientId}`}
            >
              <div className="min-w-0">
                <div className="font-bold">{name}</div>
                {detail && (
                  <div className="break-all text-sm text-neutral-500">
                    {detail}
                  </div>
                )}
                <div className="text-sm text-neutral-500">
                  {t('manage.settings.connectedAppDates', {
                    connectedAt: formatDate(app.connectedAt),
                    lastActiveAt: formatDate(app.lastActiveAt),
                    expiresAt: app.expiresAt ? formatDate(app.expiresAt) : '-',
                  })}
                </div>
              </div>
              <Button
                destructive
                onClick={() => setSelected(app.clientId)}
                data={{ cy: `disconnect-app-${app.clientId}` }}
              >
                <Button.Label>
                  {t('manage.settings.disconnectApp')}
                </Button.Label>
              </Button>
            </li>
          )
        })}
      </ul>
      {selected && (
        <Modal
          open
          onClose={() => setSelected(null)}
          title={t('manage.settings.disconnectAppTitle', {
            name: describeApp(selected).name,
          })}
          secondaryLabel={t('shared.generic.cancel')}
          onSecondaryAction={() => setSelected(null)}
          dataSecondaryAction={{ cy: 'cancel-disconnect-app' }}
          primaryLabel={t('manage.settings.disconnectApp')}
          primaryButtonStyle="destructive"
          primaryLoading={loading}
          onPrimaryAction={async () => {
            try {
              await disconnectApp({ variables: { clientId: selected } })
              setSelected(null)
            } catch (error) {
              console.error(error)
              toast({
                type: 'error',
                message: t('manage.settings.disconnectAppFailed'),
              })
            }
          }}
          dataPrimaryAction={{ cy: 'confirm-disconnect-app' }}
          className={{ content: 'max-w-xl' }}
        >
          {t('manage.settings.disconnectAppDescription')}
        </Modal>
      )}
    </Setting>
  )
}

export default ConnectedAppsSettings
