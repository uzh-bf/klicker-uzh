import { useMutation } from '@apollo/client'
import type { ParticipantAchievementInstance } from '@klicker-uzh/graphql/dist/ops'
import { AcknowledgeAchievementReceiptDocument } from '@klicker-uzh/graphql/dist/ops'
import dayjs from 'dayjs'
import Image from 'next/image'
import { useRouter } from 'next/router'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'

function ReceivedAchievementTile({
  instance,
  isSelf,
}: {
  instance: ParticipantAchievementInstance
  isSelf: boolean
}) {
  const { locale } = useRouter()
  const achievement = instance.achievement
  const t = useTranslations()
  const [acknowledgeAchievementReceipt] = useMutation(
    AcknowledgeAchievementReceiptDocument
  )
  // Public profiles do not receive the private receipt field. The label stays
  // for the whole visit, although the receipt is acknowledged right away.
  const [isNewReceipt] = useState(
    () => isSelf && instance.receiptAcknowledgedAt === null
  )
  const acknowledgementAttempted = useRef(false)

  useEffect(() => {
    if (!isNewReceipt || acknowledgementAttempted.current) return

    acknowledgementAttempted.current = true

    void acknowledgeAchievementReceipt({
      variables: { achievementInstanceId: instance.id },
      context: { skipRetry: true },
    }).catch(() => {
      // A failed acknowledgement remains pending and is retried when the
      // profile is mounted again.
    })
  }, [acknowledgeAchievementReceipt, instance.id, isNewReceipt])

  return (
    <div className="flex w-full flex-row items-center gap-4 rounded border px-3 py-2">
      <Image
        src={achievement.icon}
        width={80}
        height={80}
        alt=""
        className="contain"
      />

      <div className="flex-1">
        {isNewReceipt && (
          <div className="mb-1 text-xs font-bold text-primary">
            {t('pwa.general.newAchievementReceipt')}
          </div>
        )}
        <div className="text-sm font-bold">
          {locale === 'de' ? achievement.nameDE : achievement.nameEN}
        </div>
        <div className="text-xs">
          {locale === 'de'
            ? achievement.descriptionDE
            : achievement.descriptionEN}
        </div>
        <div className="mt-1 flex flex-row justify-between border-t pt-1 text-xs">
          <div>{instance.achievedCount}x</div>
          <div>{dayjs(instance.achievedAt).format('DD.MM.YYYY')}</div>
        </div>
      </div>
    </div>
  )
}

export default ReceivedAchievementTile
