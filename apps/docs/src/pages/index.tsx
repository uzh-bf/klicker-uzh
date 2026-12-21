import Layout from '@theme/Layout'
import { CTA } from '../components/landing/CTA'
import FeatureSection from '../components/landing/FeatureSection'
import { TitleImage } from '../components/landing/TitleImage'

function Home() {
  return (
    <Layout description="Run live quizzes, discuss responses and help students practise with KlickerUZH, an open-source teaching platform from the University of Zurich.">
      <main>
        <TitleImage />
        <FeatureSection />
        <section
          id="release-updates"
          aria-labelledby="updates-title"
          className="bg-uzh-blue text-white"
        >
          <div className="mx-auto grid max-w-7xl gap-8 px-6 py-14 lg:grid-cols-[2fr_3fr] lg:gap-20 lg:px-10 lg:py-20">
            <div>
              <h2
                id="updates-title"
                className="mb-5 text-balance text-4xl font-bold tracking-tight sm:text-5xl"
              >
                What’s new in KlickerUZH?
              </h2>
              <a
                className="font-semibold text-white underline underline-offset-4 hover:text-uzh-yellow"
                href="/development/"
              >
                View the roadmap and check access{' '}
                <span aria-hidden="true">→</span>
              </a>
            </div>
            <div className="space-y-7">
              <div>
                <h3 className="text-xl font-semibold">
                  Teaching with AI in v3.4
                </h3>
                <p className="mb-0 text-lg leading-8">
                  Turn your course materials into{' '}
                  <a
                    href="/tutorials/question_generation/"
                    className="text-white underline underline-offset-4 hover:text-uzh-yellow"
                  >
                    draft questions and flashcards
                  </a>
                  . In courses with a published chatbot, students can open the{' '}
                  <a
                    href="/tutorials/course_ai_tutor/"
                    className="text-white underline underline-offset-4 hover:text-uzh-yellow"
                  >
                    AI tutor
                  </a>{' '}
                  while they practise. Question generation is rolling out
                  gradually to lecturers with AI approval.
                </p>
              </div>
              <div className="border-0 border-t border-solid border-uzh-blue-60 pt-6">
                <h3 className="text-xl font-semibold">Introduced in v3.3</h3>
                <p className="mb-0 text-lg leading-8">
                  Students can join a gamified Live Quiz with a temporary
                  profile. You can reuse answer options in Selection and Case
                  Study questions with{' '}
                  <a
                    href="/tutorials/answer_collections/"
                    className="text-white underline underline-offset-4 hover:text-uzh-yellow"
                  >
                    Answer Collections
                  </a>
                  .
                </p>
              </div>
            </div>
          </div>
        </section>
        <div className="mx-auto max-w-6xl px-6">
          <CTA />
          <p className="mx-auto mb-12 max-w-2xl text-center leading-7 text-slate-700">
            KlickerUZH is{' '}
            <a href="https://github.com/uzh-bf/klicker-uzh">open source</a>.
            Core activities are free to use. Some tools require{' '}
            <a href="/catalyst/">Catalyst access</a> or beta participation. Read
            our <a href="/privacy_policy/">privacy policy</a>.
          </p>
        </div>
      </main>
      {/* <FeatureFocusSection
        title={'Coming Soon'}
        description={
          'Enhancing Learning Through Insightful Tracking for Lecturers and Personalized Progress Overviews for Students'
        }
        features={[
          {
            title: 'Learning Analytics',
            icon: faArrowRight,
            text: 'Track student activity, behavior, performance, and quiz results via aggregated, anonymized analytics.',
            hoverImage:
              '/img_v3/landing_page/feature/learning_analytics_lecturer.png',
          },
          {
            title: 'Integrated AI',
            icon: faArrowRight,
            text:
              'View insights into personal learning behavior and track completed course elements.\n' +
              'Access an overview of strengths and weaknesses within predefined competency frameworks (if provided by lecturers).',
            hoverImage:
              '/img_v3/landing_page/feature/learning_analytics_students.png',
          },
        ]}
      /> */}
      {/* <Team
        teamMembers={[
          {
            imgSrc:
              'https://www.df.uzh.ch/contacts/df/student-assistants/jschlapbach/photo/20220504_Schlapbach-Julius-019.jpg.jpg',
            name: 'Julius Schlapbach',
            position: '123',
          },
          {
            imgSrc:
              'https://www.df.uzh.ch/contacts/df/admin/teaching-center/rschl%C3%A4fli/photo/Schl%C3%A4fli-Roland.jpg.jpg',
            name: 'Roland Schläfli',
            position: '123',
          },
        ]}
      /> */}
    </Layout>
  )
}

export default Home
