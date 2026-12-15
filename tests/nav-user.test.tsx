// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const mocks = vi.hoisted(() => ({
  logoutAction: vi.fn(),
}))

vi.mock('@/features/auth/presentation/actions/auth.actions', () => ({
  logoutAction: mocks.logoutAction,
}))

import { NavUser } from '@/components/nav-user'
import { SidebarProvider } from '@/components/ui/sidebar'

const user = {
  name: 'Ana María Pérez',
  email: 'ana@example.com',
  avatar: '',
}

function renderNavUser() {
  return render(
    <SidebarProvider>
      <NavUser user={user} />
    </SidebarProvider>
  )
}

async function openLogoutDialog() {
  const u = userEvent.setup()
  await u.click(screen.getByRole('button', { name: /ana maría pérez/i }))
  await u.click(await screen.findByRole('menuitem', { name: /cerrar sesión/i }))
  return u
}

afterEach(() => {
  cleanup()
})

describe('NavUser logout confirmation', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.logoutAction.mockResolvedValue(undefined)
  })

  it('asks for confirmation before logging out', async () => {
    renderNavUser()

    const u = await openLogoutDialog()

    expect(await screen.findByRole('dialog')).toBeTruthy()
    expect(screen.getByText('¿Cerrar sesión?')).toBeTruthy()
    expect(mocks.logoutAction).not.toHaveBeenCalled()

    await u.click(screen.getByRole('button', { name: /cancelar/i }))
  })

  it('keeps the session when the user cancels', async () => {
    renderNavUser()

    const u = await openLogoutDialog()
    await u.click(screen.getByRole('button', { name: /cancelar/i }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(mocks.logoutAction).not.toHaveBeenCalled()
  })

  it('invokes logoutAction when the user confirms', async () => {
    renderNavUser()

    const u = await openLogoutDialog()
    await u.click(screen.getByRole('button', { name: /^cerrar sesión$/i }))

    await waitFor(() => expect(mocks.logoutAction).toHaveBeenCalledTimes(1))
  })

  it('links the Notificaciones menu item to /notificaciones', async () => {
    renderNavUser()

    const u = userEvent.setup()
    await u.click(screen.getByRole('button', { name: /ana maría pérez/i }))
    const notificationsItem = await screen.findByRole('menuitem', {
      name: /notificaciones/i,
    })

    expect(notificationsItem.getAttribute('href')).toBe('/notificaciones')
  })
})

describe('NavUser avatar resilience', () => {
  it('renders a standard img with referrerPolicy="no-referrer" and normalized =s256-c Google photo URL', async () => {
    const googleUser = {
      name: 'Edied Ibarra',
      email: 'edied@example.com',
      avatar: 'https://lh3.googleusercontent.com/a/ACg8ocTest=s96-c',
    }

    render(
      <SidebarProvider>
        <NavUser user={googleUser} />
      </SidebarProvider>
    )

    const img = screen.getByRole('img', {
      name: 'Edied Ibarra',
    }) as HTMLImageElement
    expect(img.tagName).toBe('IMG')
    expect(img.getAttribute('referrerpolicy')).toBe('no-referrer')
    expect(img.src).toBe(
      'https://lh3.googleusercontent.com/a/ACg8ocTest=s256-c'
    )

    // Also verify the avatar inside the opened account dropdown menu
    const u = userEvent.setup()
    await u.click(screen.getByRole('button', { name: /edied ibarra/i }))
    await screen.findByRole('menuitem', { name: /cerrar sesión/i })
    const images = Array.from(
      document.querySelectorAll('img[data-slot="avatar-image"]')
    ) as HTMLImageElement[]
    expect(images).toHaveLength(2)
    for (const avatarImg of images) {
      expect(avatarImg.getAttribute('referrerpolicy')).toBe('no-referrer')
      expect(avatarImg.src).toBe(
        'https://lh3.googleusercontent.com/a/ACg8ocTest=s256-c'
      )
    }
  })

  it('falls back to initials on network error and resets error state when photoUrl changes or session rehydrates', () => {
    const firstPhoto = 'https://lh3.googleusercontent.com/a/first=s96-c'
    const secondPhoto = 'https://lh3.googleusercontent.com/a/second=s96-c'

    const { rerender } = render(
      <SidebarProvider>
        <NavUser
          user={{
            name: 'Edied Ibarra',
            email: 'edied@example.com',
            avatar: firstPhoto,
          }}
        />
      </SidebarProvider>
    )

    const firstImg = screen.getByRole('img', { name: 'Edied Ibarra' })
    fireEvent.error(firstImg)

    // Image unmounts on error and initials fallback ("EI") stays visible
    expect(screen.queryByRole('img', { name: 'Edied Ibarra' })).toBeNull()
    expect(screen.getByText('EI')).toBeTruthy()

    // Rehydration with empty avatar keeps fallback cleanly
    rerender(
      <SidebarProvider>
        <NavUser
          user={{
            name: 'Edied Ibarra',
            email: 'edied@example.com',
            avatar: '',
          }}
        />
      </SidebarProvider>
    )
    expect(screen.queryByRole('img', { name: 'Edied Ibarra' })).toBeNull()
    expect(screen.getByText('EI')).toBeTruthy()

    // Session rehydrates back with the same photoUrl -> error state resets and retries
    rerender(
      <SidebarProvider>
        <NavUser
          user={{
            name: 'Edied Ibarra',
            email: 'edied@example.com',
            avatar: firstPhoto,
          }}
        />
      </SidebarProvider>
    )
    const retriedImg = screen.getByRole('img', {
      name: 'Edied Ibarra',
    }) as HTMLImageElement
    expect(retriedImg.src).toBe(
      'https://lh3.googleusercontent.com/a/first=s256-c'
    )
    expect(retriedImg.getAttribute('referrerpolicy')).toBe('no-referrer')

    // Changing to a new photoUrl after an error also resets error state immediately
    fireEvent.error(retriedImg)
    expect(screen.queryByRole('img', { name: 'Edied Ibarra' })).toBeNull()

    rerender(
      <SidebarProvider>
        <NavUser
          user={{
            name: 'Edied Ibarra',
            email: 'edied@example.com',
            avatar: secondPhoto,
          }}
        />
      </SidebarProvider>
    )
    const updatedImg = screen.getByRole('img', {
      name: 'Edied Ibarra',
    }) as HTMLImageElement
    expect(updatedImg.src).toBe(
      'https://lh3.googleusercontent.com/a/second=s256-c'
    )
    expect(updatedImg.getAttribute('referrerpolicy')).toBe('no-referrer')
  })
})
