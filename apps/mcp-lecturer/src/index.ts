import prisma from '@klicker-uzh/prisma'
import { getRuntimeSettings } from './config.js'
import { createCourseContentService } from './courseContent.js'
import { EXTERNAL_REQUEST_LIMITS } from './rateLimits.js'
import { createLecturerMcpServer } from './server.js'
import { createLecturerReadService } from './service.js'

const settings = getRuntimeSettings()
const service = {
  ...createLecturerReadService(prisma),
  ...createCourseContentService(prisma),
}
const server = createLecturerMcpServer(settings, service)

await server.start({
  httpStream: {
    endpoint: settings.mcpEndpoint,
    host: settings.host,
    // Klicker chat's MCP client still negotiates the 2025 protocol era, so
    // the server keeps answering it statelessly next to 2026-07-28 clients.
    legacy: 'stateless',
    port: settings.port,
  },
  transportType: 'httpStream',
})

console.log(
  `Lecturer MCP server listening on http://${settings.host}:${settings.port}${settings.mcpEndpoint}`
)

const { publicEndpoint } = settings
const publicServer = publicEndpoint
  ? createLecturerMcpServer(
      { ...settings, mcpEndpoint: publicEndpoint.endpoint },
      service,
      { accessTokensOnly: true, requestLimits: EXTERNAL_REQUEST_LIMITS }
    )
  : null

if (publicEndpoint && publicServer) {
  await publicServer.start({
    httpStream: {
      endpoint: publicEndpoint.endpoint,
      host: settings.host,
      legacy: 'stateless',
      port: publicEndpoint.port,
    },
    transportType: 'httpStream',
  })
  console.log(
    `Lecturer MCP server for external clients listening on http://${settings.host}:${publicEndpoint.port}${publicEndpoint.endpoint}`
  )
}

async function shutdown(signal: NodeJS.Signals) {
  console.log(`Received ${signal}, shutting down Lecturer MCP server...`)
  let exitCode = 0
  try {
    await Promise.all([server.stop(), publicServer?.stop()])
  } catch (error) {
    console.error('Error during Lecturer MCP server shutdown:', error)
    exitCode = 1
  } finally {
    process.exit(exitCode)
  }
}

process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
