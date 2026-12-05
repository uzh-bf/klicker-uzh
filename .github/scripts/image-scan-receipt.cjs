// Provenance receipt and policy check for the staging image scans (W5 pilot).
//
// The receipt is the machine-readable record of one scanned artifact: an
// immutable image digest, the runner architecture, the pinned action and Trivy
// engine versions, the run identity, the applied policy and the audit file
// names. This module also owns the policy decision, so the job exit code and
// the recorded policy cannot drift apart.
//
// Exit codes: 0 report evaluated (fixable findings are warnings, not
// failures), 2 configuration or report error. An unreadable report fails
// closed instead of passing.

const fs = require('node:fs')
const path = require('node:path')

const RECEIPT_SCHEMA_VERSION = 'klicker.image-scan-receipt/v1'

// Recorded in the receipt policy; the staging admission check reads it too.
const FIXABLE_FINDINGS_WARNED = 'warned-not-gating'

// Report fixable HIGH and CRITICAL vulnerabilities as warnings. Unfixed
// findings stay in the JSON report only, because no image rebuild can remove
// them today; the report is their audit source.
const FAIL_SEVERITIES = ['HIGH', 'CRITICAL']

const DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/
const GIT_SHA_PATTERN = /^[0-9a-f]{40}$/
const ENGINE_VERSION_PATTERN = /^v[0-9]+\.[0-9]+\.[0-9]+$/

function fail(message) {
  throw new Error(`image-scan-receipt: ${message}`)
}

function requiredText(label, value) {
  if (typeof value !== 'string' || value.trim() === '') {
    fail(`${label} is required`)
  }
  return value.trim()
}

function requiredRunNumber(label, value) {
  const text = value === undefined || value === null ? '' : String(value).trim()
  if (!/^[0-9]+$/.test(text) || Number(text) < 1) {
    fail(`${label} must be a positive integer`)
  }
  return text
}

function buildReceipt(input) {
  const digest = requiredText('digest', input.digest)
  if (!DIGEST_PATTERN.test(digest)) {
    fail(`digest must be a sha256 image digest, received ${digest}`)
  }

  const image = requiredText('image', input.image)
  if (!image.endsWith(`@${digest}`)) {
    fail(`image must be pinned to ${digest} instead of a mutable tag`)
  }

  const gitSha = requiredText('gitSha', input.gitSha)
  if (!GIT_SHA_PATTERN.test(gitSha)) {
    fail('gitSha must be a full commit SHA')
  }

  const engineVersion = requiredText('engineVersion', input.engineVersion)
  if (!ENGINE_VERSION_PATTERN.test(engineVersion)) {
    fail(
      `engineVersion must be a release version such as v0.74.0, received ${engineVersion}`
    )
  }

  const scannedAt =
    input.scannedAt === undefined
      ? new Date().toISOString()
      : requiredText('scannedAt', input.scannedAt)
  if (Number.isNaN(Date.parse(scannedAt))) {
    fail(`scannedAt must be an ISO timestamp, received ${scannedAt}`)
  }

  return {
    schemaVersion: RECEIPT_SCHEMA_VERSION,
    scannedAt,
    artifact: {
      image,
      architecture: requiredText('architecture', input.architecture),
      digest,
    },
    run: {
      id: requiredRunNumber('runId', input.runId),
      attempt: requiredRunNumber('runAttempt', input.runAttempt),
      gitSha,
    },
    scanner: {
      name: 'trivy',
      actionRef: requiredText('actionRef', input.actionRef),
      engineVersion,
    },
    // Schema v1 consumers, including the staging promoter on the default
    // branch, require failOn and failOnUnfixed in this shape. failOn names the
    // reported severities; fixableFindings records that fixable findings warn
    // without failing the scan.
    policy: {
      failOn: [...FAIL_SEVERITIES],
      failOnUnfixed: false,
      fixableFindings: FIXABLE_FINDINGS_WARNED,
      unfixedFindings: 'reported-not-gating',
    },
    reports: {
      findings: requiredText('findingsReport', input.findingsReport),
      sbom: requiredText('sbomReport', input.sbomReport),
    },
  }
}

function formatReceipt(receipt) {
  return `${JSON.stringify(receipt, null, 2)}\n`
}

function writeReceipt(outputPath, receipt) {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  fs.writeFileSync(outputPath, formatReceipt(receipt))
  return outputPath
}

// Trivy reports a fix through a non-empty FixedVersion; the Status field
// carries the same information in newer report schemas.
function isFixable(vulnerability) {
  if (
    typeof vulnerability?.FixedVersion === 'string' &&
    vulnerability.FixedVersion.trim() !== ''
  ) {
    return true
  }
  return vulnerability?.Status === 'fixed'
}

// Visits each HIGH/CRITICAL finding of a report with its severity and whether
// a fix exists, so the summary counts and the warning lines share one
// classification.
function forEachReportedFinding(results, visit) {
  for (const result of results) {
    const vulnerabilities = Array.isArray(result?.Vulnerabilities)
      ? result.Vulnerabilities
      : []
    for (const vulnerability of vulnerabilities) {
      const severity = String(vulnerability?.Severity ?? '').toUpperCase()
      if (FAIL_SEVERITIES.includes(severity)) {
        visit({
          fixable: isFixable(vulnerability),
          result,
          severity,
          vulnerability,
        })
      }
    }
  }
}

function evaluatePolicy(results) {
  const summary = {
    reported: 0,
    fixable: 0,
    unfixed: 0,
    fixableBySeverity: { HIGH: 0, CRITICAL: 0 },
    unfixedBySeverity: { HIGH: 0, CRITICAL: 0 },
  }

  forEachReportedFinding(results, ({ fixable, severity }) => {
    summary.reported += 1
    if (fixable) {
      summary.fixable += 1
      summary.fixableBySeverity[severity] += 1
    } else {
      summary.unfixed += 1
      summary.unfixedBySeverity[severity] += 1
    }
  })

  summary.violation = summary.fixable > 0
  return summary
}

function readTrivyResults(reportPath) {
  const source = requiredText('report', reportPath)
  let report
  try {
    report = JSON.parse(fs.readFileSync(source, 'utf8'))
  } catch (error) {
    fail(`could not read the Trivy JSON report at ${source}: ${error.message}`)
  }
  if (!report || typeof report !== 'object' || Array.isArray(report)) {
    fail(`the Trivy JSON report at ${source} is not a report object`)
  }
  if (typeof report.SchemaVersion !== 'number') {
    fail(`the Trivy JSON report at ${source} has no numeric SchemaVersion`)
  }
  if (!Object.hasOwn(report, 'Results')) {
    fail(`the Trivy JSON report at ${source} has no Results section`)
  }
  if (report.Results !== null && !Array.isArray(report.Results)) {
    fail(`the Trivy JSON report at ${source} has a malformed Results section`)
  }
  return report.Results ?? []
}

function parseArguments(argv) {
  const [command, ...rest] = argv
  const args = {}
  for (let index = 0; index < rest.length; index += 2) {
    const flag = rest[index]
    const value = rest[index + 1]
    if (typeof flag !== 'string' || !flag.startsWith('--')) {
      fail(`unexpected argument ${flag}`)
    }
    if (value === undefined || value.startsWith('--')) {
      fail(`${flag} requires a value`)
    }
    args[flag.slice(2)] = value
  }
  return { command, args }
}

function writeReceiptForRun(args) {
  return writeReceipt(
    requiredText('--output', args.output),
    buildReceipt({
      image: args.image,
      digest: args.digest,
      architecture: args.architecture,
      runId: args['run-id'],
      runAttempt: args['run-attempt'],
      gitSha: args['git-sha'],
      engineVersion: args['engine-version'],
      actionRef: args['action-ref'],
      findingsReport: args.findings,
      sbomReport: args.sbom,
    })
  )
}

// Lists each fixable HIGH/CRITICAL finding, so a report names the package to
// update without downloading the scan artifact.
function describeFixableFindings(results) {
  const lines = []
  forEachReportedFinding(
    results,
    ({ fixable, result, severity, vulnerability }) => {
      if (!fixable) {
        return
      }
      lines.push(
        `${severity} ${vulnerability?.VulnerabilityID ?? 'unknown'} in ` +
          `${vulnerability?.PkgName ?? 'unknown'} ` +
          `${vulnerability?.InstalledVersion ?? '?'} (fixed in ` +
          `${vulnerability?.FixedVersion || '?'}) at ` +
          `${vulnerability?.PkgPath || result?.Target || 'unknown'}`
      )
    }
  )
  return lines
}

// Report text comes from the scanned image's package metadata. Encoding it
// keeps a newline or percent sign in that text from ending the annotation or
// starting another workflow command.
function escapeAnnotation(text) {
  return String(text)
    .replaceAll('%', '%25')
    .replaceAll('\r', '%0D')
    .replaceAll('\n', '%0A')
}

// Findings are reported, never gating: a newly published advisory must not
// stop a deployment. Each fixable finding becomes a workflow warning and the
// report stays in the uploaded scan artifact.
function checkPolicy(args) {
  const reportPath = requiredText('--report', args.report)
  const results = readTrivyResults(reportPath)
  const summary = evaluatePolicy(results)
  console.log(
    `image-scan-receipt: ${reportPath} holds ${summary.reported} HIGH/CRITICAL ` +
      `findings: ${summary.fixable} fixable, ${summary.unfixed} unfixed`
  )
  if (!summary.violation) {
    return 0
  }
  for (const line of describeFixableFindings(results)) {
    console.log(`::warning::${escapeAnnotation(line)}`)
  }
  console.log(
    `::warning::${summary.fixable} fixable HIGH/CRITICAL vulnerabilities ` +
      `(HIGH ${summary.fixableBySeverity.HIGH}, ` +
      `CRITICAL ${summary.fixableBySeverity.CRITICAL}); reported only, the ` +
      'deployment is not blocked'
  )
  return 0
}

function main(argv) {
  const { command, args } = parseArguments(argv)
  if (command === 'receipt') {
    console.log(`image-scan-receipt: wrote ${writeReceiptForRun(args)}`)
    return 0
  }
  if (command === 'check') {
    return checkPolicy(args)
  }
  fail(`unknown command ${command}`)
}

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2))
  } catch (error) {
    console.error(`::error::${escapeAnnotation(error.message)}`)
    process.exitCode = 2
  }
}

module.exports = {
  FIXABLE_FINDINGS_WARNED,
  RECEIPT_SCHEMA_VERSION,
  buildReceipt,
  evaluatePolicy,
  formatReceipt,
  readTrivyResults,
  writeReceipt,
}
