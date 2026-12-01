import { useMutation, useQuery } from '@apollo/client'
import {
  type CaseStudyCaseResponse,
  type ElementStack as ElementStackData,
  ElementStackType,
  ElementType,
  FlashcardCorrectness,
  FlashcardCorrectnessType,
  GetPreviousStackEvaluationDocument,
  RespondToElementStackDocument,
  type StackFeedbackStatus,
} from '@klicker-uzh/graphql/dist/ops'
import DynamicMarkdown from '@klicker-uzh/shared-components/src/evaluation/DynamicMarkdown'
import useStudentResponse from '@klicker-uzh/shared-components/src/hooks/useStudentResponse'
import StudentElement, {
  type CaseStudyStudentResponseType,
  type StackStudentResponseType,
} from '@klicker-uzh/shared-components/src/StudentElement'
import type { ChoicesResponse } from '@klicker-uzh/types'
import { useLocalStorage } from '@uidotdev/usehooks'
import { Button, H2, UserNotification } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import useComponentVisibleCounter from '../hooks/useComponentVisibleCounter'
import useStackElementFeedbacks from '../hooks/useStackElementFeedbacks'
import ArtifactAssignment from '../microLearning/ArtifactAssignment'
import ActivityArtifactInstance from '../microLearning/ActivityArtifactInstance'
import Bookmark from './Bookmark'
import type { EmbedQuizNavigationState } from './embed'
import InstanceHeader from './InstanceHeader'

// Choices render their explanation inline. Other element types render their
// solutions in the evaluation panel, so focused feedback must show that panel.
const CHOICES_ELEMENT_TYPES = [
  ElementType.Sc,
  ElementType.Mc,
  ElementType.Kprim,
]

interface ElementStackProps {
  onOpenCourseChat?: (instanceId: number) => void
  parentId: string
  courseId: string
  embedded?: boolean
  stack: ElementStackData
  currentStep: number
  totalSteps: number
  setStepStatus?: ({
    status,
    score,
  }: {
    status: StackFeedbackStatus
    score?: number | null
  }) => void
  handleNextElement: () => void
  onAllStacksCompletion: () => void
  withParticipant?: boolean
  bookmarks?: number[] | null
  hideBookmark?: boolean
  singleSubmission?: boolean
  activityExpired?: boolean
  activityExpiredMessage?: string
  previewOnly?: boolean
  focusedPresentation?: boolean
  hostNavigation?: boolean
  hostAdvanceRequest?: number
  onHostNavigationStateChange?: (state: EmbedQuizNavigationState) => void
}

function ElementStack({
  onOpenCourseChat,
  parentId,
  courseId,
  embedded = false,
  stack,
  currentStep,
  totalSteps,
  setStepStatus,
  handleNextElement,
  onAllStacksCompletion,
  withParticipant = false,
  bookmarks,
  hideBookmark = false,
  singleSubmission = false,
  activityExpired = false,
  activityExpiredMessage,
  previewOnly = false,
  focusedPresentation = false,
  hostNavigation = false,
  hostAdvanceRequest = 0,
  onHostNavigationStateChange,
}: ElementStackProps) {
  const t = useTranslations()
  const timeRef = useRef(0)
  useComponentVisibleCounter({ timeRef })

  const embeddedButtonClass = embedded ? 'shadow-lg' : 'float-right mt-4'
  const hostAdvanceActionRef = useRef<(() => void) | null>(null)
  const lastHandledHostAdvanceRequest = useRef(hostAdvanceRequest)
  const wrapEmbedded = (node: ReactNode) =>
    embedded && !hostNavigation ? (
      <div className="sticky bottom-4 z-50 flex justify-end">{node}</div>
    ) : embedded ? null : (
      node
    )

  const [respondToElementStack, { loading: submittingResponse }] = useMutation(
    RespondToElementStackDocument
  )
  const elementFeedbacks = useStackElementFeedbacks({
    instanceIds: stack.elements?.map((element) => element.id) ?? [],
    withParticipant: withParticipant,
  })

  const [stackStorage, setStackStorage] =
    useLocalStorage<StackStudentResponseType>(
      `qi-${parentId}-${stack.id}`,
      undefined
    )

  const [studentResponse, setStudentResponse] =
    useState<StackStudentResponseType>({})

  const [openEvaluations, setOpenEvaluations] = useState<Set<number>>(new Set())

  const showMarkAsRead = useMemo(() => {
    if (
      Object.entries(studentResponse).some(
        ([key, response]) =>
          response.type === ElementType.Content &&
          typeof response.response === 'undefined' &&
          !stackStorage?.[parseInt(key)]?.response
      )
    ) {
      return true
    } else {
      return false
    }
  }, [stackStorage, studentResponse])

  const responseEntries = Object.values(studentResponse)
  const responsesInitialized = responseEntries.length > 0
  const responsesInvalid = responseEntries.some((response) => !response.valid)
  const responsesValid = responsesInitialized && !responsesInvalid
  const responseSubmissionDisabled =
    (!previewOnly && activityExpired) || responsesInvalid
  const hostNavigationState = useMemo<EmbedQuizNavigationState>(
    () =>
      typeof stackStorage !== 'undefined' && !showMarkAsRead
        ? { phase: 'feedback', canAdvance: true }
        : {
            phase: 'answering',
            canAdvance: showMarkAsRead
              ? responsesValid
              : responsesInitialized &&
                !submittingResponse &&
                !responseSubmissionDisabled,
          },
    [
      responseSubmissionDisabled,
      responsesInitialized,
      responsesValid,
      showMarkAsRead,
      stackStorage,
      submittingResponse,
    ]
  )

  useEffect(() => {
    if (!hostNavigation) return
    onHostNavigationStateChange?.(hostNavigationState)
  }, [hostNavigation, hostNavigationState, onHostNavigationStateChange])

  // initialize student responses
  useStudentResponse({
    stack,
    currentStep,
    setStudentResponse,
  })

  // if single submission is enabled, fetch the previous answer & evaluation and do not submit again
  const { data: evaluationData } = useQuery(
    GetPreviousStackEvaluationDocument,
    {
      skip: previewOnly || !singleSubmission || !!stackStorage,
      variables: {
        stackId: stack.id,
      },
    }
  )

  // if single submission is enabled, fetch the previous answer & evaluation from the database (if available)
  useEffect(() => {
    if (
      !previewOnly &&
      singleSubmission &&
      !stackStorage &&
      evaluationData?.getPreviousStackEvaluation &&
      evaluationData.getPreviousStackEvaluation.evaluations &&
      evaluationData.getPreviousStackEvaluation.evaluations.length > 0
    ) {
      const evaluations = evaluationData.getPreviousStackEvaluation.evaluations

      setStackStorage(
        evaluations.reduce<StackStudentResponseType>((acc, evaluation) => {
          const foundElement = stack.elements?.find(
            (element) => element.id === evaluation.instanceId
          )
          const commonAttributes = {
            valid: true,
            evaluation,
          }

          if (!foundElement || !evaluation.lastResponse) {
            // Handle the error, log a warning, or skip this evaluation
            console.warn(`Element with ID ${evaluation.instanceId} not found.`)
            return acc
          } else {
            const elementType = foundElement.elementType
            if (
              elementType === ElementType.Flashcard &&
              evaluation.__typename === 'FlashcardInstanceEvaluation'
            ) {
              acc[evaluation.instanceId] = {
                ...commonAttributes,
                type: elementType,
                response: evaluation.lastResponse.correctness,
              }

              return acc
            } else if (
              elementType === ElementType.Content &&
              evaluation.__typename === 'ContentInstanceEvaluation'
            ) {
              acc[evaluation.instanceId] = {
                ...commonAttributes,
                type: elementType,
                response: evaluation.lastResponse.viewed,
              }

              return acc
            } else if (
              (elementType === ElementType.Sc ||
                elementType === ElementType.Mc) &&
              evaluation.__typename === 'ChoicesInstanceEvaluation'
            ) {
              const storedChoices = evaluation.lastResponse.choices
              acc[evaluation.instanceId] = {
                ...commonAttributes,
                type: elementType,
                response: storedChoices.reduce<Record<number, boolean>>(
                  (choiceAcc, choice) => {
                    choiceAcc[choice.ix] = true
                    return choiceAcc
                  },
                  {}
                ),
              }

              return acc
            } else if (
              elementType === ElementType.Kprim &&
              evaluation.__typename === 'ChoicesInstanceEvaluation'
            ) {
              const storedChoicesIxs = evaluation.lastResponse.choices
                .filter((choice) => choice.selected)
                .map((choice) => choice.ix)
              acc[evaluation.instanceId] = {
                ...commonAttributes,
                type: elementType,
                response: {
                  0: storedChoicesIxs.includes(0),
                  1: storedChoicesIxs.includes(1),
                  2: storedChoicesIxs.includes(2),
                  3: storedChoicesIxs.includes(3),
                },
              }

              return acc
            } else if (
              (elementType === ElementType.Numerical ||
                elementType === ElementType.FreeText) &&
              (evaluation.__typename === 'FreeTextInstanceEvaluation' ||
                evaluation.__typename === 'NumericalInstanceEvaluation')
            ) {
              acc[evaluation.instanceId] = {
                ...commonAttributes,
                type: elementType,
                response: evaluation.lastResponse.value,
              }

              return acc
            } else if (
              elementType === ElementType.Selection &&
              evaluation.__typename === 'SelectionInstanceEvaluation'
            ) {
              acc[evaluation.instanceId] = {
                ...commonAttributes,
                type: elementType,
                response: evaluation.lastResponse.selection,
              }

              return acc
            } else if (
              elementType === ElementType.CaseStudy &&
              evaluation.__typename === 'CaseStudyInstanceEvaluation'
            ) {
              const lastResponseObject =
                evaluation.lastResponse.assessment.reduce<CaseStudyStudentResponseType>(
                  (caseAcc, caseObj) => {
                    caseAcc[caseObj.caseId] = caseObj.itemResponses.reduce<
                      CaseStudyStudentResponseType['']
                    >((itemAcc, item) => {
                      itemAcc[item.itemId] = item.criterionResponses.reduce<
                        CaseStudyStudentResponseType['']['']
                      >((criterionAcc, criterion) => {
                        criterionAcc[criterion.criterionId] = criterion.response
                        return criterionAcc
                      }, {})
                      return itemAcc
                    }, {})
                    return caseAcc
                  },
                  {}
                )

              acc[evaluation.instanceId] = {
                ...commonAttributes,
                type: elementType,
                response: lastResponseObject,
              }

              return acc
            }

            return acc
          }
        }, {})
      )

      // set status and score according to returned correctness
      setStudentResponse({})

      // ? if used for practice quizzes, optionally set the step status here
      // const score = evaluationData?.getPreviousStackEvaluation.score
      // const status = evaluationData?.getPreviousStackEvaluation.status
      // if (typeof setStepStatus !== 'undefined') {
      //   setStepStatus({
      //     status,
      //     score,
      //   })
      // }
    }
  }, [
    evaluationData,
    setStackStorage,
    singleSubmission,
    stack,
    stackStorage,
    previewOnly,
  ])

  const handleContinue = useCallback(() => {
    setStudentResponse({})

    if (currentStep === totalSteps) {
      onAllStacksCompletion()
    } else {
      handleNextElement()
    }
  }, [currentStep, handleNextElement, onAllStacksCompletion, totalSteps])

  const handleMarkAsRead = useCallback(() => {
    // update the read status of all content elements in studentResponse to true
    setStudentResponse((currentResponses) =>
      Object.fromEntries(
        Object.entries(currentResponses).map(([instanceId, value]) => [
          instanceId,
          value.type === ElementType.Content
            ? { ...value, response: true }
            : value,
        ])
      )
    )
  }, [])

  const handleSubmit = useCallback(async () => {
    const result = await respondToElementStack({
      variables: {
        isOwner: previewOnly,
        stackId: stack.id,
        courseId: courseId,
        stackAnswerTime: timeRef.current,
        responses: Object.entries(studentResponse).map(
          ([instanceId, value]) => {
            if (value.type === ElementType.ArtifactAssignment) {
              return {
                instanceId: Number(instanceId),
                type: value.type,
                artifactRevisionId: value.response?.revisionId,
                artifactReflection: value.response?.reflection,
              }
            }
            if (value.type === ElementType.Flashcard) {
              let responseValue: FlashcardCorrectnessType
              if (value.response === FlashcardCorrectness.Correct) {
                responseValue = FlashcardCorrectnessType.Correct
              } else if (value.response === FlashcardCorrectness.Partial) {
                responseValue = FlashcardCorrectnessType.Partial
              } else {
                responseValue = FlashcardCorrectnessType.Incorrect
              }

              return {
                instanceId: parseInt(instanceId),
                type: ElementType.Flashcard,
                flashcardResponse: responseValue,
              }
            } else if (value.type === ElementType.Content) {
              return {
                instanceId: parseInt(instanceId),
                type: ElementType.Content,
                contentReponse: value.response,
              }
            } else if (
              value.type === ElementType.Sc ||
              value.type === ElementType.Mc ||
              value.type === ElementType.Kprim
            ) {
              // convert the solution objects into integer lists
              const responseList: ChoicesResponse[] = Object.entries(
                value.response!
              )
                .filter(([, value]) => value)
                .map(([key, value]) => ({
                  ix: parseInt(key),
                  selected: value ?? false,
                }))

              return {
                instanceId: parseInt(instanceId),
                type: value.type,
                choicesResponse: responseList,
              }
            }
            // submission logic for numerical questions
            else if (value.type === ElementType.Numerical) {
              return {
                instanceId: parseInt(instanceId),
                type: ElementType.Numerical,
                numericalResponse: parseFloat(value.response!),
              }
            } else if (value.type === ElementType.FreeText) {
              return {
                instanceId: parseInt(instanceId),
                type: ElementType.FreeText,
                freeTextResponse: value.response,
              }
            } else if (value.type === ElementType.Selection) {
              return {
                instanceId: parseInt(instanceId),
                type: ElementType.Selection,
                selectionResponse: Object.values(value.response!).map(
                  (entry) =>
                    typeof entry === 'undefined' || entry === null ? -1 : entry
                ),
              }
            } else if (value.type === ElementType.CaseStudy) {
              const caseStudyResponse: CaseStudyCaseResponse[] = Object.entries(
                value.response!
              ).map(([caseId, caseResponse]) => {
                return {
                  caseId,
                  itemResponses: Object.entries(caseResponse).map(
                    ([itemId, itemResponse]) => {
                      return {
                        itemId: parseInt(itemId),
                        criterionResponses: Object.entries(
                          itemResponse
                        ).flatMap(([criterionId, criterionResponse]) => {
                          if (typeof criterionResponse === 'undefined') {
                            return []
                          }

                          return {
                            criterionId: criterionId,
                            response: criterionResponse,
                          }
                        }),
                      }
                    }
                  ),
                }
              })

              return {
                instanceId: parseInt(instanceId),
                type: value.type,
                caseStudyResponse,
              }
            } else {
              return {
                instanceId: parseInt(instanceId),
                type: value.type,
                response: value.response,
              }
            }
          }
        ),
      },
    })

    if (!result.data || !result.data?.respondToElementStack) {
      console.error('Error submitting response')
      return
    }

    setStackStorage(
      Object.entries(studentResponse).reduce<StackStudentResponseType>(
        (acc, [key, value]) => {
          return {
            ...acc,
            [key]: {
              ...value,
              ...(value.type === ElementType.ArtifactAssignment
                ? { response: undefined }
                : {}),
              evaluation: result.data!.respondToElementStack!.evaluations?.find(
                (evaluation) => evaluation.instanceId === parseInt(key)
              ),
            },
          }
        },
        {}
      )
    )

    // set status and score according to returned correctness
    const grading = result.data?.respondToElementStack
    setStudentResponse({})

    if (typeof setStepStatus !== 'undefined') {
      setStepStatus({
        status: grading.status,
        score: grading.score,
      })
    }

    // continue if stack only included content elements and/or flashcards, otherwise show evaluation
    if (
      Object.values(studentResponse).every(
        (response) =>
          response.type === ElementType.Content ||
          response.type === ElementType.Flashcard
      )
    ) {
      if (currentStep === totalSteps) {
        onAllStacksCompletion()
      } else {
        handleNextElement()
      }
    }
  }, [
    courseId,
    currentStep,
    handleNextElement,
    onAllStacksCompletion,
    previewOnly,
    respondToElementStack,
    setStackStorage,
    setStepStatus,
    stack.id,
    studentResponse,
    totalSteps,
  ])

  useEffect(() => {
    hostAdvanceActionRef.current =
      typeof stackStorage !== 'undefined' && !showMarkAsRead
        ? handleContinue
        : showMarkAsRead
          ? handleMarkAsRead
          : handleSubmit

    return () => {
      hostAdvanceActionRef.current = null
    }
  }, [
    handleContinue,
    handleMarkAsRead,
    handleSubmit,
    showMarkAsRead,
    stackStorage,
  ])

  useEffect(() => {
    if (!hostNavigation) {
      lastHandledHostAdvanceRequest.current = hostAdvanceRequest
      return
    }

    if (lastHandledHostAdvanceRequest.current === hostAdvanceRequest) return
    lastHandledHostAdvanceRequest.current = hostAdvanceRequest

    if (!hostNavigationState.canAdvance) return

    hostAdvanceActionRef.current?.()
  }, [hostAdvanceRequest, hostNavigation, hostNavigationState.canAdvance])

  return (
    <div className={focusedPresentation ? 'pb-0' : 'pb-12'}>
      <div className="w-full">
        {activityExpired && activityExpiredMessage && (
          <UserNotification
            type="error"
            message={activityExpiredMessage}
            className={{ root: 'mb-2' }}
          />
        )}

        {!focusedPresentation && (
          <>
            {!previewOnly && !hideBookmark && !embedded ? (
              <div className="flex flex-row items-center justify-between">
                <div>{stack.displayName && <H2>{stack.displayName}</H2>}</div>
                <Bookmark
                  bookmarks={bookmarks}
                  quizId={parentId === 'bookmarks' ? undefined : parentId}
                  stackId={stack.id}
                />
              </div>
            ) : (
              <div>{stack.displayName && <H2>{stack.displayName}</H2>}</div>
            )}

            {stack.description && (
              <div className="mb-4">
                <DynamicMarkdown
                  content={stack.description}
                  data={{ cy: 'element-stack-description' }}
                  withProse
                />
              </div>
            )}
          </>
        )}

        <div
          className={
            focusedPresentation
              ? 'flex flex-col gap-6'
              : 'flex flex-col gap-8 md:gap-12'
          }
        >
          {stack.elements &&
            stack.elements.length > 0 &&
            stack.elements.map((element, elementIx) => {
              return (
                <div key={`${element.id}-student`}>
                  <InstanceHeader
                    index={elementIx}
                    instanceId={element.id}
                    elementId={parseInt(element.elementData.id)}
                    name={element.elementData.name}
                    withParticipant={withParticipant}
                    previousElementFeedback={
                      withParticipant ? elementFeedbacks[element.id] : undefined
                    }
                    stackInstanceIds={
                      stack.elements?.map((element) => element.id) ?? []
                    }
                    showSeparator={
                      element.elementType === ElementType.Flashcard
                    }
                    evaluationOpen={openEvaluations.has(element.id)}
                    onToggleEvaluation={
                      embedded && stackStorage?.[element.id]?.evaluation
                        ? () =>
                            setOpenEvaluations((prev) => {
                              const next = new Set(prev)
                              if (next.has(element.id)) {
                                next.delete(element.id)
                              } else {
                                next.add(element.id)
                              }
                              return next
                            })
                        : undefined
                    }
                  />
                  {element.elementType === ElementType.ArtifactAssignment ? (
                    <ArtifactAssignment
                      onOpenCourseChat={onOpenCourseChat}
                      key={element.id}
                      instanceId={element.id}
                      handedIn={!!stackStorage}
                      content={element.elementData.content}
                      onAnswer={(revisionId, reflection) =>
                        setStudentResponse((current) => ({
                          ...current,
                          [element.id]: {
                            type: ElementType.ArtifactAssignment,
                            response: { revisionId, reflection },
                            valid: !!revisionId && !!reflection.trim(),
                          },
                        }))
                      }
                    />
                  ) : (
                    <StudentElement
                      element={element}
                      elementIx={elementIx}
                      studentResponse={studentResponse}
                      setStudentResponse={setStudentResponse}
                      stackStorage={stackStorage}
                      renderActivityArtifact={
                        stack.type === ElementStackType.Microlearning &&
                        withParticipant &&
                        !previewOnly &&
                        element.checkActivityArtifact
                          ? (elementInstanceId) => (
                              <ActivityArtifactInstance
                                elementInstanceId={elementInstanceId}
                              />
                            )
                          : undefined
                      }
                      preview={
                        embedded &&
                        (focusedPresentation
                          ? hostNavigationState.phase !== 'feedback' ||
                            CHOICES_ELEMENT_TYPES.includes(element.elementType)
                          : !openEvaluations.has(element.id))
                      }
                    />
                  )}
                </div>
              )
            })}
        </div>
      </div>

      {/* display continue button if question was already answered */}
      {typeof stackStorage !== 'undefined' && !showMarkAsRead
        ? wrapEmbedded(
            <Button
              onClick={handleContinue}
              className={{
                root: embeddedButtonClass,
              }}
              data={{ cy: 'student-stack-continue' }}
            >
              <Button.Label>
                {currentStep === totalSteps
                  ? t('shared.generic.finish')
                  : t('shared.generic.continue')}
              </Button.Label>
            </Button>
          )
        : null}

      {/* display mark all as read button, if only content elements have not been answered yet */}
      {showMarkAsRead &&
        wrapEmbedded(
          <Button
            className={{
              root: embeddedButtonClass,
            }}
            disabled={responsesInvalid}
            onClick={handleMarkAsRead}
            data={{ cy: 'practice-quiz-mark-all-as-read' }}
          >
            <Button.Label>{t('pwa.practiceQuiz.markAllAsRead')}</Button.Label>
          </Button>
        )}

      {typeof stackStorage === 'undefined' &&
        !showMarkAsRead &&
        wrapEmbedded(
          <Button
            primary
            loading={submittingResponse}
            disabled={!responsesInitialized || responseSubmissionDisabled}
            className={{
              root: embeddedButtonClass,
            }}
            onClick={handleSubmit}
            data={{ cy: 'student-stack-submit' }}
          >
            <Button.Label>{t('shared.generic.submit')}</Button.Label>
          </Button>
        )}
    </div>
  )
}

export default ElementStack
