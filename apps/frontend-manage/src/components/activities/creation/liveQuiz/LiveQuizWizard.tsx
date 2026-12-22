import { useMutation } from '@apollo/client'
import { faPlay } from '@fortawesome/free-solid-svg-icons'
import {
  CreateLiveQuizDocument,
  EditLiveQuizDocument,
  type Element,
  ElementType,
  GetUserRunningLiveQuizzesDocument,
  type LiveQuiz,
  PublicationStatus,
  StartLiveQuizDocument,
} from '@klicker-uzh/graphql/dist/ops'
import {
  LQ_DEFAULT_CORRECT_POINTS,
  LQ_DEFAULT_POINTS,
  LQ_MAX_BONUS_POINTS,
  LQ_TIME_TO_ZERO_BONUS,
} from '@klicker-uzh/shared-components/src/constants'
import {
  resolveActivityWizardMode,
  useActivityWizardRecovery,
} from '@lib/activityWizardRecovery'
import { addElementToBlocks } from '@lib/liveQuizBlocks'
import useCoursesGamificationSplit from '@lib/hooks/useCoursesGamificationSplit'
import { Button, toast } from '@uzh-bf/design-system'
import type { FormikProps } from 'formik'
import { findIndex } from 'lodash'
import { useRouter } from 'next/router'
import { useTranslations } from 'next-intl'
import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import * as yup from 'yup'
import type { ElementSelectCourse } from '../../ActivityCreation'
import CompletionStep from '../CompletionStep'
import WizardLayout, {
  type ElementInstanceFormInput,
  type LiveQuizFormValues,
} from '../WizardLayout'
import LiveQuizDescriptionStep from './LiveQuizDescriptionStep'
import LiveQuizInformationStep from './LiveQuizInformationStep'
import LiveQuizQuestionsStep from './LiveQuizQuestionsStep'
import LiveQuizSettingsStep from './LiveQuizSettingsStep'
import submitLiveQuizForm from './submitLiveQuizForm'

// flashcards are not accepted in live quizzes -> only makes sense in combination with spaced repetition / async learning
const acceptedTypes = [
  ElementType.Sc,
  ElementType.Mc,
  ElementType.Kprim,
  ElementType.Numerical,
  ElementType.FreeText,
  ElementType.Content,
  ElementType.Selection,
  ElementType.CaseStudy,
]

const QUESTIONS_STEP = 3

// connects the element creation on the library page with the open wizard
export interface LiveQuizElementCreation {
  // set by the wizard as long as created elements can be added to the quiz
  targetRef: RefObject<{
    acceptedTypes: ElementType[]
    addElement: (element: ElementInstanceFormInput, blockIx?: number) => void
  } | null>
  onCreateElement: (blockIx: number) => void
  onChooseFromLibrary: () => void
}

export interface LiveQuizWizardStepProps {
  editMode: boolean
  duplicationMode?: boolean
  formRef: any
  formData: LiveQuizFormValues
  continueDisabled: boolean
  activeStep: number
  stepValidity: boolean[]
  validationSchema: any
  gamifiedCourses?: ElementSelectCourse[]
  nonGamifiedCourses?: ElementSelectCourse[]
  assessmentCourses?: ElementSelectCourse[]
  onSubmit?: (newValues: LiveQuizFormValues) => Promise<void>
  setStepValidity: Dispatch<SetStateAction<boolean[]>>
  onNextStep?: (newValues: LiveQuizFormValues) => void
  onPrevStep?: (newValues: LiveQuizFormValues) => void
  closeWizard: () => void
}

interface LiveQuizWizardProps {
  title: string
  courses: ElementSelectCourse[]
  initialValues?: Pick<
    LiveQuiz,
    | 'id'
    | 'name'
    | 'displayName'
    | 'description'
    | 'pointsMultiplier'
    | 'defaultPoints'
    | 'defaultCorrectPoints'
    | 'maxBonusPoints'
    | 'timeToZeroBonus'
    | 'isConfusionFeedbackEnabled'
    | 'isGamificationEnabled'
    | 'isAssessmentEnabled'
    | 'pinCode'
    | 'isLiveQAEnabled'
    | 'isModerationEnabled'
    | 'blocks'
  > & { course?: { id: string } | null }
  selection: Record<number, Element>
  resetSelection: () => void
  restoreSelection: (selection: Record<number, Element>) => void
  closeWizard: () => void
  elementCreation: LiveQuizElementCreation
  editMode: boolean
  duplicationMode: boolean
}

function LiveQuizWizard({
  title,
  courses,
  initialValues,
  selection,
  resetSelection,
  restoreSelection,
  closeWizard,
  elementCreation,
  editMode,
  duplicationMode,
}: LiveQuizWizardProps) {
  const router = useRouter()
  const t = useTranslations()

  const [isWizardCompleted, setIsWizardCompleted] = useState(false)
  const [activeStep, setActiveStep] = useState(0)
  const [disabledAnnouncement, setDisabledAnnouncement] = useState<string>()
  const [stepValidity, setStepValidity] = useState<boolean[]>(
    Array(4).fill(!!initialValues)
  )
  const formRef = useRef<FormikProps<LiveQuizFormValues>>(null)

  const { gamifiedCourses, nonGamifiedCourses, assessmentCourses } =
    useCoursesGamificationSplit({
      courseSelection: courses,
    })

  const nameValidationSchema = yup.object().shape({
    name: yup.string().required(t('manage.activityWizard.activityName')),
  })

  const descriptionValidationSchema = yup.object().shape({
    displayName: yup
      .string()
      .required(t('manage.activityWizard.activityDisplayName')),
    description: yup.string(),
  })

  const settingsValidationSchema = yup.object().shape({
    multiplier: yup
      .string()
      .matches(/^[0-9]+$/, t('manage.activityWizard.validMultiplicator')),
    courseId: yup.string(),
    isGamificationEnabled: yup
      .boolean()
      .required(t('manage.activityWizard.liveQuizGamified')),
    defaultPoints: yup
      .number()
      .required(t('manage.activityWizard.liveQuizDefaultPointsReq'))
      .min(0, t('manage.activityWizard.liveQuizDefaultPointsMin')),
    defaultCorrectPoints: yup
      .number()
      .required(t('manage.activityWizard.liveQuizDefaultCorrectPointsReq'))
      .min(0, t('manage.activityWizard.liveQuizDefaultCorrectPointsMin')),
    maxBonusPoints: yup
      .number()
      .required(t('manage.activityWizard.liveQuizMaxBonusPointsReq'))
      .min(0, t('manage.activityWizard.liveQuizMaxBonusPointsMin')),
    timeToZeroBonus: yup
      .number()
      .required(t('manage.activityWizard.liveQuizTimeToZeroBonusReq'))
      .min(1, t('manage.activityWizard.liveQuizTimeToZeroBonusMin')),
  })

  const questionsValidationSchema = yup.object().shape({
    blocks: yup.array().of(
      yup.object().shape({
        elements: yup
          .array()
          .min(1, t('manage.activityWizard.minOneElementPerBlock'))
          .of(
            yup.object().shape({
              id: yup.number(),
              title: yup.string(),
              type: yup
                .string()
                .oneOf(acceptedTypes, t('manage.activityWizard.liveQuizTypes')),
              hasSampleSolution: yup.boolean().nullable(),
            })
          ),
        timeLimit: yup
          .number()
          .min(1, t('manage.activityWizard.liveQuizTimeRestriction')),
      })
    ),
  })

  const formDefaultValues = {
    name: '',
    displayName: '',
    description: '',
    blocks: [{ timeLimit: undefined, elements: [] }],
    courseId: 'no-course-selected',
    multiplier: '1',
    defaultPoints: LQ_DEFAULT_POINTS,
    defaultCorrectPoints: LQ_DEFAULT_CORRECT_POINTS,
    maxBonusPoints: LQ_MAX_BONUS_POINTS,
    timeToZeroBonus: LQ_TIME_TO_ZERO_BONUS,
    isGamificationEnabled: false,
    isAssessmentEnabled: false,
    isPinProtected: false,
    isConfusionFeedbackEnabled: true,
    isLiveQAEnabled: false,
    isModerationEnabled: true,
  }

  const workflowItems = [
    {
      title: t('shared.generic.information'),
      tooltip: t('manage.activityWizard.liveQuizInformation'),
      completed: stepValidity[0],
    },
    {
      title: t('shared.generic.description'),
      tooltip: t('manage.activityWizard.liveQuizDescription'),
      tooltipDisabled: t('manage.activityWizard.liveQuizDescription'),
      completed: stepValidity[1],
    },
    {
      title: t('shared.generic.settings'),
      tooltip: t('manage.activityWizard.liveQuizSettings'),
      tooltipDisabled: t('manage.activityWizard.checkValues'),
      completed: stepValidity[2],
    },
    {
      title: t('manage.activityWizard.liveQuizBlocks'),
      tooltip: t('manage.activityWizard.liveQuizDragDrop'),
      tooltipDisabled: t('manage.activityWizard.checkValues'),
      completed: stepValidity[3],
    },
  ]

  const [formData, setFormData] = useState<LiveQuizFormValues>({
    name: initialValues?.name || formDefaultValues.name,
    displayName: initialValues?.displayName || formDefaultValues.displayName,
    description: initialValues?.description || formDefaultValues.description,
    blocks: initialValues?.blocks
      ? initialValues.blocks.map((block) => ({
          timeLimit: block.timeLimit ?? undefined,
          randomSelection: block.randomSelection,
          elements: block.elements!.map((instance) => {
            const [elementId, _] = instance.elementData.id.split('-v')

            return {
              id: parseInt(elementId),
              title: instance.elementData.name,
              type: instance.elementData.type,
              hasSampleSolution:
                'options' in instance.elementData
                  ? (instance.elementData.options.hasSampleSolution ?? false)
                  : true,
              existingInstanceId: instance.id,
              duplicateInstance: duplicationMode,
            }
          }),
        }))
      : formDefaultValues.blocks,
    courseId: initialValues?.course?.id || formDefaultValues.courseId,
    multiplier: initialValues?.pointsMultiplier
      ? String(initialValues?.pointsMultiplier)
      : formDefaultValues.multiplier,
    defaultPoints:
      initialValues?.defaultPoints ?? formDefaultValues.defaultPoints,
    defaultCorrectPoints:
      initialValues?.defaultCorrectPoints ??
      formDefaultValues.defaultCorrectPoints,
    maxBonusPoints:
      initialValues?.maxBonusPoints ?? formDefaultValues.maxBonusPoints,
    timeToZeroBonus:
      initialValues?.timeToZeroBonus ?? formDefaultValues.timeToZeroBonus,
    isGamificationEnabled:
      initialValues?.isGamificationEnabled ??
      formDefaultValues.isGamificationEnabled,
    isAssessmentEnabled:
      initialValues?.isAssessmentEnabled ??
      formDefaultValues.isAssessmentEnabled,
    isPinProtected: initialValues?.pinCode ? true : false,
    isConfusionFeedbackEnabled:
      initialValues?.isConfusionFeedbackEnabled ??
      formDefaultValues.isConfusionFeedbackEnabled,
    isLiveQAEnabled:
      initialValues?.isLiveQAEnabled ?? formDefaultValues.isLiveQAEnabled,
    isModerationEnabled:
      initialValues?.isModerationEnabled ??
      formDefaultValues.isModerationEnabled,
  })

  const [editLiveQuiz, { data: editingData }] =
    useMutation(EditLiveQuizDocument)
  const [createLiveQuiz, { data: creationData }] = useMutation(
    CreateLiveQuizDocument
  )
  const [startLiveQuiz] = useMutation(StartLiveQuizDocument)

  const { recoveryProps, closeWizardAndClearSnapshot } =
    useActivityWizardRecovery({
      snapshot: {
        mode: resolveActivityWizardMode({ editMode, duplicationMode }),
        activityType: 'LIVE_QUIZ',
        sourceId: initialValues?.id ? String(initialValues.id) : undefined,
      },
      form: { data: formData, ref: formRef, setData: setFormData },
      elements: { selected: selection, restore: restoreSelection },
      lifecycle: { isCompleted: isWizardCompleted, close: closeWizard },
    })

  // The mounted step owns its form state independently of the wizard data,
  // and overwrites the latter on navigation, so both have to be updated.
  const addElement = useCallback(
    (element: ElementInstanceFormInput, blockIx?: number) => {
      const form = formRef.current
      if (!form) return

      const blocks = addElementToBlocks(form.values.blocks, element, blockIx)
      form.setFieldValue('blocks', blocks)
      setFormData((prev) => ({ ...prev, blocks }))
    },
    []
  )

  // add elements that are created while the wizard is open to the quiz
  const { targetRef } = elementCreation
  useEffect(() => {
    if (isWizardCompleted) return

    targetRef.current = { acceptedTypes, addElement }

    return () => {
      targetRef.current = null
    }
  }, [addElement, isWizardCompleted, targetRef])

  // suggest the name as display name until the user enters a different one
  const suggestedDisplayName = useRef('')
  const withSuggestedDisplayName = (
    values: LiveQuizFormValues
  ): LiveQuizFormValues => {
    if (
      editMode ||
      (values.displayName &&
        values.displayName !== suggestedDisplayName.current)
    ) {
      return values
    }

    suggestedDisplayName.current = values.name
    return { ...values, displayName: values.name }
  }

  // place elements that were selected beforehand into the still empty quiz
  const withSelectedElements = (
    values: LiveQuizFormValues
  ): LiveQuizFormValues => {
    if (values.blocks.some((block) => block.elements.length > 0)) return values

    return {
      ...values,
      blocks: Object.values(selection)
        .filter((element) => acceptedTypes.includes(element.type))
        .reduce(
          (blocks, element) =>
            addElementToBlocks(blocks, {
              id: element.id,
              title: element.name,
              type: element.type,
              hasSampleSolution:
                'options' in element
                  ? (element.options.hasSampleSolution ?? false)
                  : true,
              existingInstanceId: null,
              duplicateInstance: false,
            }),
          values.blocks
        ),
    }
  }

  const goToStep = (step: number, newValues?: Partial<LiveQuizFormValues>) => {
    let values = { ...formData, ...newValues }

    if (activeStep === 0) {
      values = withSuggestedDisplayName(values)
    }

    if (step === QUESTIONS_STEP && activeStep !== QUESTIONS_STEP) {
      const { blocks } = values
      values = withSelectedElements(values)

      if (values.blocks !== blocks) {
        // unsupported elements stay selected, so that they do not disappear
        restoreSelection(
          Object.fromEntries(
            Object.entries(selection).filter(
              ([, element]) => !acceptedTypes.includes(element.type)
            )
          )
        )
      }
    }

    setFormData(values)
    setActiveStep(step)
  }

  const handleSubmit = useCallback(
    (values: LiveQuizFormValues) => {
      return submitLiveQuizForm({
        id: initialValues?.id,
        previousCourseId: initialValues?.course?.id,
        editMode,
        values,
        createLiveQuiz,
        editLiveQuiz,
        setIsWizardCompleted,
        onError: () =>
          toast({
            type: 'error',
            message: (
              <div>
                <div>
                  {editMode
                    ? t('manage.activityWizard.liveQuizEditingFailed')
                    : t('manage.activityWizard.liveQuizCreationFailed')}
                </div>
                <div>{t('manage.activityWizard.considerFormErrors')}</div>
              </div>
            ),
            options: { duration: 6000 },
          }),
      })
    },
    [createLiveQuiz, editMode, editLiveQuiz, initialValues?.id]
  )

  const isActivityReviewer =
    creationData?.createLiveQuiz?.isActivityReviewer ??
    editingData?.editLiveQuiz?.isActivityReviewer
  const selectedCourseId =
    creationData?.createLiveQuiz?.courseId ??
    editingData?.editLiveQuiz?.courseId

  const wizardLayout = (
    <WizardLayout
      title={title}
      editMode={editMode}
      activeStep={activeStep}
      setActiveStep={(step) => goToStep(step, formRef.current?.values)}
      disabledFrom={findIndex(stepValidity, (valid) => !valid) + 1}
      workflowItems={workflowItems}
      isCompleted={isWizardCompleted}
      {...recoveryProps}
      completionStep={
        <CompletionStep
          completionSuccessMessage={(elementName) => (
            <div>
              {editMode
                ? t.rich('manage.activityWizard.liveQuizUpdated', {
                    b: (text) => <strong>{text}</strong>,
                    name: elementName,
                  })
                : t.rich('manage.activityWizard.liveQuizCreated', {
                    b: (text) => <strong>{text}</strong>,
                    name: elementName,
                  })}
            </div>
          )}
          name={formData.name}
          editMode={editMode}
          viewElementHref={
            isActivityReviewer && selectedCourseId
              ? `/courses/${selectedCourseId}?tab=liveQuizzes`
              : '/activities'
          }
          onRestartForm={() => {
            setIsWizardCompleted(false)
            closeWizard()
          }}
          resetForm={() => setFormData(formDefaultValues)}
          setStepNumber={setActiveStep}
          onCloseWizard={closeWizardAndClearSnapshot}
        >
          {creationData?.createLiveQuiz?.id || editingData?.editLiveQuiz?.id ? (
            <Button
              data={{ cy: 'quick-start' }}
              onClick={async () => {
                const result = await startLiveQuiz({
                  variables: {
                    id:
                      creationData?.createLiveQuiz?.id ??
                      editingData!.editLiveQuiz!.id,
                  },
                  update(cache, { data: res }) {
                    // return early if the mutation failed
                    if (!res?.startLiveQuiz) return

                    cache.updateQuery(
                      { query: GetUserRunningLiveQuizzesDocument },
                      (data) => {
                        // if no data is present, return early
                        if (!data?.userRunningLiveQuizzes) return data

                        // add the new live quiz to the existing list
                        return {
                          userRunningLiveQuizzes: [
                            ...data.userRunningLiveQuizzes,
                            {
                              id: res.startLiveQuiz!.id,
                              name: res.startLiveQuiz!.name,
                            },
                          ],
                        }
                      }
                    )
                  },
                  optimisticResponse: {
                    startLiveQuiz: {
                      __typename: 'LiveQuizMeta',
                      id:
                        creationData?.createLiveQuiz?.id ??
                        editingData!.editLiveQuiz!.id,
                      name:
                        creationData?.createLiveQuiz?.name ??
                        editingData!.editLiveQuiz!.name,
                      status: PublicationStatus.Published,
                    },
                  },
                }).catch(() => null)

                if (!result?.data?.startLiveQuiz) {
                  toast({
                    type: 'error',
                    message: t('manage.activityWizard.liveQuizStartFailed'),
                    options: { duration: 6000 },
                  })
                  return
                }

                router.push(
                  `/quizzes/${creationData?.createLiveQuiz?.id ?? editingData?.editLiveQuiz?.id}/cockpit`
                )
              }}
            >
              <Button.Icon icon={faPlay} />
              <Button.Label>
                {t('manage.activityWizard.liveQuizStartNow')}
              </Button.Label>
            </Button>
          ) : null}
        </CompletionStep>
      }
      steps={[
        <LiveQuizInformationStep
          key="live-quiz-information-step"
          editMode={editMode}
          formRef={formRef}
          formData={formData}
          continueDisabled={false}
          activeStep={activeStep}
          stepValidity={stepValidity}
          validationSchema={nameValidationSchema}
          setStepValidity={setStepValidity}
          onNextStep={(newValues: Partial<LiveQuizFormValues>) =>
            goToStep(activeStep + 1, newValues)
          }
          closeWizard={closeWizardAndClearSnapshot}
        />,
        <LiveQuizDescriptionStep
          key="live-quiz-description-step"
          editMode={editMode}
          formRef={formRef}
          formData={formData}
          continueDisabled={false}
          activeStep={activeStep}
          stepValidity={stepValidity}
          validationSchema={descriptionValidationSchema}
          setStepValidity={setStepValidity}
          onNextStep={(newValues: Partial<LiveQuizFormValues>) =>
            goToStep(activeStep + 1, newValues)
          }
          onPrevStep={(newValues: Partial<LiveQuizFormValues>) => {
            setFormData((prev) => ({ ...prev, ...newValues }))
            setActiveStep((currentStep) => currentStep - 1)
          }}
          closeWizard={closeWizardAndClearSnapshot}
        />,
        <LiveQuizSettingsStep
          key="live-quiz-settings-step"
          editMode={editMode}
          duplicationMode={duplicationMode}
          formRef={formRef}
          formData={formData}
          continueDisabled={false}
          activeStep={activeStep}
          stepValidity={stepValidity}
          validationSchema={settingsValidationSchema}
          gamifiedCourses={gamifiedCourses}
          nonGamifiedCourses={nonGamifiedCourses}
          assessmentCourses={assessmentCourses}
          setStepValidity={setStepValidity}
          onNextStep={(newValues: Partial<LiveQuizFormValues>) =>
            goToStep(activeStep + 1, newValues)
          }
          onPrevStep={(newValues: Partial<LiveQuizFormValues>) => {
            setFormData((prev) => ({ ...prev, ...newValues }))
            setActiveStep((currentStep) => currentStep - 1)
          }}
          closeWizard={closeWizardAndClearSnapshot}
        />,
        <LiveQuizQuestionsStep
          key="live-quiz-questions-step"
          editMode={editMode}
          selection={selection}
          resetSelection={resetSelection}
          onCreateElement={elementCreation.onCreateElement}
          onChooseFromLibrary={elementCreation.onChooseFromLibrary}
          formRef={formRef}
          formData={formData}
          acceptedTypes={acceptedTypes}
          continueDisabled={false}
          activeStep={activeStep}
          stepValidity={stepValidity}
          validationSchema={questionsValidationSchema}
          setStepValidity={setStepValidity}
          onDisabledReasonChange={setDisabledAnnouncement}
          onSubmit={(newValues: LiveQuizFormValues) =>
            handleSubmit({ ...formData, ...newValues })
          }
          onPrevStep={(newValues: Partial<LiveQuizFormValues>) => {
            setFormData((prev) => ({ ...prev, ...newValues }))
            setActiveStep((currentStep) => currentStep - 1)
          }}
          closeWizard={closeWizardAndClearSnapshot}
        />,
      ]}
      saveFormData={() => {
        setFormData((prev) => ({ ...prev, ...formRef.current?.values }))
      }}
    />
  )

  return (
    <>
      <div
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-cy="activity-creation-disabled-announcement"
      >
        {disabledAnnouncement}
      </div>
      {wizardLayout}
    </>
  )
}

export default LiveQuizWizard
