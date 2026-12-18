import { spawn, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)
const electronBinary = require('electron')

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`${command} exited with status ${result.status}`)
}

function prepareMacBundle() {
  const sourceBundle = path.resolve(path.dirname(electronBinary), '../..')
  const targetBundle = path.join(root, 'build/dev/Cricket.app')
  const targetContents = path.join(targetBundle, 'Contents')
  const targetInfo = path.join(targetContents, 'Info.plist')
  const markerPath = path.join(path.dirname(targetBundle), '.cricket-dev-bundle.json')
  const iconSource = path.join(root, 'build/icons/cricket.icns')
  const electronVersion = JSON.parse(
    readFileSync(path.join(root, 'node_modules/electron/package.json'), 'utf8')
  ).version
  const marker = JSON.stringify({ electronVersion, iconMtime: statSync(iconSource).mtimeMs })

  mkdirSync(path.dirname(targetBundle), { recursive: true })
  if (!existsSync(targetInfo)) run('/usr/bin/ditto', [sourceBundle, targetBundle])

  if (!existsSync(markerPath) || readFileSync(markerPath, 'utf8') !== marker) {
    const setPlistValue = (key, value) => {
      const set = spawnSync('/usr/libexec/PlistBuddy', ['-c', `Set :${key} ${value}`, targetInfo])
      if (set.status !== 0) run('/usr/libexec/PlistBuddy', ['-c', `Add :${key} string ${value}`, targetInfo])
    }

    setPlistValue('CFBundleName', 'Cricket')
    setPlistValue('CFBundleDisplayName', 'Cricket')
    setPlistValue('CFBundleIdentifier', 'com.cricket.desktop.dev')
    setPlistValue('CFBundleIconFile', 'cricket.icns')
    copyFileSync(iconSource, path.join(targetContents, 'Resources/cricket.icns'))
    run('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', targetBundle])
    writeFileSync(markerPath, marker)
  }

  return targetBundle
}

let macBundle
if (process.platform === 'darwin') {
  run('/usr/bin/swift', [path.join(root, 'scripts/generate-icons.swift')])
  macBundle = prepareMacBundle()
}
if (process.argv.includes('--prepare-only')) {
  if (!macBundle) throw new Error('The branded development bundle is only available on macOS')
  console.log(`Prepared ${macBundle}`)
  process.exit(0)
}
const command = process.platform === 'darwin' ? '/usr/bin/open' : electronBinary
const args = process.platform === 'darwin'
  ? ['-W', '-n', macBundle, '--args', root]
  : [root]
const child = spawn(command, args, { cwd: root, stdio: 'inherit' })

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal))
}
child.on('error', error => {
  console.error('Unable to start Cricket:', error)
  process.exitCode = 1
})
child.on('exit', (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0)
})
