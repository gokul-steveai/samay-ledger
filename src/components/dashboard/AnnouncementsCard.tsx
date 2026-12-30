'use client'

import { useEffect, useState } from 'react'
import { Megaphone, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { FIELD_STYLE } from '@/components/ui/fieldStyles'
import { API_ROUTES } from '@/core/config/constants'
import {
  ANNOUNCEMENT_CATEGORY_LABELS,
  type AnnouncementCategory,
  type AnnouncementItem,
} from '@/modules/people/domain'

export function AnnouncementsCard({ canManage }: { canManage: boolean }) {
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([])
  const [reloadTick, setReloadTick] = useState(0)
  const [showPostForm, setShowPostForm] = useState(false)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [category, setCategory] = useState<AnnouncementCategory>('general')
  const [posting, setPosting] = useState(false)

  useEffect(() => {
    let active = true
    fetch(API_ROUTES.HRMS_ANNOUNCEMENTS)
      .then((res) => res.json())
      .then((data: { announcements?: AnnouncementItem[] }) => {
        if (active) setAnnouncements(data.announcements ?? [])
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [reloadTick])

  const handlePost = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!title.trim() || !body.trim()) return
    setPosting(true)
    try {
      const res = await fetch(API_ROUTES.HRMS_ANNOUNCEMENTS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          category,
          pinned: false,
        }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? 'Failed to post announcement.')
        return
      }
      toast.success('Announcement posted')
      setTitle('')
      setBody('')
      setShowPostForm(false)
      setReloadTick((tick) => tick + 1)
    } catch {
      toast.error('Network error posting announcement.')
    } finally {
      setPosting(false)
    }
  }

  const handleDelete = async (announcementId: string) => {
    try {
      const res = await fetch(
        `${API_ROUTES.HRMS_ANNOUNCEMENTS}?id=${encodeURIComponent(announcementId)}`,
        { method: 'DELETE' },
      )
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? 'Failed to delete announcement.')
        return
      }
      toast.success('Announcement deleted')
      setReloadTick((tick) => tick + 1)
    } catch {
      toast.error('Network error deleting announcement.')
    }
  }

  return (
    <section className="chrono-card space-y-3">
      <div className="flex items-center justify-between">
        <h2
          className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5"
          style={{ color: 'var(--ink-muted)' }}
        >
          <Megaphone className="h-3.5 w-3.5" />
          Announcements
        </h2>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowPostForm((open) => !open)}
            className="inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
            style={{ color: 'var(--accent)' }}
          >
            <Plus className="h-3 w-3" />
            {showPostForm ? 'Cancel' : 'Post'}
          </button>
        )}
      </div>

      {showPostForm && canManage && (
        <form
          onSubmit={handlePost}
          className="space-y-2 border-b pb-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <input
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Announcement title"
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs"
            style={FIELD_STYLE}
            required
          />
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Short update for your organization..."
            rows={2}
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs"
            style={FIELD_STYLE}
            required
          />
          <div className="flex items-center justify-between gap-2">
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value as AnnouncementCategory)}
              className="rounded-lg border px-2 py-1 text-xs"
              style={FIELD_STYLE}
            >
              {Object.entries(ANNOUNCEMENT_CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={posting}
              className="chrono-btn-primary px-3 py-1 text-xs cursor-pointer disabled:opacity-50"
            >
              {posting ? 'Posting...' : 'Publish'}
            </button>
          </div>
        </form>
      )}

      {announcements.length === 0 ? (
        <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
          No announcements yet.
        </p>
      ) : (
        <ul className="space-y-2.5 max-h-40 overflow-y-auto pr-1">
          {announcements.slice(0, 4).map((item) => (
            <li key={item.id} className="space-y-0.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <span className="font-medium leading-snug" style={{ color: 'var(--ink)' }}>
                  {item.title}
                </span>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    className="shrink-0 p-0.5 cursor-pointer"
                    style={{ color: 'var(--ink-muted)' }}
                    aria-label={`Delete announcement ${item.title}`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                {item.body}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
