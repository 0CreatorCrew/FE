/* global process */
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// all은 구형 API를 차단한다. 사건별 실제 API는 지원된 키를 각각 명시한다.
const modes = ['all', 'incidentReport', 'capaEffectiveness', 'capaActions', 'capaAction',
  'capaReport', 'approveCapaReport', 'completionReport', 'saveCapaEffectiveness',
  'approveCapaEffectiveness', 'saveCompletionReport', 'approveCompletionReport',
  'saveCapaPlan', 'approveCapaPlan']
const env = { ...process.env, VITE_AUTH_MODE: 'real', VITE_REPORT_QUERY_MODE: 'real',
  VITE_NOTIFICATION_API: 'real', VITE_RCA_READ_API: 'real', VITE_RCA_REPORT_API: 'real',
  VITE_API_REAL: modes.join(',') }
const args = ['--host', '127.0.0.1', '--strictPort', ...process.argv.slice(2)]
const child = spawn(process.execPath, [fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url)), ...args], { env, stdio: 'inherit' })
child.on('error', error => { console.error(error.message); process.exitCode = 1 })
child.on('exit', code => { process.exitCode = code ?? 1 })
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal))
