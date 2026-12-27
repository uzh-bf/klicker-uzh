import {
  faBookOpenReader,
  faChevronDown,
  faChevronUp,
  faRepeat,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useLocalStorage } from '@uidotdev/usehooks'
import {
  ShadcnCollapsible,
  ShadcnCollapsibleContent,
  ShadcnCollapsibleTrigger,
} from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { twMerge } from 'tailwind-merge'
import LinkButton from '../common/LinkButton'
import { resetPracticeQuizLocalStorage } from './PracticeQuiz'

interface CourseCollapsibleProps {
  courseId: string
  courseName: string
  elements: { id: string; displayName: string }[]
  personalElementCount: number
  personalDueCount: number
}

function CourseCollapsible({
  courseId,
  courseName,
  elements,
  personalElementCount,
  personalDueCount,
}: CourseCollapsibleProps) {
  const t = useTranslations()
  const [stackStorage, setStackStorage] = useLocalStorage<boolean>(
    `replist-collapse-${courseId}`,
    true
  )
  const [open, setOpen] = useState(stackStorage || false)

  return (
    <div>
      <ShadcnCollapsible
        open={open}
        onOpenChange={() => {
          setOpen((prev) => !prev)
          setStackStorage((prev) => !prev)
        }}
      >
        <ShadcnCollapsibleTrigger
          className={twMerge(
            'flex w-full flex-row items-center justify-between border-b-2 text-lg font-bold text-slate-700',
            open && 'mb-2'
          )}
        >
          <div>{courseName}</div>
          <FontAwesomeIcon
            icon={open ? faChevronUp : faChevronDown}
            size="sm"
          />
        </ShadcnCollapsibleTrigger>
        <ShadcnCollapsibleContent>
          <div className="flex flex-col gap-2">
            {elements.map((element) => (
              <LinkButton
                key={element.id}
                icon={faBookOpenReader}
                href={`/course/${courseId}/practiceQuizzes/${element.id}`}
                data={{ cy: `practice-quiz-${element.displayName}` }}
                onClick={() => {
                  resetPracticeQuizLocalStorage(element.id)
                }}
              >
                {element.displayName}
              </LinkButton>
            ))}
            {personalElementCount > 0 && (
              <LinkButton
                icon={faRepeat}
                href={`/course/${courseId}/personal`}
                data={{ cy: `own-elements-course-${courseId}` }}
              >
                {t('pwa.personalElements.repetitionLink', {
                  count: personalDueCount,
                })}
              </LinkButton>
            )}
          </div>
        </ShadcnCollapsibleContent>
      </ShadcnCollapsible>
    </div>
  )
}

export default CourseCollapsible
