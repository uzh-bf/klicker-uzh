import { validateDeployment } from '@klicker-uzh/shared-components/src/deployment/validateDeployment'

export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') {
    return
  }

  validateDeployment('chat')

  const [{ getChatModelRegistry }, { registerLangfuseTelemetry }] =
    await Promise.all([
      import('./lib/server/chatModelRegistry'),
      import('./lib/server/langfuseTracing'),
    ])

  getChatModelRegistry()
  await registerLangfuseTelemetry()
}
