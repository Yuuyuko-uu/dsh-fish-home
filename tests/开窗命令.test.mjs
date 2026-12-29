// ⭐ 2026-12-29（issue #6）：Android 的 proot 里没有 xdg-open —— 开房间窗口要有回退。
//   darwin → /usr/bin/open；Linux / Android → xdg-open → termux-open → am start。
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const 家 = fs.mkdtempSync(path.join(os.tmpdir(), 'fish-home-open-'))
process.env.DSH_HOME = 家
const { 开窗命令们 } = await import('../lib/host.js')

test('darwin 只用 /usr/bin/open', () => {
  const 们 = 开窗命令们('darwin', 'http://127.0.0.1:5178')
  assert.equal(们.length, 1)
  assert.deepEqual(们[0], ['/usr/bin/open', ['http://127.0.0.1:5178']])
})

test('Linux / Android：xdg-open → termux-open → am start，按顺序', () => {
  for (const 平台 of ['linux', 'android']) {
    const 们 = 开窗命令们(平台, 'http://127.0.0.1:5178')
    assert.deepEqual(们.map((x) => x[0]), ['xdg-open', 'termux-open', 'am'])
    assert.deepEqual(们[2][1], ['start', '-a', 'android.intent.action.VIEW', '-d', 'http://127.0.0.1:5178'])
  }
})

test('源码里确实按候选列表逐个试（ENOENT 不再直接判死）', () => {
  const 源 = fs.readFileSync(new URL('../lib/host.js', import.meta.url), 'utf8')
  assert.ok(/for \(const \[命令, 参数\] of 开窗命令们\(\)\)/.test(源))
  assert.ok(/可以手动打开 ' \+ 房间地址/.test(源), '全失败时要把地址告诉用户')
})
