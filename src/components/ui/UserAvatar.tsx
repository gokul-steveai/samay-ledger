import { buildInitials } from '@/modules/people/domain'

type AvatarSize = 'sm' | 'md' | 'lg'

const SIZE_CLASSES: Record<AvatarSize, string> = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-xs',
  lg: 'h-12 w-12 text-sm',
}

export function UserAvatar({
  name,
  size = 'sm',
}: {
  name: string
  size?: AvatarSize
}) {
  return (
    <div
      className={`grid shrink-0 place-items-center rounded-full font-semibold ${SIZE_CLASSES[size]}`}
      style={{
        background: 'var(--accent-soft)',
        color: 'var(--accent)',
      }}
      aria-hidden="true"
    >
      {buildInitials(name)}
    </div>
  )
}
