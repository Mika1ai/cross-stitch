import { describe, expect, it } from 'vitest'
import {
  blendOver,
  contrastInk,
  paintSchemePixels,
  softWashFill,
} from './color'

describe('softWashFill', () => {
  it('returns null when disabled or below start', () => {
    expect(
      softWashFill({
        enabled: false,
        washColor: '#141414bf',
        scale: 10,
        startScale: 1.5,
        maxScale: 7.5,
      }),
    ).toBeNull()
    expect(
      softWashFill({
        enabled: true,
        washColor: '#141414bf',
        scale: 1,
        startScale: 1.5,
        maxScale: 7.5,
      }),
    ).toBeNull()
  })

  it('ramps alpha from start to max scale', () => {
    const mid = softWashFill({
      enabled: true,
      washColor: '#141414bf',
      scale: 4.5,
      startScale: 1.5,
      maxScale: 7.5,
    })!
    const max = softWashFill({
      enabled: true,
      washColor: '#141414bf',
      scale: 7.5,
      startScale: 1.5,
      maxScale: 7.5,
    })!
    const midA = Number(mid.slice(mid.lastIndexOf(',') + 1, -1))
    const maxA = Number(max.slice(max.lastIndexOf(',') + 1, -1))
    expect(mid.startsWith('rgba(20, 20, 20,')).toBe(true)
    expect(midA).toBeCloseTo(maxA / 2, 5)
    expect(maxA).toBeGreaterThan(0.7)
  })
})

describe('contrastInk / blendOver', () => {
  it('picks black ink on light backgrounds and white on dark', () => {
    expect(contrastInk('#ffffff')).toBe('#000000')
    expect(contrastInk('#000000')).toBe('#ffffff')
  })

  it('blends wash over the base color', () => {
    expect(blendOver('#ff0000', null)).toBe('#ff0000')
    expect(blendOver('#000000', 'rgba(255, 255, 255, 0.5)')).toBe('#808080')
  })
})

describe('paintSchemePixels progress bake', () => {
  it('keeps palette colors until progress mode bakes done cells', () => {
    const palette = [
      { color: '#ff0000', code: 'a', symbol: 'A', icon: null },
      { color: '#00ff00', code: 'b', symbol: 'B', icon: null },
    ]
    const cells = [0, 1, 0]
    const base = {
      width: 3,
      height: 1,
      cells,
      palette,
      done: new Set([0, 2]),
      hiddenCodes: new Set<string>(),
      progressColor: '#0000ffff',
    }

    const plain = new Uint8ClampedArray(12)
    paintSchemePixels(plain, { ...base, showProgress: false })
    expect([...plain.slice(0, 4)]).toEqual([255, 0, 0, 255])
    expect([...plain.slice(8, 12)]).toEqual([255, 0, 0, 255])

    const baked = new Uint8ClampedArray(12)
    paintSchemePixels(baked, { ...base, showProgress: true })
    expect([...baked.slice(0, 4)]).toEqual([0, 0, 255, 255])
    expect([...baked.slice(4, 8)]).toEqual([0, 255, 0, 255])
    expect([...baked.slice(8, 12)]).toEqual([0, 0, 255, 255])
  })

  it('does not bake hidden codes even when done', () => {
    const data = new Uint8ClampedArray(4)
    paintSchemePixels(data, {
      width: 1,
      height: 1,
      cells: [0],
      palette: [{ color: '#112233', code: 'hide', symbol: null, icon: null }],
      done: new Set([0]),
      hiddenCodes: new Set(['hide']),
      showProgress: true,
      progressColor: '#ffffff',
    })
    expect([...data]).toEqual([0x11, 0x22, 0x33, 255])
  })
})
