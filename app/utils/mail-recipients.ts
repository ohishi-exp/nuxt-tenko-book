/**
 * 毎朝 7 時の点呼簿のメール: 宛先 (notify のグループ「点呼簿」) の型・検査・失敗の文言と、メールの見本の失敗の文言。
 *
 * 宛先の口は notify-worker の `/api/notify/alert-mail?group=tenko-book` (nuxt-notify の宛先画面と同じ口)。
 * メールの見本は rust-tenko-book-worker の `GET /api/tenko-book/mail-preview?date=`、今すぐ送るは `POST /api/tenko-book/mail-send?date=`。
 */

import { errorStatus } from './tenko-book-api'
import { linkErrorMessage } from './tenko-links'

/** 宛先 1 件 (メールのある宛先だけ。member = グループ「点呼簿」に入っている) */
export interface MailRecipient {
  id: string
  name: string
  email: string
  member: boolean
  enabled: boolean
}

/** `GET /api/notify/alert-mail?group=tenko-book` */
export interface MailRecipientsResponse {
  group_exists: boolean
  recipients: MailRecipient[]
}

/** `POST /api/notify/alert-mail?group=tenko-book` の body */
export interface MailRecipientBody {
  name: string
  email: string
}

/** `GET /api/tenko-book/mail-preview?date=` */
export interface MailPreview {
  subject: string
  html: string
}

/**
 * メールの形か (notify-worker の `valid_email` と同じ: 空白なし・@ が 1 つ・前が空でない・後ろに . があり端が . でない)
 */
export function validEmail(email: string): boolean {
  if (/\s/.test(email)) return false
  const at = email.indexOf('@')
  if (at <= 0) return false
  const domain = email.slice(at + 1)
  return !domain.includes('@') && domain.includes('.') && !domain.startsWith('.') && !domain.endsWith('.')
}

/** 「追加」の入力の検査。通れば送る body (前後の空白を落とす)、だめなら日本語の理由 */
export function mailRecipientForm(name: string, email: string): { body: MailRecipientBody } | { error: string } {
  const n = name.trim()
  const m = email.trim()
  if (!n) return { error: MAIL_ERROR_MESSAGES.name_required! }
  if (!m) return { error: MAIL_ERROR_MESSAGES.email_required! }
  if (!validEmail(m)) return { error: MAIL_ERROR_MESSAGES.invalid_email! }
  return { body: { name: n, email: m } }
}

/** notify-worker の 400 の error → 日本語 */
export const MAIL_ERROR_MESSAGES: Record<string, string> = {
  name_required: '名前を入れてください',
  email_required: 'メールを入れてください',
  invalid_email: 'メールの形が正しくありません',
}

export const RECIPIENTS_LOAD_FAILED = '宛先を読み込めませんでした。時間をおいてやり直してください'

/**
 * 宛先の読み込み・追加・外す の失敗の文言。400 は notify-worker の語を日本語に、404 は宛先が無い、
 * それ以外 (403 など) は点呼簿の書き込みと同じ (`linkErrorMessage`)
 */
export function mailRecipientErrorMessage(e: unknown, fallback?: string): string {
  const status = errorStatus(e)
  if (status === 400) {
    const code = (e as { data?: { error?: unknown } }).data?.error
    if (typeof code === 'string' && MAIL_ERROR_MESSAGES[code]) return MAIL_ERROR_MESSAGES[code]
  }
  if (status === 404) return '宛先が見つかりません。一覧を読み直してください'
  return linkErrorMessage(e, fallback)
}

export const PREVIEW_FAILED = 'メールの見本を取れませんでした。時間をおいてやり直してください'

/** メールの見本の失敗の文言 (403 は権限、404 は古い worker でまだ口が無い) */
export function mailPreviewErrorMessage(e: unknown): string {
  const status = errorStatus(e)
  if (status === 403) return 'メールの見本を見る権限がありません'
  if (status === 404) return 'メールの見本はまだ使えません'
  return PREVIEW_FAILED
}

/** `POST /api/tenko-book/mail-send?date=` の 200 (送れた人数と送れなかった人数) */
export interface MailSendResult {
  sent: number
  failed: number
}

export const MAIL_SEND_CONFIRM = 'この点呼簿を宛先 (メールの宛先の画面で宛先にした人) へ今すぐ送ります。よろしいですか？'

export const SEND_FAILED = 'メールを送れませんでした。時間をおいてやり直してください'

/** 今すぐ送るの結果の文言 (送れなかった人がいればそれも) */
export function mailSendResultMessage(r: MailSendResult): string {
  const sent = `${r.sent} 人に送りました`
  return r.failed > 0 ? `${sent}。${r.failed} 人に送れませんでした` : sent
}

/**
 * 今すぐ送るの失敗の文言。409 (no_recipients) は宛先の画面へのリンクを出す。
 * 403 は権限、503 は送れない環境、404 は古い worker でまだ口が無い、それ以外は点呼簿の書き込みと同じ (`linkErrorMessage`)
 */
export function mailSendErrorMessage(e: unknown): { message: string, toRecipients: boolean } {
  const status = errorStatus(e)
  if (status === 409) return { message: '宛先がありません。メールの宛先の画面で宛先にしてください', toRecipients: true }
  if (status === 403) return { message: '送る権限がありません', toRecipients: false }
  if (status === 503) return { message: 'この環境では送れません', toRecipients: false }
  if (status === 404) return { message: 'まだ使えません', toRecipients: false }
  return { message: linkErrorMessage(e, SEND_FAILED), toRecipients: false }
}

/** グループに入っている宛先の件数の文言 */
export function memberCountLabel(recipients: MailRecipient[]): string {
  const n = recipients.filter(r => r.member).length
  return n === 0 ? 'まだ宛先がありません (メールは送られません)' : `宛先 ${n} 件`
}
