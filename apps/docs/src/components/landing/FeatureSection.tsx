import { useState } from 'react'

const examples = [
  {
    id: 'live',
    title: 'Discuss a split vote',
    description:
      'Show the class how the votes fell on the prize question. Ask a student from each side to explain their choice, then run the vote again. Students can also ask and upvote questions in Live Q&A.',
    href: '/use_cases/live_quiz/',
    link: 'See a Live Quiz in class',
    image: '/img/live_quiz/lq_evaluation.png',
    alt: 'Live Quiz results for the prize question. More students chose the guaranteed prize than the gamble.',
  },
  {
    id: 'prepare',
    title: 'Prepare your next quiz',
    description:
      'Find a question you’ve used before or ask the Assistant to draft one. With access to AI element generation, you can also start from your course materials. Review each question before adding it to your pool.',
    href: '/tutorials/ai_assistant/',
    link: 'Explore the lecturer Assistant',
    image: '/img/ai_assistant/manage_assistant_response.png',
    alt: 'The Assistant explains question types beside a lecturer’s question pool.',
  },
  {
    id: 'practice',
    title: 'Give students another try',
    description:
      'Bring back a difficult question in a Practice Quiz so students can revisit it at their own pace. For a short task due before the next class, set a deadline with Microlearning.',
    href: '/use_cases/practice_quiz/',
    link: 'Plan a Practice Quiz',
    image: '/img/microlearning/ml_mobile_views.png',
    alt: 'A Microlearning question before submission and the feedback students see after answering.',
  },
  {
    id: 'tutor',
    title: 'Build a tutor for your course',
    description:
      'What happens to bond prices when interest rates rise? A course chatbot can guide students through the reasoning and cite sources from a connected knowledge base. Eligible course owners can try it privately before requesting publication.',
    href: '/tutorials/chatbot/',
    link: 'Set up a course chatbot',
    image: '/img/chatbot/chat_concept_map.png',
    alt: 'The course tutor explains bond prices beside a concept map of related finance topics.',
  },
]

export default function FeatureSection() {
  const [active, setActive] = useState(examples[0].id)

  return (
    <section
      id="teaching-examples"
      aria-labelledby="examples-title"
      className="bg-slate-50"
    >
      <div className="mx-auto max-w-7xl px-6 py-14 lg:px-10 lg:py-20">
        <h2
          id="examples-title"
          className="mb-8 text-3xl font-bold tracking-tight text-slate-950 sm:text-5xl"
        >
          Teaching examples
        </h2>
        <div className="relative lg:min-h-[30rem] lg:pr-[55%]">
          {examples.map((example) => {
            const open = active === example.id
            return (
              <div
                key={example.id}
                className="border-0 border-t border-solid border-slate-300"
              >
                <h3 className="m-0">
                  <button
                    type="button"
                    className="flex w-full cursor-pointer items-center justify-between gap-4 border-0 bg-transparent px-0 py-5 text-left text-xl font-semibold text-slate-900 hover:text-uzh-blue focus-visible:outline-2 focus-visible:outline-uzh-blue aria-expanded:text-uzh-blue sm:text-2xl"
                    aria-expanded={open}
                    aria-disabled={open}
                    aria-controls={example.id}
                    onClick={() => setActive(example.id)}
                  >
                    {example.title}
                    <span aria-hidden="true" className="text-2xl font-normal">
                      {open ? '↓' : '→'}
                    </span>
                  </button>
                </h3>
                <div hidden={!open} id={example.id} className="pb-6">
                  <p className="text-lg leading-8 text-slate-700">
                    {example.description}
                  </p>
                  <a
                    className="font-semibold text-uzh-blue underline underline-offset-4"
                    href={example.href}
                  >
                    {example.link} <span aria-hidden="true">→</span>
                  </a>
                  <a
                    href={example.image}
                    className="mt-6 block rounded-xl shadow-lg ring-1 ring-slate-900/10 focus-visible:outline-offset-4 lg:absolute lg:top-0 lg:right-0 lg:mt-0 lg:w-[50%]"
                  >
                    <img
                      className="block h-auto w-full rounded-xl"
                      src={example.image}
                      loading="lazy"
                      alt={example.alt}
                    />
                    <span className="sr-only">Open full size</span>
                  </a>
                </div>
              </div>
            )
          })}
        </div>
        <a
          href="/use_cases/"
          className="mt-6 inline-block font-semibold text-uzh-blue underline underline-offset-4"
        >
          Browse all teaching examples <span aria-hidden="true">→</span>
        </a>
      </div>
    </section>
  )
}
