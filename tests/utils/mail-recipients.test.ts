import { describe, it, expect } from 'vitest'
import {
  MAIL_ERROR_MESSAGES,
  PREVIEW_FAILED,
  RECIPIENTS_LOAD_FAILED,
  mailPreviewErrorMessage,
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

describe('memberCountLabel', () => {
  const r = (member: boolean): MailRecipient => ({ id: 'x', name: 'n', email: 'a@b.jp', member, enabled: true })
  it('グループに入っている件数。0 件なら送られないと出す', () => {
    expect(memberCountLabel([])).toBe('まだ宛先がありません (メールは送られません)')
    expect(memberCountLabel([r(false)])).toBe('まだ宛先がありません (メールは送られません)')
    expect(memberCountLabel([r(true), r(false), r(true)])).toBe('宛先 2 件')
  })
})
