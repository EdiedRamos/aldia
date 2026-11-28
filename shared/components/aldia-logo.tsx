import type { SVGProps } from 'react'
import { cn } from 'cn'

export type AldiaLogoProps = SVGProps<SVGSVGElement>

/**
 * Official aldia vector isotype: emerald green (#059669) rounded badge
 * with crisp white (#FFFFFF) geometric "a" and checkmark.
 */
export function AldiaLogo({ className, ...props }: AldiaLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0', className)}
      {...props}
    >
      <rect width="512" height="512" rx="112" fill="#059669" />
      <circle cx="217" cy="256" r="88" stroke="#FFFFFF" strokeWidth="60" />
      <rect x="286" y="141" width="56" height="230" fill="#FFFFFF" />
      <path
        d="M231 240L287 298L397 184"
        stroke="#059669"
        strokeWidth="70"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        d="M231 240L287 298L397 184"
        stroke="#FFFFFF"
        strokeWidth="46"
        strokeLinecap="butt"
        strokeLinejoin="miter"
        strokeMiterlimit="10"
      />
    </svg>
  )
}
