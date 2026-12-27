import { Button } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { twMerge } from 'tailwind-merge'

// Illustrative recall one week after each self-assessment, in percent.
const RECALL_AFTER_A_WEEK = { no: 22, partially: 55, yes: 84 } as const
const ANSWERS = ['no', 'partially', 'yes'] as const

type Answer = (typeof ANSWERS)[number]

function PracticeDemo() {
  const t = useTranslations()
  const [flipped, setFlipped] = useState(false)
  const [answer, setAnswer] = useState<Answer | null>(null)

  const answerLabels: Record<Answer, string> = {
    no: t('pwa.practiceQuiz.flashcardNoResponse'),
    partially: t('pwa.practiceQuiz.flashcardPartialResponse'),
    yes: t('pwa.practiceQuiz.flashcardYesResponse'),
  }

  const ownTopic = t('pwa.studentDocs.demo.topicOwn')
  const nextRound = answer
    ? [
        { topic: t('pwa.studentDocs.demo.topicInflation'), recall: 48 },
        { topic: t('pwa.studentDocs.demo.topicPresentValue'), recall: 62 },
        { topic: t('pwa.studentDocs.demo.topicDiversification'), recall: 81 },
        { topic: ownTopic, recall: RECALL_AFTER_A_WEEK[answer] },
      ].sort((a, b) => a.recall - b.recall)
    : []

  return (
    <div
      className="flex min-h-96 flex-col rounded-lg bg-white p-5 shadow-md"
      aria-live="polite"
      data-cy="docs-practice-demo"
    >
      {answer ? (
        <>
          <h2 className="text-lg font-bold">
            {t('pwa.studentDocs.demo.nextRoundTitle')}
          </h2>
          <p className="text-slate-600">
            {t('pwa.studentDocs.demo.nextRoundDescription', {
              answer: answerLabels[answer],
            })}
          </p>
          <ol className="my-4 flex flex-col gap-3" data-cy="docs-demo-order">
            <li>
              <div className="flex justify-between gap-4">
                <span>1. {t('pwa.studentDocs.demo.topicNew')}</span>
                <span className="text-slate-600">
                  {t('pwa.studentDocs.demo.unanswered')}
                </span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-slate-200" />
            </li>
            {nextRound.map(({ topic, recall }, ix) => (
              <li
                key={topic}
                className={twMerge(topic === ownTopic && 'font-bold')}
              >
                <div className="flex justify-between gap-4">
                  <span>
                    {ix + 2}. {topic}
                  </span>
                  <span>{recall}%</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={twMerge(
                      'bg-primary-100 h-full',
                      topic === ownTopic && 'bg-secondary-100'
                    )}
                    style={{ width: `${recall}%` }}
                  />
                </div>
              </li>
            ))}
          </ol>
          <Button
            onClick={() => setAnswer(null)}
            className={{ root: 'mt-auto w-fit' }}
            data={{ cy: 'docs-demo-again' }}
          >
            {t('pwa.studentDocs.demo.again')}
          </Button>
        </>
      ) : (
        <>
          <h2 className="text-lg font-bold">
            {flipped
              ? t('pwa.practiceQuiz.studentFlashcardResponse')
              : t('pwa.studentDocs.demo.title')}
          </h2>
          <p className="my-4 flex flex-1 items-center justify-center rounded border border-slate-300 p-5 text-center text-xl">
            {flipped
              ? t('pwa.studentDocs.demo.answer')
              : t('pwa.studentDocs.demo.question')}
          </p>
          <div className="flex flex-wrap gap-2">
            {flipped ? (
              ANSWERS.map((value) => (
                <Button
                  key={value}
                  onClick={() => setAnswer(value)}
                  className={{ root: 'min-h-11 px-4' }}
                  data={{ cy: `docs-demo-${value}` }}
                >
                  {answerLabels[value]}
                </Button>
              ))
            ) : (
              <Button
                primary
                onClick={() => setFlipped(true)}
                className={{ root: 'min-h-11 px-4' }}
                data={{ cy: 'docs-demo-flip' }}
              >
                {t('pwa.studentDocs.demo.flip')}
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export default PracticeDemo
