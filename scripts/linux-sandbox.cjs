// npm installs Electron's helper as the current user. On Ubuntu hosts that
// restrict user namespaces, reuse the sandbox shipped by the system browser.
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { spawnSync } = require('node:child_process')

function installedHelper(file) {
  const stat = fs.statSync(file, { throwIfNoEntry: false })
  return stat?.isFile() && stat.uid === 0 && (stat.mode & 0o7777) === 0o4755
}

function apiVersion(file) {
  const result = spawnSync(file, ['--get-api'], { encoding: 'utf8', timeout: 3000 })
  const output = result.stdout?.trim()
  return result.status === 0 && /^\d+$/.test(output) ? output : null
}

function prepare() {
  if (process.platform !== 'linux') return
  const bundled = path.join(path.dirname(require('electron')), 'chrome-sandbox')
  if (installedHelper(bundled)) return
  const candidate = ['/opt/google/chrome/chrome-sandbox', '/usr/lib/chromium/chrome-sandbox']
    .find(installedHelper)
  if (!candidate) return
  const version = apiVersion(candidate)
  if (!version || version !== apiVersion(bundled)) return
  const temporary = bundled + '.' + randomUUID()
  try {
    fs.symlinkSync(candidate, temporary)
    fs.renameSync(temporary, bundled)
    console.log('Paper Digest 使用系统沙箱 ' + candidate)
  } finally {
    fs.rmSync(temporary, { force: true })
  }
}

prepare()
