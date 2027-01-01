import { spawnSync } from 'node:child_process'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// An offline compatibility probe, not a second Prisma client or migrator.
// The caller provides a separately installed, reviewed toolchain. Never install
// packages in the workspace or run db sign/migrate against any database here.
const [toolchainArg, ...flags] = process.argv.slice(2)
const omitView = flags.includes('--omit-user-activities-view')
const keepScratch = flags.includes('--keep-scratch')
const allowedFlags = ['--omit-user-activities-view', '--keep-scratch']
if (!toolchainArg || flags.some((flag) => !allowedFlags.includes(flag))) {
  console.error(
    'Usage: node util/prisma8-contract-preflight.mjs <toolchain-dir> [--omit-user-activities-view] [--keep-scratch]'
  )
  process.exit(2)
}

const packageVersions = {
  prisma: '8.0.1',
  '@prisma/orm-postgres': '8.0.1',
  '@prisma/orm-framework': '8.0.1',
  '@prisma/orm-family-sql': '8.0.1',
  '@prisma/orm-target-postgres': '8.0.1',
  '@prisma/orm-toolchain': '8.0.1',
}
const toolchainModules = resolve(toolchainArg, 'node_modules')
for (const [name, expected] of Object.entries(packageVersions)) {
  const manifest = JSON.parse(
    readFileSync(join(toolchainModules, name, 'package.json'), 'utf8')
  )
  if (manifest.version !== expected) {
    throw new Error(`${name}: expected ${expected}, found ${manifest.version}`)
  }
}

const repository = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const schema = join(repository, 'packages/prisma/src/prisma/schema')
const scratch = mkdtempSync(join(tmpdir(), 'klicker-prisma8-'))
try {
  mkdirSync(join(scratch, 'schema'))
  for (const file of readdirSync(schema, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (file.isSymbolicLink()) {
      throw new Error('Unexpected symlink in Prisma schema directory')
    }
    if (file.isFile() && file.name.endsWith('.prisma')) {
      const source = join(file.parentPath, file.name)
      const target = join(scratch, 'schema', relative(schema, source))
      mkdirSync(dirname(target), { recursive: true })
      cpSync(source, target)
    }
  }
  if (omitView) {
    // A deliberately incomplete diagnostic. Keep the real SQL view and Prisma
    // 7 schema untouched. Fail closed if the named declaration changes shape.
    const quiz = join(scratch, 'schema', 'quiz.prisma')
    const text = readFileSync(quiz, 'utf8')
    const declarations = [
      ...text.matchAll(/^view UserActivities \{\n[\s\S]*?^\}/gm),
    ]
    if (declarations.length !== 1) {
      throw new Error('Expected exactly one UserActivities view declaration')
    }
    writeFileSync(quiz, text.replace(declarations[0][0], ''))
    console.warn(
      'DIAGNOSTIC ONLY: omitted UserActivities from the scratch schema'
    )
  }
  symlinkSync(toolchainModules, join(scratch, 'node_modules'), 'dir')
  writeFileSync(
    join(scratch, 'prisma.config.ts'),
    `import { definePrismaConfig } from 'prisma/config'
import { defineConfig, postgres15, postgresDriver, prisma7Schema } from '@prisma/orm-postgres/config'
export default definePrismaConfig({
  orm: defineConfig({
    contract: prisma7Schema('schema', { requiredCapabilities: [...postgres15, ...postgresDriver] }),
    output: 'output',
  }),
})
`
  )
  // Do not inherit DATABASE_URL, PG*, Infisical credentials or other secrets.
  // `contract emit` is offline and the config contains no database connection.
  const result = spawnSync(
    process.execPath,
    [
      join(toolchainModules, 'prisma', 'dist', 'prisma.js'),
      'contract',
      'emit',
      '--output-path',
      'output',
    ],
    {
      cwd: scratch,
      env: {
        HOME: scratch,
        PATH: process.env.PATH,
        TMPDIR: scratch,
        DO_NOT_TRACK: '1',
        PRISMA_DISABLE_TELEMETRY: '1',
      },
      stdio: 'inherit',
    }
  )
  if (result.error) throw result.error
  process.exitCode = result.status ?? 2
  if (omitView && result.status === 0) {
    console.warn(
      'Partial contract emitted; the full Klicker schema is not qualified'
    )
  }
} finally {
  if (keepScratch) {
    console.log(`Scratch directory retained: ${scratch}`)
  } else {
    rmSync(scratch, { recursive: true, force: true })
  }
}
