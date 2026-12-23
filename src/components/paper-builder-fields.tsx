'use client'

import { useState } from 'react'
import { PAPER_DIFFICULTY_LABEL } from '@/lib/paper'

/**
 * Interactive part of the practice-paper builder. The chapter checkbox list
 * must follow the selected subject — previously the page rendered chapters for
 * the FIRST subject only, so picking Science showed an empty list and a failed
 * build silently fell back to English. All subjects' chapters are preloaded
 * server-side; switching subjects just swaps the visible list (checkboxes
 * reset with the remount, so you can never submit another subject's chapters).
 */
export function PaperBuilderFields({
  subjects,
  chaptersBySubject,
  defaultSubjectId
}: {
  subjects: { id: string; name: string }[]
  chaptersBySubject: Record<string, { id: string; number: number; title: string; topicCount: number }[]>
  defaultSubjectId: string | null
}) {
  const [subjectId, setSubjectId] = useState(defaultSubjectId ?? subjects[0]?.id ?? '')
  const chapters = chaptersBySubject[subjectId] ?? []
  const subjectName = subjects.find((s) => s.id === subjectId)?.name ?? 'this subject'

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="paper-subject">
            Subject (your class section&apos;s subjects)
          </label>
          <select
            id="paper-subject"
            name="subject_id"
            className="input"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="paper-count">
            Questions
          </label>
          <select id="paper-count" name="count" className="input" defaultValue="20">
            <option value="10">10 questions</option>
            <option value="15">15 questions</option>
            <option value="20">20 questions</option>
            <option value="25">25 questions</option>
            <option value="30">30 questions</option>
            <option value="40">40 questions</option>
            <option value="50">50 questions</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="paper-duration">
            Duration (timed — auto-submits)
          </label>
          <select id="paper-duration" name="duration" className="input" defaultValue="45">
            <option value="15">15 minutes</option>
            <option value="30">30 minutes</option>
            <option value="45">45 minutes</option>
            <option value="60">60 minutes</option>
            <option value="90">90 minutes</option>
            <option value="120">120 minutes</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="paper-difficulty">
            Difficulty
          </label>
          <select id="paper-difficulty" name="difficulty" className="input" defaultValue="mixed">
            {Object.entries(PAPER_DIFFICULTY_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-stone-400">Difficulty applies to AI-generated practice only — board questions keep their original level.</p>
        </div>
      </div>

      <fieldset className="mt-4">
        <legend className="label">Chapters</legend>
        {chapters.length === 0 ? (
          <p className="text-sm text-stone-500">
            No chapters configured for {subjectName} yet. Chapters appear here once study material defines them (master
            → Books &amp; documents → Approve &amp; index creates them from the book&apos;s openers).
          </p>
        ) : (
          <div key={subjectId} className="grid gap-2 sm:grid-cols-2">
            {chapters.map((c) => (
              <label key={c.id} className="flex items-start gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm">
                <input type="checkbox" name="chapter_ids" value={c.id} className="mt-0.5 h-4 w-4 accent-rose-600" />
                <span>
                  <span className="font-medium text-stone-800">
                    Ch {c.number}. {c.title}
                  </span>
                  <span className="block text-xs text-stone-400">
                    {c.topicCount} topic{c.topicCount === 1 ? '' : 's'}
                  </span>
                </span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <label className="mt-4 flex items-start gap-2 text-sm text-stone-700">
        <input type="checkbox" name="include_ai" defaultChecked className="mt-0.5 h-4 w-4 accent-rose-600" />
        <span>
          Fill any remaining slots with AI-generated practice (local model, tied to approved material, labelled
          &ldquo;AI-generated practice&rdquo;). If the model is offline or no approved questions exist, the paper simply
          says so — nothing is invented.
        </span>
      </label>
    </>
  )
}

