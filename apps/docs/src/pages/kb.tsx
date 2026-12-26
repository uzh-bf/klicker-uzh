import Layout from '@theme/Layout'

function KnowledgeBase() {
  return (
    <Layout
      title="Game-Based Learning"
      description="Explore resources for game-based learning at the University of Zurich."
    >
      <div className="m-auto flex min-h-screen w-full max-w-[1300px] flex-col p-8">
        <h1 className="mb-4 text-3xl font-bold">Game-Based Learning</h1>
        <iframe
          src="https://www.gbl.uzh.ch/quartz/index"
          title="Game-Based Learning"
          className="min-h-[32rem] min-w-0 flex-1"
        />
      </div>
    </Layout>
  )
}

export default KnowledgeBase
