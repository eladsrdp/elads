import { describe, expect, it } from 'vitest'
import { toWhatsappPhone } from './phone'

describe('toWhatsappPhone', () => {
  it.each([
    ['0501234567', '972501234567'],
    ['050-123-4567', '972501234567'],
    ['+972501234567', '972501234567'],
    ['972501234567', '972501234567'],
    ['+972 50-123-4567', '972501234567'],
    ['501234567', '972501234567'],
  ])('%s → %s', (input, expected) => {
    expect(toWhatsappPhone(input)).toBe(expected)
  })
})
