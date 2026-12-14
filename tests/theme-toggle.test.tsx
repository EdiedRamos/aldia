// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const mocks = vi.hoisted(() => ({
  theme: 'system' as string | undefined,
  setTheme: vi.fn(),
}))

vi.mock('next-themes', () => ({
  useTheme: () => ({
    theme: mocks.theme,
    setTheme: mocks.setTheme,
  }),
}))

import { ThemeToggle } from '@/shared/ui/theme-toggle'

afterEach(() => {
  cleanup()
})

describe('ThemeToggle', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.theme = 'system'
  })

  it('renders a hydration-safe disabled placeholder during SSR', () => {
    const html = renderToString(<ThemeToggle />)

    expect(html).toContain('aria-label="Cambiar tema"')
    expect(html).toContain('disabled=""')
  })

  it('renders Claro, Oscuro and Sistema options and updates theme selection', async () => {
    const user = userEvent.setup()
    render(<ThemeToggle />)

    const trigger = screen.getByRole('button', {
      name: /cambiar tema \(actual: sistema\)/i,
    })
    await user.click(trigger)

    const lightItem = await screen.findByRole('menuitemradio', {
      name: /^claro$/i,
    })
    const darkItem = screen.getByRole('menuitemradio', { name: /^oscuro$/i })
    const systemItem = screen.getByRole('menuitemradio', { name: /^sistema$/i })

    expect(systemItem.getAttribute('aria-checked')).toBe('true')
    expect(lightItem.getAttribute('aria-checked')).toBe('false')
    expect(darkItem.getAttribute('aria-checked')).toBe('false')

    await user.click(darkItem)
    expect(mocks.setTheme).toHaveBeenCalledWith('dark')
  })

  it('reflects the active theme label when set to light or dark', async () => {
    const user = userEvent.setup()
    mocks.theme = 'dark'

    const { rerender } = render(<ThemeToggle />)

    const darkTrigger = screen.getByRole('button', {
      name: /cambiar tema \(actual: oscuro\)/i,
    })
    await user.click(darkTrigger)

    const lightItem = await screen.findByRole('menuitemradio', {
      name: /^claro$/i,
    })
    await user.click(lightItem)
    expect(mocks.setTheme).toHaveBeenCalledWith('light')

    mocks.theme = 'light'
    rerender(<ThemeToggle />)

    expect(
      screen.getByRole('button', { name: /cambiar tema \(actual: claro\)/i })
    ).toBeTruthy()
  })
})
