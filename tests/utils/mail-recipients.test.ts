import { describe, it, expect } from 'vitest'
import {
  MAIL_ERROR_MESSAGES,
  MAIL_SEND_CONFIRM,
  PREVIEW_FAILED,
  RECIPIENTS_LOAD_FAILED,
  SEND_FAILED,
  mailPreviewErrorMessage,
  mailSendErrorMessage,
  mailSendResultMessage,
  mailRecipientErrorMessage,
  mailRecipientForm,
  memberCountLabel,
  validEmail,
  type MailRecipient,
} from '~/utils/mail-recipients'
import { SAVE_FAILED } from '~/utils/tenko-links'

describe('validEmail (notify-worker の valid_email と同じ)', () => {
  it('通る形', () => {
    expect(validEmail('a@b.jp')).toBe(true)
    expect(validEmail('x.y+z@mail.example.co.jp')).toBe(true)
  })

  it('通らない形', () => {
    expect(validEmail('a b@c.jp')).toBe(false)
    expect(validEmail('nope')).toBe(false)
    expect(validEmail('@b.jp')).toBe(false)
    expect(validEmail('a@b@c.jp')).toBe(false)
    expect(validEmail('a@localhost')).toBe(false)
    expect(validEmail('a@.jp')).toBe(false)
    expect(validEmail('a@b.')).toBe(false)
  })
})

describe('mailRecipientForm', () => {
  it('前後の空白を落として body にする', () => {
    expect(mailRecipientForm(' 本多 ', ' a@b.jp ')).toEqual({ body: { name: '本多', email: 'a@b.jp' } })
  })

  it('名前・メールが空、メールの形が違うなら理由', () => {
    expect(mailRecipientForm(' ', 'a@b.jp')).toEqual({ error: '名前を入れてください' })
    expect(mailRecipientForm('本多', '  ')).toEqual({ error: 'メールを入れてください' })
    expect(mailRecipientForm('本多', 'nope')).toEqual({ error: 'メールの形が正しくありません' })
  })
})

describe('mailRecipientErrorMessage', () => {
  it('400 は notify-worker の語を日本語に', () => {
    for (const [code, text] of Object.entries(MAIL_ERROR_MESSAGES)) {
      expect(mailRecipientErrorMessage({ status: 400, data: { error: code } })).toBe(text)
    }
  })

  it('知らない 400 は点呼簿の書き込みと同じ文言 (知っている語はそちらで、無ければ入力が正しくない)', () => {
    expect(mailRecipientErrorMessage({ status: 400, data: { error: 'invalid_body' } })).toBe('入力の形が正しくありません')
    expect(mailRecipientErrorMessage({ status: 400, data: { error: 'zzz' } })).toBe('入力が正しくありません')
    expect(mailRecipientErrorMessage({ status: 400 })).toBe('入力が正しくありません')
  })

  it('404 は宛先が無い、403 は権限、それ以外は fallback', () => {
    expect(mailRecipientErrorMessage({ status: 404 })).toBe('宛先が見つかりません。一覧を読み直してください')
    expect(mailRecipientErrorMessage({ status: 403 })).toBe('この操作は運行管理者だけができます')
    expect(mailRecipientErrorMessage({ status: 500 })).toBe(SAVE_FAILED)
    expect(mailRecipientErrorMessage(new Error('x'), RECIPIENTS_LOAD_FAILED)).toBe(RECIPIENTS_LOAD_FAILED)
  })
})

describe('mailPreviewErrorMessage', () => {
  it('403 は権限、404 はまだ使えない、それ以外は取れない', () => {
    expect(mailPreviewErrorMessage({ status: 403 })).toBe('メールの見本を見る権限がありません')
    expect(mailPreviewErrorMessage({ statusCode: 404 })).toBe('メールの見本はまだ使えません')
    expect(mailPreviewErrorMessage({ status: 500 })).toBe(PREVIEW_FAILED)
    expect(mailPreviewErrorMessage(null)).toBe(PREVIEW_FAILED)
  })
})

describe('mailSendResultMessage', () => {
  it('送れた人数。送れなかった人がいればそれも', () => {
    expect(mailSendResultMessage({ sent: 3, failed: 0 })).toBe('3 人に送りました')
    expect(mailSendResultMessage({ sent: 2, failed: 1 })).toBe('2 人に送りました。1 人に送れませんでした')
  })
})

describe('mailSendErrorMessage', () => {
  it('409 は宛先の画面へ、403・503・404 はそれぞれの文言', () => {
    expect(mailSendErrorMessage({ status: 409, data: { error: 'no_recipients' } })).toEqual({ message: '宛先がありません。メールの宛先の画面で宛先にしてください', toRecipients: true })
    expect(mailSendErrorMessage({ status: 403 })).toEqual({ message: '送る権限がありません', toRecipients: false })
    expect(mailSendErrorMessage({ statusCode: 503 })).toEqual({ message: 'この環境では送れません', toRecipients: false })
    expect(mailSendErrorMessage({ status: 404 })).toEqual({ message: 'まだ使えません', toRecipients: false })
  })

  it('それ以外は点呼簿の書き込みと同じ (400 は入力、ほかは送れない)', () => {
    expect(mailSendErrorMessage({ status: 400 })).toEqual({ message: '入力が正しくありません', toRecipients: false })
    expect(mailSendErrorMessage({ status: 500 })).toEqual({ message: SEND_FAILED, toRecipients: false })
    expect(mailSendErrorMessage(null)).toEqual({ message: SEND_FAILED, toRecipients: false })
  })

  it('確認の文言', () => {
    expect(MAIL_SEND_CONFIRM).toBe('この点呼簿を宛先 (メールの宛先の画面で宛先にした人) へ今すぐ送ります。よろしいですか？')
  })
})

describe('memberCountLabel', () => {
  const r = (member: boolean): MailRecipient => ({ id: 'x', name: 'n', email: 'a@b.jp', member, enabled: true })
  it('グループに入っている件数。0 件なら送られないと出す', () => {
    expect(memberCountLabel([])).toBe('まだ宛先がありません (メールは送られません)')
    expect(memberCountLabel([r(false)])).toBe('まだ宛先がありません (メールは送られません)')
    expect(memberCountLabel([r(true), r(false), r(true)])).toBe('宛先 2 件')
  })
})
