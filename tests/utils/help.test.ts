import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'
import { HELP_SECTIONS } from '~/utils/help'

describe('HELP_SECTIONS', () => {
  it('見出しが空でなく重複しない', () => {
    const titles = HELP_SECTIONS.map(s => s.title.trim())
    expect(titles.length).toBeGreaterThan(0)
    expect(titles.every(t => t.length > 0)).toBe(true)
    expect(new Set(titles).size).toBe(titles.length)
  })

  it('どの見出しにも 1〜3 行の空でない本文がある', () => {
    for (const s of HELP_SECTIONS) {
      expect(s.lines.length).toBeGreaterThanOrEqual(1)
      expect(s.lines.length).toBeLessThanOrEqual(3)
      expect(s.lines.every(l => l.trim().length > 0)).toBe(true)
    }
  })

  it('画面イメージは public/help/ に在り、説明が付いている', () => {
    const images = HELP_SECTIONS.flatMap(s => s.image ? [s.image] : [])
    expect(images.length).toBeGreaterThan(0)
    for (const img of images) {
      expect(img.src).toMatch(/^\/help\/[a-z-]+\.webp$/)
      expect(existsSync(resolve('public', img.src.slice(1)))).toBe(true)
      expect(img.alt.trim().length).toBeGreaterThan(0)
    }
  })
})
