import { validateFrontendEnvironment } from './server.mjs'

export function validateDeployment(
  app: 'auth' | 'control' | 'manage' | 'pwa' | 'chat'
) {
  try {
    if (process.env.KLICKER_ENDPOINT_MODE === 'isolated-v1') {
      validateFrontendEnvironment(app, process.env)
    } else if (process.env.KLICKER_PUBLIC_APPS !== undefined) {
      throw new Error('Isolated service settings require an isolated build')
    }
  } catch (error) {
    // Next can catch preparation failures and leave an unhealthy listener
    // running. Stop the standalone Node process before it handles traffic.
    if (process.env.NEXT_RUNTIME !== 'nodejs') throw error
    console.error(`Invalid isolated deployment settings for ${app}`)
    process.exit(1)
  }
}
