import { afterAll, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import process from 'node:process'

const root = fileURLToPath(new URL('../', import.meta.url))
const workflow = readFileSync(new URL('./workflows/link-pr-issue.yml', import.meta.url), 'utf8')
const script = workflow.split('        run: |\n')[1].replace(/^ {10}/gm, '')
const temp = mkdtempSync(join(tmpdir(), 'scrum91-pr-link-'))
const marker = join(temp, 'must-not-execute')
writeFileSync(join(temp, 'gh'), `#!/usr/bin/env python3
import json, os, sys
args = sys.argv[1:]
with open(os.environ['CAPTURE_CALLS'], 'a') as out:
    out.write(json.dumps(args) + '\\n')
if args[:2] == ['issue', 'list']:
    print(json.dumps([{'number': 901, 'comments': [{'body': 'Jira Issue Created: [TEST-123]'}]}]))
elif args[0] == 'api' and '-X' in args:
    assert args[args.index('-X') + 1] == 'PATCH'
    with open(os.environ['CAPTURE_PATCH'], 'w') as out:
        out.write(sys.stdin.read())
elif args[0] == 'api' and args[-2:] == ['--jq', '.title']:
    print('전체 이슈 제목')
else:
    raise SystemExit(9)
`, { mode: 0o700 })
afterAll(() => rmSync(temp, { recursive: true, force: true }))

function run(action, body, name) {
  const patch = join(temp, name + '.patch'), calls = join(temp, name + '.calls')
  execFileSync('bash', ['-c', script], { cwd: root, encoding: 'utf8', timeout: 5000, env: {
    ...process.env, PATH: temp + ':' + process.env.PATH, GH_TOKEN: '',
    GITHUB_REPOSITORY: 'owner/repo', HEAD_REF: 'feat/TEST-123-partial', PR_NUMBER: '88',
    ACTION: action, PR_TITLE: '부분 범위 제목 $(touch ' + marker + ')', PR_BODY: body, CAPTURE_PATCH: patch, CAPTURE_CALLS: calls,
  } })
  return { patch: existsSync(patch) ? JSON.parse(readFileSync(patch, 'utf8')) : {},
    calls: existsSync(calls) ? readFileSync(calls, 'utf8') : '' }
}

it('실제 YAML run 본문은 셸 문법이 맞고 이벤트·권한·외부 입력 전달을 유지한다', () => {
  execFileSync('bash', ['-n'], { cwd: root, input: script })
  expect(workflow).toContain('types: [opened, reopened, edited]')
  expect(workflow).toContain('issues: read\n  pull-requests: write')
  expect(workflow).not.toContain('pull_request_target:')
  expect(script).not.toContain('${{')
})

const cases = [
  ['독립 Refs', 'Refs #38\nJira: TEST-123', 'partial'],
  ['다른 번호와 CRLF', 'Refs #782\r\nJira: TEST-123', 'partial'],
  ['일반 PR', '전체 구현', 'general'],
  ['빈 본문', '', 'general'],
  ['빈 템플릿', '## 관련 이슈\nCloses #\n설명', 'general'],
  ['명시적 종료', 'Fixes #72', 'closing'],
  ['참조와 종료', 'Refs #38\nResolves #72', 'closing'],
  ['설명 속 참조', '예를 들어 Refs #38처럼 적습니다', 'general'],
  ['인라인 코드', '`Refs #38`', 'general'],
  ['백틱 코드 블록', '```markdown\nRefs #38\n```', 'general'],
  ['긴 코드 블록과 짧은 내부 펜스', '````markdown\n```\nRefs #38\n````', 'general'],
  ['물결 코드 블록', '~~~markdown\nRefs #38\n~~~', 'general'],
  ['들여쓴 코드', '    Refs #38', 'general'],
  ['탭 코드', '\tRefs #38', 'general'],
  ['인용', '> Refs #38', 'general'],
  ['HTML 주석', '<!--\nRefs #38\n-->', 'general'],
  ['HTML 코드 블록', '<pre>\nRefs #38\n</pre>', 'general'],
  ['HTML 코드 뒤 참조', '<code>\nRefs #38\n</code>\nRefs #72', 'partial'],
  ['코드 뒤 실제 종료', 'Refs #38\n```md\nCloses #91\n```\nFixes #72', 'closing'],
  ['주석 뒤 참조', '<!-- 예시 -->\nRefs #72', 'partial'],
  ['종료 코드 예시만 동반', 'Refs #72\n```markdown\nCloses #38\n```', 'partial'],
  ['종료 인라인 예시만 동반', 'Refs #72\n예시: `Fixes #38`', 'partial'],
  ['종료 주석만 동반', 'Refs #72\n<!-- Resolves #38 -->', 'partial'],
  ['불완전 번호', 'Refs #', 'general'],
  ['셸 입력은 데이터', `설명 $(touch ${marker}) \`touch ${marker}\` " '$X'`, 'general'],
]

it.each(['opened', 'reopened', 'edited'].flatMap(action => cases.map(([label, body, kind], index) => [action, label, body, kind, index])))('%s: %s의 실제 변경 예정 결과를 확인한다', (action, _label, body, kind, index) => {
  const result = run(action, body, action + '-' + index)
  const expected = {}
  if (kind !== 'partial') {
    if (action !== 'edited') expected.title = '전체 이슈 제목'
    if (kind === 'general') expected.body = (/^Closes #[ \t]*$/m.test(body)
      ? body.replace(/^Closes #[ \t]*$/m, 'Closes #901') : 'Closes #901\n\n' + body).replace(/\n+$/, '')
  }
  expect(result.patch).toEqual(expected)
  if (kind === 'partial') expect(result.calls).toBe('')
  if (kind === 'closing' && action !== 'edited') expect(result.calls).toContain('repos/owner/repo/issues/72')
  expect(existsSync(marker)).toBe(false)
})
