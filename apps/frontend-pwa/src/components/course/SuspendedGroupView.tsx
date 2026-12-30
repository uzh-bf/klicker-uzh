import {
  QueryRef,
  SubscribeToMoreFunction,
  useMutation,
  useReadQuery,
  useSuspenseQuery,
} from '@apollo/client'
import { faPaperPlane } from '@fortawesome/free-solid-svg-icons'
import {
  AddMessageToGroupDocument,
  Exact,
  GetCourseGroupActivitiesQuery,
  GetCourseOverviewDataDocument,
  GetGroupActivityInstancesDocument,
  GroupActivityInstance,
  GroupMessage,
  LeaveParticipantGroupDocument,
  Participant,
  ParticipantGroup,
  Participation,
  Scalars,
} from '@klicker-uzh/graphql/dist/ops'
import { publicUrls } from '@klicker-uzh/shared-components/src/deployment/publicUrls'
import Leaderboard from '@klicker-uzh/shared-components/src/Leaderboard'
import {
  Button,
  FormikTextareaField,
  H3,
  TabContent,
  UserNotification,
} from '@uzh-bf/design-system'
import dayjs from 'dayjs'
import { Form, Formik } from 'formik'
import { useTranslations } from 'next-intl'
import Image from 'next/image'
import Rank1Img from 'public/rank1.svg'
import Rank2Img from 'public/rank2.svg'
import Rank3Img from 'public/rank3.svg'
import { prop, sortBy } from 'remeda'
import { twMerge } from 'tailwind-merge'
import * as Yup from 'yup'
import GroupActivityList from '../groupActivity/GroupActivityList'
import GroupActivityListSubscriber from '../groupActivity/GroupActivityListSubscriber'
import GroupVisualization from '../participant/groups/GroupVisualization'
import EditableGroupName from './EditableGroupName'

interface SuspendedGroupViewProps {
  group: Omit<ParticipantGroup, 'participants' | 'messages'> & {
    participants?:
      | Pick<Participant, 'id' | 'username' | 'score' | 'rank' | 'level'>[]
      | null
    messages?:
      | (Pick<GroupMessage, 'id' | 'content' | 'createdAt'> & {
          participant: Pick<Participant, 'id' | 'username' | 'avatar'>
        })[]
      | null
  }
  participation: Omit<Participation, 'completedMicroLearnings'>
  participant: Omit<Participant, 'isActive' | 'locale' | 'participantGroups'>
  courseId: string
  maxGroupSize: number
  groupDeadlineDate: string
  isGroupDeadlinePassed: boolean
  groupActivityQueryRef: QueryRef<GetCourseGroupActivitiesQuery>
  setSelectedTab: (value: string) => void
  subscribeActivityList: SubscribeToMoreFunction<
    GetCourseGroupActivitiesQuery,
    Exact<{
      courseId: Scalars['String']['input']
    }>
  >
}

function SuspendedGroupView({
  group,
  participation,
  participant,
  courseId,
  maxGroupSize,
  groupDeadlineDate,
  isGroupDeadlinePassed,
  groupActivityQueryRef,
  setSelectedTab,
  subscribeActivityList,
}: SuspendedGroupViewProps) {
  const t = useTranslations()
  const [leaveParticipantGroup] = useMutation(LeaveParticipantGroupDocument)
  const [addMessageToGroup] = useMutation(AddMessageToGroupDocument)

  const { data: groupActivitiesData } = useReadQuery(groupActivityQueryRef)
  const { data: rawActivityInstances } = useSuspenseQuery(
    GetGroupActivityInstancesDocument,
    {
      variables: { courseId, groupId: group.id },
    }
  )

  const groupActivities = groupActivitiesData?.groupActivities ?? []
  const groupActivityInstances =
    rawActivityInstances.groupActivityInstances?.reduce<
      Record<string, GroupActivityInstance>
    >((acc, groupActivityInstance) => {
      return {
        ...acc,
        [groupActivityInstance.groupActivityId]: groupActivityInstance,
      }
    }, {}) ?? {}

  return (
    <TabContent key={group.id} value={group.id} className={{ root: 'md:px-4' }}>
      <GroupActivityListSubscriber
        courseId={courseId}
        subscribeToMore={subscribeActivityList}
      />
      <div className="flex flex-col gap-2">
        <div className="flex flex-row flex-wrap gap-4">
          <div className="flex flex-1 flex-col">
            <EditableGroupName groupId={group.id} groupName={group.name} />
            {(!participation.isActive ||
              group.participants!.length === 1 ||
              group.participants!.length === maxGroupSize) && (
              <div className="mb-2 flex flex-col gap-2">
                {!participation.isActive && (
                  <UserNotification
                    type="warning"
                    message={t('pwa.groupActivity.joinLeaderboard')}
                  />
                )}
                {group.participants!.length === 1 && (
                  <UserNotification
                    type="info"
                    message={t(
                      'pwa.groupActivity.singleParticipantAutomaticAssignment',
                      {
                        groupFormationDeadline:
                          dayjs(groupDeadlineDate).format('DD.MM.YYYY HH:mm'),
                      }
                    )}
                  />
                )}
                {group.participants!.length === maxGroupSize && (
                  <UserNotification
                    type="info"
                    message={t('pwa.groupActivity.maxNumberOfGroupMembers')}
                  />
                )}
              </div>
            )}
            <div className="mb-1 self-end text-sm italic">
              {t('pwa.groupActivity.nOfMaxParticipants', {
                numParticipants: group.participants!.length,
                maxParticipants: maxGroupSize,
              })}
            </div>
            <Leaderboard
              leaderboard={sortBy(
                group.participants!.map((participant) => {
                  return {
                    ...participant,
                    score: participant.score ?? 0,
                    rank: participant.rank ?? 1,
                    level: participant.level ?? 1,
                  }
                }) ?? [],
                [prop('rank'), 'asc']
              )}
              participant={participant}
              onLeave={
                isGroupDeadlinePassed
                  ? undefined
                  : () => {
                      leaveParticipantGroup({
                        variables: { courseId, groupId: group.id },
                        update: (cache, { data }) => {
                          // verify that leaving the group was successful
                          if (!data?.leaveParticipantGroup) return

                          // update the course overview to not list this group anymore
                          cache.updateQuery(
                            {
                              query: GetCourseOverviewDataDocument,
                              variables: { courseId },
                            },
                            (qData) => {
                              if (!qData?.participantGroups) return qData

                              return {
                                ...qData,
                                participantGroups:
                                  qData.participantGroups.filter(
                                    (g) =>
                                      g.id !== data.leaveParticipantGroup!.id
                                  ),
                              }
                            }
                          )
                        },
                      })

                      setSelectedTab('global')
                    }
              }
              hidePodium
              podiumImgSrc={{
                rank1: Rank1Img,
                rank2: Rank2Img,
                rank3: Rank3Img,
              }}
            />
            <div className="mt-6 w-60 self-end text-sm text-slate-600">
              <div className="flex flex-row justify-between">
                <div>{t('pwa.courses.membersScore')}</div>
                <div>{group.averageMemberScore}</div>
              </div>
              <div className="flex flex-row justify-between">
                <div>{t('pwa.courses.groupActivityScore')}</div>
                <div>{group.groupActivityScore}</div>
              </div>
              <div className="flex flex-row justify-between font-bold">
                <div>{t('pwa.courses.totalScore')}</div>
                <div>{group.score}</div>
              </div>
            </div>
          </div>
          <div className="flex flex-1 flex-col items-center md:flex-none">
            <H3 className={{ root: 'self-end' }}>{group.code}</H3>
            <GroupVisualization
              groupName={group.name}
              participants={group.participants!}
            />
          </div>
        </div>

        {(groupActivities.length ?? -1) > 0 && (
          <GroupActivityList
            groupId={group.id}
            groupActivities={groupActivities}
            groupActivityInstances={groupActivityInstances}
          />
        )}

        <div className="mt-4">
          <H3 className={{ root: 'border-b' }}>
            {t('shared.generic.groupMessages')}
          </H3>

          <div className="bg-uzh-grey-20 mt-2 rounded px-2 pb-2">
            <div
              className="mb-2 flex max-h-80 min-h-40 flex-col-reverse gap-1.5 overflow-scroll"
              data-cy="group-messages"
            >
              {group.messages?.map((message, ix) => {
                const ownMessage = message.participant.id === participant.id
                const nextMessageSameUser =
                  ix + 1 < group.messages!.length &&
                  group.messages![ix + 1]?.participant.id ===
                    message.participant.id

                return (
                  <div
                    key={message.content}
                    className={twMerge(
                      'flex w-[80%] flex-col gap-0.5 self-start',
                      ownMessage && 'self-end'
                    )}
                  >
                    {!nextMessageSameUser && (
                      <div
                        className={twMerge(
                          'mt-1.5 flex flex-row items-end gap-1 text-xs text-slate-600',
                          ownMessage && 'justify-end'
                        )}
                      >
                        {message.participant.avatar && (
                          <Image
                            key={message.participant.avatar}
                            src={
                              message.participant.avatar
                                ? `${publicUrls.avatars}/${message.participant.avatar}.svg`
                                : '/user-solid.svg'
                            }
                            alt=""
                            height={25}
                            width={25}
                            className={twMerge(
                              'order-1',
                              ownMessage && 'order-2'
                            )}
                          />
                        )}
                        <div
                          className={twMerge(
                            'order-2',
                            ownMessage && 'order-1'
                          )}
                        >
                          {message.participant.username}
                        </div>
                      </div>
                    )}
                    <div
                      className={twMerge(
                        'w-full rounded border border-gray-300 bg-white px-1 py-0.5',
                        ownMessage && 'bg-uzh-blue-20'
                      )}
                    >
                      <div className="flex flex-col">
                        <div className="text-sm">{message.content}</div>
                        <div className="self-end whitespace-nowrap text-xs text-slate-600">
                          {dayjs(message.createdAt).format('DD.MM.YYYY HH:mm')}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            <Formik
              validateOnMount
              initialValues={{
                content: '',
              }}
              validationSchema={Yup.object({
                content: Yup.string().required(t('pwa.groups.messageRequired')),
              })}
              onSubmit={async (values, { resetForm, setSubmitting }) => {
                setSubmitting(true)
                await addMessageToGroup({
                  variables: { groupId: group.id, content: values.content },
                  update: (cache, { data }) => {
                    // verify that posting the message was successful
                    if (!data?.addMessageToGroup) return

                    // add the message to the chat
                    cache.updateQuery(
                      {
                        query: GetCourseOverviewDataDocument,
                        variables: { courseId },
                      },
                      (qData) => {
                        if (!qData?.participantGroups) return qData

                        return {
                          ...qData,
                          participantGroups: qData.participantGroups.map(
                            (groups) => {
                              if (groups.id === group.id) {
                                return {
                                  ...groups,
                                  messages: [
                                    data.addMessageToGroup!, // new messages need to be added in the beginning due to reverse parsing
                                    ...(groups.messages ?? []),
                                  ],
                                }
                              }
                              return groups
                            }
                          ),
                        }
                      }
                    )
                  },
                })
                resetForm()
                setSubmitting(false)
              }}
            >
              {({ isValid, isSubmitting }) => (
                <Form className="flex flex-row items-center gap-1.5">
                  <FormikTextareaField
                    name="content"
                    className={{ input: 'bg-white text-sm' }}
                    data={{ cy: 'group-message-textarea' }}
                  />
                  <Button
                    primary
                    type="submit"
                    className={{
                      root: 'h-8 w-8 rounded-full',
                    }}
                    data={{
                      cy: 'group-message-submit',
                    }}
                    disabled={!isValid || isSubmitting}
                  >
                    <Button.Icon
                      withoutLabel
                      icon={faPaperPlane}
                      className={{ root: 'mr-0.5' }}
                    />
                  </Button>
                </Form>
              )}
            </Formik>
          </div>
        </div>
      </div>
    </TabContent>
  )
}

export default SuspendedGroupView
