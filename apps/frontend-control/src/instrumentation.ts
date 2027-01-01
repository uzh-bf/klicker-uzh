import { validateDeployment } from '@klicker-uzh/shared-components/src/deployment/validateDeployment'

export async function register() {
  validateDeployment('control')

  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { logger } = await import('./lib/server/logger')
    logger.info({ event: 'service.started' }, 'Control frontend started')
  }
}
