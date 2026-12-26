import { useMutation } from '@apollo/client'
import {
  ActivityType,
  CreatePracticeQuizDocument,
  EditPracticeQuizDocument,
  type Element,
  ElementOrderType,
  ElementType,
  type PracticeQuiz,
  type PublicationStatus,
} from '@klicker-uzh/graphql/dist/ops'
import {
  resolveActivityWizardMode,
  useActivityWizardRecovery,
} from '@lib/activityWizardRecovery'
import useCoursesGamificationSplit from '@lib/hooks/useCoursesGamificationSplit'
import { toast } from '@uzh-bf/design-system'
import type { FormikProps } from 'formik'
import { findIndex } from 'lodash'
import { useTranslations } from 'next-intl'
import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import * as yup from 'yup'
import type { ElementSelectCourse } from '../../ActivityCreation'
import {
  getActivityAcceptedElementTypes,
  isElementTypeAllowedByMode,
} from '../activityAcceptedElementTypes'
import CompletionStep from '../CompletionStep'
import {
  getEscapeRoomHintsFormValue,
  getEscapeRoomRulesFormValues,
  useEscapeRoomYupFields,
} from '../escapeRoomValidation'
import StackCreationStep from '../StackCreationStep'
import WizardLayout, { type PracticeQuizFormValues } from '../WizardLayout'
import PracticeQuizDescriptionStep from './PracticeQuizDescriptionStep'
import PracticeQuizInformationStep from './PracticeQuizInformationStep'
import PracticeQuizSettingsStep from './PracticeQuizSettingsStep'
import submitPracticeQuizForm from './submitPracticeQuizForm'

export interface PracticeQuizWizardStepProps {
  editMode: boolean
  formRef: any
  formData: PracticeQuizFormValues
  continueDisabled: boolean
  activeStep: number
  stepValidity: boolean[]
  validationSchema: any
  gamifiedCourses?: ElementSelectCourse[]
  nonGamifiedCourses?: ElementSelectCourse[]
  assessmentCourses?: ElementSelectCourse[]
  onSubmit?: (newValues: PracticeQuizFormValues) => Promise<void>
  setStepValidity: Dispatch<SetStateAction<boolean[]>>
  onPrevStep?: (newValues: PracticeQuizFormValues) => void
  onNextStep?: (newValues: PracticeQuizFormValues) => void
  closeWizard: () => void
}

const acceptedTypes = getActivityAcceptedElementTypes(ActivityType.PracticeQuiz)

interface PracticeQuizWizardProps {
  title: string
  courses: ElementSelectCourse[]
  closeWizard: () => void
  onEscapeRoomChange?: (isEscapeRoom: boolean) => void
  initialValues?: Omit<
    PracticeQuiz,
    'id' | 'orderType' | 'resetTimeDays' | 'status'
  > & {
    id?: string
    orderType?: string
    resetTimeDays?: number
    status?: PublicationStatus
  }
  selection: Record<number, Element>
  resetSelection: () => void
  restoreSelection: (selection: Record<number, Element>) => void
  recoverySourceId?: string
  conversion: boolean
  editMode: boolean
  duplicationMode: boolean
  escapeRoomHints: Array<{
    instanceId: number
    hint: string
    debrief?: string | null
    hints?: { text: string }[] | null
  }>
}

function PracticeQuizWizard({
  title,
  courses,
  closeWizard,
  onEscapeRoomChange,
  initialValues,
  selection,
  resetSelection,
  restoreSelection,
  recoverySourceId,
  conversion,
  editMode,
  duplicationMode,
  escapeRoomHints,
}: PracticeQuizWizardProps) {
  const t = useTranslations()

  const [isWizardCompleted, setIsWizardCompleted] = useState(false)
  const [activeStep, setActiveStep] = useState(0)
  const [stepValidity, setStepValidity] = useState<boolean[]>(
    Array(4).fill(!!initialValues)
  )
  const formRef = useRef<FormikProps<PracticeQuizFormValues>>(null)

  const { gamifiedCourses, nonGamifiedCourses, assessmentCourses } =
    useCoursesGamificationSplit({
      courseSelection: courses,
    })
  const escapeRoomYupFields = useEscapeRoomYupFields()
  const escapeRoomHintMap = new Map(
    escapeRoomHints.map((entry) => [
      entry.instanceId,
      getEscapeRoomHintsFormValue(entry),
    ])
  )
  const escapeRoomDebriefMap = new Map(
    escapeRoomHints.map((entry) => [entry.instanceId, entry.debrief ?? ''])
  )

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
    courseId: yup
      .string()
      .required(t('manage.activityWizard.practiceQuizSelectCourse')),
    order: yup
      .string()
      .required()
      .oneOf(
        Object.values(ElementOrderType),
        t('manage.activityWizard.practiceQuizOrder')
      ),
    resetTimeDays: yup
      .string()
      .required(t('manage.activityWizard.practiceQuizResetDays'))
      .matches(
        /^[0-9]+$/,
        t('manage.activityWizard.practiceQuizValidResetDays')
      ),
    ...escapeRoomYupFields,
  })

  const stackValiationSchema = yup.object().shape({
    stacks: yup
      .array()
      .of(
        yup.object().shape({
          displayName: yup.string(),
          description: yup.string(),
          elements: yup
            .array()
            .min(1, t('manage.activityWizard.minOneElementPerStack'))
            .of(
              yup.object().shape({
                id: yup.number(),
                title: yup.string(),
                type: yup
                  .string()
                  .oneOf(
                    [...acceptedTypes, ElementType.QrScan],
                    t('manage.activityWizard.practiceQuizTypes')
                  )
                  .test(
                    'elementTypeAllowedByMode',
                    t('manage.activityWizard.practiceQuizTypes'),
                    (value, context) =>
                      isElementTypeAllowedByMode(value, context)
                  ),
                hasSampleSolution: yup.boolean().when('type', {
                  is: (type: ElementType) => type !== ElementType.FreeText,
                  then: (schema) =>
                    schema.isTrue(
                      t('manage.activityWizard.elementSolutionReq')
                    ),
                }),
              })
            ),
        })
      )
      .min(1),
  })

  const formDefaultValues = {
    name: '',
    displayName: '',
    description: '',
    stacks: [
      {
        displayName: '',
        description: '',
        elements: [],
      },
    ],
    multiplier: '1',
    courseId: undefined,
    order: ElementOrderType.SpacedRepetition,
    courseStartDate: undefined,
    resetTimeDays: '6',
    isEscapeRoom: false,
    escapeRoomTimeLimit: '60',
    escapeRoomHintPenalty: '0',
    escapeRoomIntroText: '',
    ...getEscapeRoomRulesFormValues(),
  }

  const workflowItems = [
    {
      title: t('shared.generic.information'),
      tooltip: t('manage.activityWizard.practiceQuizInformation'),
      completed: stepValidity[0],
    },
    {
      title: t('shared.generic.description'),
      tooltip: t('manage.activityWizard.practiceQuizDescription'),
      completed: stepValidity[1],
    },
    {
      title: t('shared.generic.settings'),
      tooltip: t('manage.activityWizard.practiceQuizSettings'),
      tooltipDisabled: t('manage.activityWizard.checkValues'),
      completed: stepValidity[2],
    },
    {
      title: t('shared.generic.questions'),
      tooltip: t('manage.activityWizard.practiceQuizContent'),
      tooltipDisabled: t('manage.activityWizard.checkValues'),
      completed: stepValidity[3],
    },
  ]

  const [formData, setFormData] = useState<PracticeQuizFormValues>({
    name: initialValues?.name || formDefaultValues.name,
    displayName: initialValues?.displayName || formDefaultValues.displayName,
    description: initialValues?.description || formDefaultValues.description,
    stacks: initialValues?.stacks
      ? initialValues.stacks.map((stack) => ({
          displayName: stack.displayName ?? '',
          description: stack.description ?? '',
          elements: stack.elements!.map((instance) => {
            const [elementId, _] = instance.elementData.id.split('-v')

            return {
              id: parseInt(elementId, 10),
              title: instance.elementData.name,
              type: instance.elementData.type,
              hasSampleSolution:
                'options' in instance.elementData
                  ? (instance.elementData.options.hasSampleSolution ?? false)
                  : true,
              existingInstanceId: instance.id,
              duplicateInstance: duplicationMode || conversion,
              escapeRoomHint: escapeRoomHintMap.get(instance.id),
              escapeRoomDebrief: escapeRoomDebriefMap.get(instance.id),
            }
          }),
        }))
      : formDefaultValues.stacks,
    multiplier: initialValues?.pointsMultiplier
      ? String(initialValues?.pointsMultiplier)
      : formDefaultValues.multiplier,
    courseId: initialValues?.course?.id || formDefaultValues.courseId,
    order:
      (initialValues?.orderType as ElementOrderType) || formDefaultValues.order,
    courseStartDate: formDefaultValues.courseStartDate,
    resetTimeDays:
      typeof initialValues?.resetTimeDays !== 'undefined'
        ? String(initialValues?.resetTimeDays)
        : formDefaultValues.resetTimeDays,
    isEscapeRoom: !!initialValues?.escapeRoomConfig,
    escapeRoomTimeLimit: initialValues?.escapeRoomConfig?.timeLimit
      ? String(Math.round(initialValues.escapeRoomConfig.timeLimit / 60))
      : formDefaultValues.escapeRoomTimeLimit,
    escapeRoomHintPenalty:
      typeof initialValues?.escapeRoomConfig?.hintPenalty !== 'undefined' &&
      initialValues?.escapeRoomConfig?.hintPenalty !== null
        ? String(initialValues.escapeRoomConfig.hintPenalty)
        : formDefaultValues.escapeRoomHintPenalty,
    escapeRoomIntroText:
      initialValues?.escapeRoomConfig?.introText ??
      formDefaultValues.escapeRoomIntroText,
    ...getEscapeRoomRulesFormValues(initialValues?.escapeRoomConfig),
  })

  const { recoveryProps, closeWizardAndClearSnapshot } =
    useActivityWizardRecovery({
      snapshot: {
        mode: resolveActivityWizardMode({
          editMode,
          duplicationMode,
          conversionMode: conversion,
        }),
        activityType: 'PRACTICE_QUIZ',
        sourceId:
          recoverySourceId ??
          (initialValues?.id ? String(initialValues.id) : undefined),
      },
      form: { data: formData, ref: formRef, setData: setFormData },
      elements: { selected: selection, restore: restoreSelection },
      lifecycle: { isCompleted: isWizardCompleted, close: closeWizard },
    })
  // QR scan questions are only placeable in escape-room activities
  const stackAcceptedTypes = formData.isEscapeRoom
    ? [...acceptedTypes, ElementType.QrScan]
    : acceptedTypes
  // The element library beside the wizard offers QR scans only while the
  // activity is configured as an Escape Room.
  useEffect(() => {
    onEscapeRoomChange?.(!!formData.isEscapeRoom)
  }, [formData.isEscapeRoom, onEscapeRoomChange])

  const [createPracticeQuiz, { data: creationData }] = useMutation(
    CreatePracticeQuizDocument
  )
  const [editPracticeQuiz, { data: editingData }] = useMutation(
    EditPracticeQuizDocument
  )
  const handleSubmit = useCallback(
    (values: PracticeQuizFormValues) => {
      return submitPracticeQuizForm({
        id: initialValues?.id,
        previousCourseId: initialValues?.course?.id,
        values,
        editMode,
        createPracticeQuiz,
        editPracticeQuiz,
        setIsWizardCompleted,
        onError: () =>
          toast({
            type: 'error',
            message: (
              <div>
                <div>
                  {editMode
                    ? t('manage.activityWizard.practiceQuizEditingFailed')
                    : t('manage.activityWizard.practiceQuizCreationFailed')}
                </div>
                <div>{t('manage.activityWizard.considerFormErrors')}</div>
              </div>
            ),
            options: { duration: 6000 },
          }),
      })
    },
    [createPracticeQuiz, editMode, editPracticeQuiz, initialValues?.id]
  )

  const activityId =
    creationData?.createPracticeQuiz?.id ?? editingData?.editPracticeQuiz?.id
  const selectedCourseId =
    creationData?.createPracticeQuiz?.courseId ??
    editingData?.editPracticeQuiz?.courseId
  const isActivityReviewer =
    creationData?.createPracticeQuiz?.isActivityReviewer ??
    editingData?.editPracticeQuiz?.isActivityReviewer

  return (
    <WizardLayout
      title={title}
      editMode={editMode}
      activeStep={activeStep}
      setActiveStep={setActiveStep}
      disabledFrom={findIndex(stepValidity, (valid) => !valid) + 1}
      workflowItems={workflowItems}
      isCompleted={isWizardCompleted}
      {...recoveryProps}
      completionStep={
        <CompletionStep
          completionSuccessMessage={(elementName) => (
            <div>
              {editMode
                ? t.rich('manage.activityWizard.practiceQuizUpdated', {
                    b: (text) => <strong>{text}</strong>,
                    name: elementName,
                  })
                : t.rich('manage.activityWizard.practiceQuizCreated', {
                    b: (text) => <strong>{text}</strong>,
                    name: elementName,
                  })}
            </div>
          )}
          name={formData.name}
          editMode={editMode}
          previewElementHref={`${process.env.NEXT_PUBLIC_PWA_URL}/course/${selectedCourseId}/practiceQuizzes/${activityId}`}
          viewElementHref={
            isActivityReviewer
              ? `/courses/${selectedCourseId}?tab=practiceQuizzes`
              : '/activities'
          }
          onRestartForm={() => {
            setIsWizardCompleted(false)
            closeWizard()
          }}
          resetForm={() => setFormData(formDefaultValues)}
          setStepNumber={setActiveStep}
          onCloseWizard={closeWizardAndClearSnapshot}
        />
      }
      steps={[
        <PracticeQuizInformationStep
          key="practice-quiz-information-step"
          editMode={editMode}
          formRef={formRef}
          formData={formData}
          continueDisabled={
            gamifiedCourses?.length === 0 && nonGamifiedCourses?.length === 0
          }
          activeStep={activeStep}
          stepValidity={stepValidity}
          validationSchema={nameValidationSchema}
          gamifiedCourses={gamifiedCourses}
          nonGamifiedCourses={nonGamifiedCourses}
          setStepValidity={setStepValidity}
          onNextStep={(newValues: Partial<PracticeQuizFormValues>) => {
            setFormData((prev) => ({ ...prev, ...newValues }))
            setActiveStep((currentStep) => currentStep + 1)
          }}
          closeWizard={closeWizardAndClearSnapshot}
        />,
        <PracticeQuizDescriptionStep
          key="practice-quiz-description-step"
          editMode={editMode}
          formRef={formRef}
          formData={formData}
          continueDisabled={false}
          activeStep={activeStep}
          stepValidity={stepValidity}
          validationSchema={descriptionValidationSchema}
          setStepValidity={setStepValidity}
          onNextStep={(newValues: Partial<PracticeQuizFormValues>) => {
            setFormData((prev) => ({ ...prev, ...newValues }))
            setActiveStep((currentStep) => currentStep + 1)
          }}
          onPrevStep={(newValues: Partial<PracticeQuizFormValues>) => {
            setFormData((prev) => ({ ...prev, ...newValues }))
            setActiveStep((currentStep) => currentStep - 1)
          }}
          closeWizard={closeWizardAndClearSnapshot}
        />,
        <PracticeQuizSettingsStep
          key="practice-quiz-settings-step"
          editMode={editMode}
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
          onNextStep={(newValues: Partial<PracticeQuizFormValues>) => {
            setFormData((prev) => ({ ...prev, ...newValues }))
            setActiveStep((currentStep) => currentStep + 1)
          }}
          onPrevStep={(newValues: Partial<PracticeQuizFormValues>) => {
            setFormData((prev) => ({ ...prev, ...newValues }))
            setActiveStep((currentStep) => currentStep - 1)
          }}
          closeWizard={closeWizardAndClearSnapshot}
        />,
        <StackCreationStep
          key="practice-quiz-stack-step"
          editMode={editMode}
          selection={selection}
          resetSelection={resetSelection}
          acceptedTypes={stackAcceptedTypes}
          formRef={formRef}
          formData={formData}
          continueDisabled={false}
          activeStep={activeStep}
          stepValidity={stepValidity}
          validationSchema={stackValiationSchema}
          setStepValidity={setStepValidity}
          onPrevStep={(newValues: Partial<PracticeQuizFormValues>) => {
            setFormData((prev) => ({ ...prev, ...newValues }))
            setActiveStep((currentStep) => currentStep - 1)
          }}
          onSubmit={(newValues: PracticeQuizFormValues) =>
            handleSubmit({ ...formData, ...newValues })
          }
          closeWizard={closeWizardAndClearSnapshot}
        />,
      ]}
      saveFormData={() => {
        setFormData((prev) => ({ ...prev, ...formRef.current?.values }))
      }}
    />
  )
}

export default PracticeQuizWizard
