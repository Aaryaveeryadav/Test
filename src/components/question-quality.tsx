import { Badge } from '@/components/ui'

/**
 * Question-quality labels — every label is derived from REAL stored fields;
 * nothing is ever labelled "verified" unless a human actually verified it.
 *   source status  → where the question came from
 *   answer-key     → what the answer is checked against, and its provenance
 * Withheld-from-grading questions always say so.
 */
export function QuestionSourceBadge({ sourceType, provenance }: { sourceType: 'pyq' | 'teacher_question' | 'ai'; provenance?: string | null }) {
  if (sourceType === 'pyq') return <Badge tone="amber">Board question{provenance ? ` · ${provenance}` : ''}</Badge>
  if (sourceType === 'teacher_question') return <Badge tone="indigo">Teacher practice question</Badge>
  return <Badge tone="rose">AI-generated practice</Badge>
}

export function AnswerKeyBadge({ status, autoGradable }: { status: 'none' | 'source_paper' | 'ai_generated' | 'teacher_key'; autoGradable: boolean }) {
  if (status === 'none') {
    return (
      <span className="text-xs text-stone-400">
        No answer key — {autoGradable ? '' : 'self-check · '}discuss with your teacher or the tutor
      </span>
    )
  }
  const label =
    status === 'source_paper'
      ? 'Answer key: from the uploaded paper (source checked, key unverified)'
      : status === 'teacher_key'
        ? 'Answer key: supplied by your teacher'
        : 'Answer key: AI-generated (unverified)'
  return <span className="text-xs font-medium text-stone-500">{label}{autoGradable ? '' : ' · withheld from auto-grading'}</span>
}

export function NeedsReviewBadge() {
  return (
    <Badge tone="rose">
      Needs review
    </Badge>
  )
}
