'use client'

import { useState } from 'react'
import { cn } from 'cn'

import { Avatar } from '@/components/ui/avatar'
import { normalizeGooglePhotoUrl } from '@/features/auth/domain/auth.entity'

export interface UserAvatarProps {
  name: string
  photoUrl?: string | null
  size?: 'default' | 'sm' | 'lg'
  className?: string
}

export function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2)
  return parts.map((part) => part[0].toUpperCase()).join('') || 'U'
}

/**
 * Resilient user avatar that normalizes Google profile photo URLs, uses a
 * native `<img>` with `referrerPolicy="no-referrer"` (avoiding Google CDN
 * `Referer` rejections and `/_next/image` proxy 403/429 errors), and resets
 * its error state automatically when `photoUrl` changes or session rehydrates.
 */
export function UserAvatar({
  name,
  photoUrl,
  size = 'default',
  className,
}: UserAvatarProps) {
  const normalizedSrc = normalizeGooglePhotoUrl(photoUrl)
  const [prevSrc, setPrevSrc] = useState<string | null>(normalizedSrc)
  const [hasError, setHasError] = useState(false)

  if (prevSrc !== normalizedSrc) {
    setPrevSrc(normalizedSrc)
    setHasError(false)
  }

  const showImage = Boolean(normalizedSrc) && !hasError
  const initials = getUserInitials(name)

  return (
    <Avatar size={size} className={cn('overflow-hidden', className)}>
      <span
        data-slot="avatar-fallback"
        aria-hidden={showImage || undefined}
        className="flex size-full items-center justify-center rounded-full bg-muted text-sm text-muted-foreground group-data-[size=sm]/avatar:text-xs"
      >
        {initials}
      </span>
      {showImage && normalizedSrc && (
        // Standard <img> avoids /_next/image proxy 403/429 on googleusercontent.com
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={normalizedSrc}
          data-slot="avatar-image"
          src={normalizedSrc}
          alt={name}
          referrerPolicy="no-referrer"
          loading="eager"
          decoding="async"
          onError={() => setHasError(true)}
          className="absolute inset-0 aspect-square size-full rounded-full object-cover"
        />
      )}
    </Avatar>
  )
}
