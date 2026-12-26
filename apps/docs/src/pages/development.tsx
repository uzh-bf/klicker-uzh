import Layout from '@theme/Layout'
import RoadmapTile from '../components/development/RoadmapTile'

export default function Development() {
  return (
    <Layout
      title="Roadmap"
      description="Find teaching tools, check who can use the AI features and suggest what KlickerUZH should support next."
    >
      <main>
        <header className="bg-uzh-blue text-white">
          <div className="mx-auto max-w-6xl px-6 py-12 sm:py-16">
            <h1 className="mb-5 text-4xl font-bold tracking-tight sm:text-6xl">
              KlickerUZH roadmap
            </h1>
            <p className="mb-7 max-w-2xl text-lg leading-8">
              Explore what you can use in your course, which tools need extra
              access and what we’re working on next.
            </p>
            <nav
              aria-label="Roadmap sections"
              className="flex flex-wrap gap-x-6 gap-y-3 font-semibold"
            >
              <a
                className="text-white underline underline-offset-4 hover:text-uzh-yellow"
                href="#available"
              >
                Available now
              </a>
              <a
                className="text-white underline underline-offset-4 hover:text-uzh-yellow"
                href="#ai"
              >
                AI tools and access
              </a>
              <a
                className="text-white underline underline-offset-4 hover:text-uzh-yellow"
                href="#planned"
              >
                Planned work
              </a>
              <a
                className="text-white underline underline-offset-4 hover:text-uzh-yellow"
                href="#feedback"
              >
                Suggest an improvement
              </a>
            </nav>
          </div>
        </header>
        <div className="mx-auto max-w-6xl space-y-12 px-6 py-12">
          <section id="available">
            <h2 className="mb-6 text-3xl font-bold text-uzh-darkgreen">
              Available now
            </h2>
            <RoadmapTile
              title="Live participation"
              guide={{
                href: '/tutorials/live_quiz/',
                label: 'Run a Live Quiz',
              }}
            >
              Ask a question, show the results and invite students to explain
              their choices. With{' '}
              <a href="/tutorials/live_qa/">Live Q&amp;A and Live Feedback</a>,
              students can upvote questions and tell you how they find the pace.
            </RoadmapTile>
            <RoadmapTile
              title="Independent practice"
              guide={{
                href: '/tutorials/practice_quiz/',
                label: 'Set up a Practice Quiz',
              }}
            >
              Reuse questions from your pool in quizzes students can repeat. For
              a short activity with a deadline, try{' '}
              <a href="/tutorials/microlearning/">Microlearning</a>.
            </RoadmapTile>
            <RoadmapTile
              title="Group work"
              guide={{
                href: '/tutorials/group_activity/',
                label: 'Create a Group Activity',
              }}
            >
              Let students choose their groups or assign them at random. You can
              add points and leaderboards to your course.
            </RoadmapTile>
          </section>
          <section id="ai">
            <h2 className="mb-6 text-3xl font-bold text-uzh-blue">
              AI tools and access
            </h2>
            <RoadmapTile
              title="Lecturer Assistant"
              guide={{
                href: '/tutorials/ai_assistant/',
                label: 'Use the Assistant',
              }}
            >
              Search your question pool, draft a question or improve feedback on
              answer options. Catalyst lecturers can open the Assistant when
              beta features are enabled.
            </RoadmapTile>
            <RoadmapTile
              title="Course materials"
              guide={{
                href: '/tutorials/knowledge_bases/',
                label: 'Build a knowledge base',
              }}
            >
              A knowledge base lets a chatbot cite your materials. To create
              one, you need Catalyst access, beta features enabled and AI
              approval for your account.
            </RoadmapTile>
            <RoadmapTile
              title="Question generation"
              guide={{
                href: '/tutorials/question_generation/',
                label: 'Generate and review drafts',
              }}
            >
              Generate questions or flashcards from a knowledge base and decide
              which drafts to keep. We’re enabling this feature gradually for
              accounts with AI approval.
            </RoadmapTile>
            <RoadmapTile
              title="Course chatbots"
              guide={{
                href: '/tutorials/chatbot/',
                label: 'Check access and set up a chatbot',
              }}
            >
              Eligible course owners can choose learning modes and test a
              chatbot privately. The KlickerUZH team reviews publication
              requests before students can use the{' '}
              <a href="/tutorials/course_ai_tutor/">course AI tutor</a>.
            </RoadmapTile>
          </section>
          <section id="planned">
            <h2 className="mb-6 text-3xl font-bold">Planned work</h2>
            <RoadmapTile title="Learning analytics">
              We’re exploring ways for students to track their progress and for
              lecturers to see where a class needs more practice.
            </RoadmapTile>
            <RoadmapTile title="Feedback on written answers">
              We’re investigating how AI could help students revise an
              open-ended answer by pointing out gaps in their reasoning.
            </RoadmapTile>
            <RoadmapTile title="Ideas under consideration">
              Other ideas include writing questions together, running
              experiments with polls and solving group tasks during class.
            </RoadmapTile>
          </section>
          <section id="feedback" className="bg-uzh-blue-20/35 p-7 sm:p-10">
            <h2 className="mb-3 text-3xl font-bold">
              What would help you teach?
            </h2>
            <p className="max-w-2xl leading-7">
              Tell us what you tried and what you’d like to do differently.
              Please leave out personal and course data.
            </p>
            <a
              className="inline-flex rounded-md bg-uzh-blue px-5 py-3 font-semibold text-white hover:bg-uzh-blue-80 hover:text-white"
              href="https://klicker-uzh.feedback.df-app.ch/"
            >
              Suggest an improvement or report a problem
            </a>
          </section>
          <footer className="flex flex-wrap items-center gap-6 text-sm text-slate-600">
            <img
              src="/img/logos/logo_swissuniversities.png"
              className="h-9"
              alt="swissuniversities"
            />
            <img
              src="/img/logos/logo_uzh.jpeg"
              className="h-10"
              alt="University of Zurich"
            />
            <p className="m-0 max-w-lg">
              KlickerUZH received support from swissuniversities and the
              Teaching Center at the University of Zurich’s Department of
              Finance.
            </p>
            <p className="m-0">Reviewed December 2026</p>
          </footer>
        </div>
      </main>
    </Layout>
  )
}
