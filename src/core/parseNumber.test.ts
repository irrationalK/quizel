import { describe, expect, it } from 'vitest'
import { formatValue, parseNumber, parsePoint, parseValue } from './parseNumber'

describe('parseNumber', () => {
  it.each([
    ['3', 3],
    ['0', 0],
    ['-0', 0],
    ['+2', 2],
    ['0,5', 0.5],
    ['0.5', 0.5],
    [',5', 0.5],
    ['-.25', -0.25],
    ['1/2', 0.5],
    ['3/4', 0.75],
    ['-3/4', -0.75],
    ['1,5/3', 0.5],
    ['−3', -3], // Unicode-Minus
    ['–2', -2], // Gedankenstrich
    [' 12 ', 12],
    ['1 000', 1000],
    ['- 3', -3],
    ['x = 2', 2],
    ['x1=-1', -1],
    ['x₁ = 0,5', 0.5],
    ['１２', 12], // Vollbreite
  ])('„%s“ → %s', (input, expected) => {
    expect(parseNumber(input)).toBe(expected)
  })

  it.each([
    '',
    ' ',
    'abc',
    '1,2,3',
    '1.2.3',
    '3/0',
    '3/-4',
    '1/2/3',
    '2x',
    '5,',
    '--3',
    '(2|0)',
    'e',
    '1e3',
  ])('„%s“ ist ungültig', (input) => {
    expect(parseNumber(input)).toBeNull()
  })
})

describe('parsePoint', () => {
  it.each([
    ['(2|0)', [2, 0]],
    ['(2;0)', [2, 0]],
    ['2|0', [2, 0]],
    ['( -1 | 0,5 )', [-1, 0.5]],
    ['(−1|−1)', [-1, -1]],
    ['(1/2|-3/4)', [0.5, -0.75]],
    ['P(2|0)', [2, 0]],
    ['H = (1|-1)', [1, -1]],
    ['T(0;-0)', [0, 0]],
  ])('„%s“ → %j', (input, expected) => {
    expect(parsePoint(input)).toEqual(expected)
  })

  it.each(['', '(2|)', '(|0)', '(2,0)', '(1|2|3)', '2', '(a|b)', '((2|0))'])(
    '„%s“ ist ungültig',
    (input) => {
      expect(parsePoint(input)).toBeNull()
    },
  )
})

describe('parseValue', () => {
  it('wählt nach Feldart', () => {
    expect(parseValue('3/4', 'number')).toBe(0.75)
    expect(parseValue('(1|2)', 'point')).toEqual([1, 2])
    expect(parseValue('(1|2)', 'number')).toBeNull()
    expect(parseValue('3', 'point')).toBeNull()
  })
})

describe('formatValue', () => {
  it('zeigt Zahlen und Punkte auf Deutsch', () => {
    expect(formatValue(-0.5)).toBe('−0,5')
    expect(formatValue(1 / 3)).toBe('0,3333')
    expect(formatValue(-0)).toBe('0')
    expect(formatValue([2, -1])).toBe('(2 | −1)')
  })

  it('lässt sich wieder einlesen', () => {
    for (const v of [-2.25, 0, 7]) expect(parseNumber(formatValue(v))).toBe(v)
    expect(parsePoint(formatValue([2, -1]))).toEqual([2, -1])
  })
})
