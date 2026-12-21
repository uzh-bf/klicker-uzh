import { useState } from 'react'

const choices = ['A guaranteed CHF 500', 'A 50% chance of CHF 1,000']

function SampleQuestion() {
  const [answer, setAnswer] = useState<string>()

  return (
    <div className="relative mx-3 -mt-16 rounded-2xl bg-white p-5 shadow-xl ring-1 ring-slate-900/10 sm:mx-8 sm:-mt-32 sm:w-96 lg:mx-0 lg:mt-0 sm:p-6 lg:absolute lg:-left-8 lg:bottom-0">
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-uzh-blue">
        <span className="size-2 rounded-full bg-uzh-red" />
        Live Quiz example
      </p>
      <p
        className="mb-4 text-xl font-bold leading-tight text-slate-950"
        id="sample-question"
      >
        You’ve won a prize. Which would you choose?
      </p>
      <fieldset
        aria-labelledby="sample-question"
        className="m-0 min-w-0 space-y-2 border-0 p-0"
      >
        {choices.map((choice, index) => (
          <button
            key={choice}
            type="button"
            aria-pressed={answer === choice}
            className="flex w-full cursor-pointer items-center gap-3 rounded-lg border border-solid border-uzh-blue-20 bg-white p-2.5 text-left text-base font-medium text-uzh-blue hover:bg-uzh-blue-20/30 focus-visible:outline-2 focus-visible:outline-offset-2 aria-pressed:border-uzh-blue aria-pressed:bg-uzh-blue aria-pressed:text-white"
            onClick={() => setAnswer(choice)}
          >
            <span
              aria-hidden="true"
              className="grid size-6 shrink-0 place-items-center rounded-full bg-uzh-blue-20 text-sm font-bold text-uzh-blue"
            >
              {index === 0 ? 'A' : 'B'}
            </span>
            {choice}
          </button>
        ))}
      </fieldset>
      <p
        aria-live="polite"
        className="mb-0 mt-4 text-sm leading-5 text-slate-600"
      >
        {answer
          ? 'Both prizes have the same expected value. What role did risk play in your choice?'
          : 'Choose an answer to try the example. Your choice stays on this page.'}
      </p>
    </div>
  )
}

export function TitleImage() {
  return (
    <header className="bg-white">
      <div className="mx-auto grid max-w-7xl items-center gap-9 px-6 py-10 sm:py-14 lg:grid-cols-2 lg:gap-20 lg:px-10 lg:py-16">
        <div>
          <p className="mb-5 font-semibold text-uzh-blue">
            KlickerUZH · University of Zurich
          </p>
          <h1 className="mb-6 text-balance text-[2.75rem] font-bold leading-[1.04] tracking-[-0.045em] text-slate-950 sm:text-6xl xl:text-[4.6rem]">
            Turn a question into{' '}
            <span className="text-uzh-blue">a discussion.</span>
          </h1>
          <p className="mb-8 max-w-lg text-lg leading-8 text-slate-700 sm:text-xl">
            Run a Live Quiz to see where your class disagrees. Reuse the
            questions for practice between sessions. In courses with an AI
            tutor, students can ask for a hint as they work.
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
            <a
              href="/tutorials/live_quiz/"
              className="rounded-lg bg-uzh-blue px-5 py-3.5 font-semibold text-white hover:bg-uzh-blue-80 hover:text-white focus-visible:outline-offset-4"
            >
              Start with a Live Quiz
            </a>
            <a
              href="#teaching-examples"
              className="font-semibold text-uzh-blue underline-offset-4"
            >
              Explore teaching examples <span aria-hidden="true">↓</span>
            </a>
          </div>
          <p className="mb-0 mt-8 text-sm leading-6 text-slate-600">
            <a
              href="/student_tutorials/student_accounts/"
              className="font-semibold text-uzh-blue underline underline-offset-4"
            >
              Joining a class?
            </a>{' '}
            Use the link or QR code from your lecturer.
          </p>
        </div>
        <div className="relative lg:pb-16">
          <img
            className="block aspect-[5/3] w-full rounded-3xl object-cover lg:aspect-[6/5] lg:object-[32%_center]"
            src="/img/landing/hero.jpg"
            alt="A student answering a KlickerUZH question on a phone"
          />
          <SampleQuestion />
        </div>
      </div>
    </header>
  )
}
