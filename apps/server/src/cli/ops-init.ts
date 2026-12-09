// pnpm ops:init — create or reset the ops account (ARCHITECTURE §4.5, §16.4).
// Asks for a username and password, makes a new TOTP secret and prints it as a terminal QR code.
// Running it again rebinds the authenticator (the copy in auth.html points here) and signs out every ops session.
import { randomUUID } from 'node:crypto'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { hash } from '@node-rs/argon2'
import * as OTPAuth from 'otpauth'
import QRCode from 'qrcode'
import { connect, migrate } from '../db'
import { readEnv } from '../env'
import { totpFor } from '../ops'

const rl = createInterface({ input: stdin, output: stdout, terminal: stdin.isTTY })
// An async iterator buffers lines, so answers piped in all at once aren't lost between prompts.
const lines = rl[Symbol.asyncIterator]()
let muted = false
const echo = (rl as any)._writeToOutput?.bind(rl)
;(rl as any)._writeToOutput = (s: string) => { if (!muted) echo?.(s) }

async function ask(prompt: string): Promise<string> {
  stdout.write(prompt)
  const { value } = await lines.next()
  return (value ?? '') as string
}
/** Same, without echoing what is typed. */
async function secret(prompt: string): Promise<string> {
  stdout.write(prompt)
  muted = true
  try {
    const { value } = await lines.next()
    return (value ?? '') as string
  } finally {
    muted = false
    stdout.write('\n')
  }
}

const username = (await ask('运营账号用户名 [admin]: ')).trim() || 'admin'
if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) throw new Error('用户名 3–32 位，只能用字母、数字和 _ . -')
const password = await secret('密码（至少 12 位）: ')
if (password.length < 12) throw new Error('密码至少 12 位')
if ((await secret('再输入一次密码: ')) !== password) throw new Error('两次输入的密码不一致')

const base32 = new OTPAuth.Secret({ size: 20 }).base32
const totp = totpFor(base32, username)
const db = connect(readEnv().databaseUrl)
await migrate(db)
await db.tx(async q => {
  const [existing] = await q.query<{ id: string }>('SELECT id FROM ops_admins WHERE username = $1', [username])
  const passwordHash = await hash(password)
  if (existing) {
    await q.query('UPDATE ops_admins SET password_hash = $2, totp_secret = $3, totp_last_step = 0 WHERE id = $1',
      [existing.id, passwordHash, base32])
  } else {
    await q.query('INSERT INTO ops_admins (id, username, password_hash, totp_secret) VALUES ($1, $2, $3, $4)',
      [randomUUID(), username, passwordHash, base32])
  }
  await q.query('DELETE FROM ops_sessions')
})
await db.close()
rl.close()

console.log('\n用身份验证器（Google Authenticator、1Password 等）扫描下面的二维码：\n')
console.log(await QRCode.toString(totp.toString(), { type: 'terminal', small: true }))
console.log(`扫不了的话，手动输入密钥：${base32}`)
console.log(`\n账号 ${username} 已就绪。之前的运营登录都已失效，验证器里旧的条目可以删掉。`)
