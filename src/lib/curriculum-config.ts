/**
 * Configuration for the generic master-curriculum CRUD pages.
 * All writes go through upsertCurriculumEntity which re-validates everything
 * server-side (this config drives the UI only).
 */
export interface FieldDef {
  name: string
  label: string
  type: 'text' | 'number' | 'textarea' | 'select'
  required?: boolean
  ref?: 'boards' | 'classes' | 'subjects' | 'chapters' | 'topics'
  help?: string
}

export interface EntityDef {
  key: string
  label: string
  /** Column that points at the parent entity (used for drill-down filtering). */
  parentKey?: 'board_id' | 'class_id' | 'subject_id' | 'chapter_id'
  /** The entity one level up (for the drill-down breadcrumb). */
  parentEntity?: string
  /** The entity one level down (drill-in target), where applicable. */
  childEntity?: string
  fields: FieldDef[]
  listColumns: { name: string; label: string; ref?: 'boards' | 'classes' | 'subjects' | 'chapters' | 'topics' }[]
}

export const CURRICULUM_ENTITIES: Record<string, EntityDef> = {
  boards: {
    key: 'boards',
    label: 'Boards',
    childEntity: 'classes',
    fields: [
      { name: 'name', label: 'Board name', type: 'text', required: true, help: 'e.g. CBSE, MP Board' }
    ],
    listColumns: [
      { name: 'name', label: 'Name' }
    ]
  },
  classes: {
    key: 'classes',
    label: 'Classes',
    parentKey: 'board_id',
    parentEntity: 'boards',
    childEntity: 'subjects',
    fields: [
      { name: 'board_id', label: 'Board', type: 'select', required: true, ref: 'boards' },
      { name: 'grade', label: 'Class number (1–14)', type: 'number', required: true },
      { name: 'label', label: 'Label (optional)', type: 'text' }
    ],
    listColumns: [
      { name: 'board_id', label: 'Board', ref: 'boards' },
      { name: 'grade', label: 'Class' },
      { name: 'label', label: 'Label' }
    ]
  },
  subjects: {
    key: 'subjects',
    label: 'Subjects',
    parentKey: 'class_id',
    parentEntity: 'classes',
    childEntity: 'chapters',
    fields: [
      { name: 'class_id', label: 'Class', type: 'select', required: true, ref: 'classes' },
      { name: 'name', label: 'Subject name', type: 'text', required: true },
      { name: 'code', label: 'Code', type: 'text', required: true }
    ],
    listColumns: [
      { name: 'class_id', label: 'Class', ref: 'classes' },
      { name: 'name', label: 'Name' },
      { name: 'code', label: 'Code' }
    ]
  },
  chapters: {
    key: 'chapters',
    label: 'Chapters',
    parentKey: 'subject_id',
    parentEntity: 'subjects',
    childEntity: 'topics',
    fields: [
      { name: 'subject_id', label: 'Subject', type: 'select', required: true, ref: 'subjects' },
      { name: 'number', label: 'Chapter number', type: 'number', required: true },
      { name: 'title', label: 'Title', type: 'text', required: true }
    ],
    listColumns: [
      { name: 'subject_id', label: 'Subject', ref: 'subjects' },
      { name: 'number', label: 'No.' },
      { name: 'title', label: 'Title' }
    ]
  },
  topics: {
    key: 'topics',
    label: 'Topics',
    parentKey: 'chapter_id',
    parentEntity: 'chapters',
    fields: [
      { name: 'chapter_id', label: 'Chapter', type: 'select', required: true, ref: 'chapters' },
      { name: 'title', label: 'Topic title', type: 'text', required: true },
      { name: 'description', label: 'Description', type: 'textarea' }
    ],
    listColumns: [
      { name: 'chapter_id', label: 'Chapter', ref: 'chapters' },
      { name: 'title', label: 'Title' }
    ]
  },
  textbooks: {
    key: 'textbooks',
    label: 'Textbooks',
    parentKey: 'subject_id',
    parentEntity: 'subjects',
    fields: [
      { name: 'subject_id', label: 'Subject', type: 'select', required: true, ref: 'subjects' },
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'author', label: 'Author', type: 'text' },
      { name: 'publisher', label: 'Publisher', type: 'text' },
      { name: 'edition', label: 'Edition', type: 'text' }
    ],
    listColumns: [
      { name: 'subject_id', label: 'Subject', ref: 'subjects' },
      { name: 'title', label: 'Title' },
      { name: 'publisher', label: 'Publisher' }
    ]
  },
  pyqs: {
    key: 'pyqs',
    label: 'Previous-year questions',
    parentKey: 'subject_id',
    parentEntity: 'subjects',
    fields: [
      { name: 'subject_id', label: 'Subject', type: 'select', required: true, ref: 'subjects' },
      { name: 'chapter_id', label: 'Chapter (optional)', type: 'select', ref: 'chapters' },
      { name: 'year', label: 'Exam year', type: 'number', required: true },
      { name: 'exam', label: 'Exam name', type: 'text', help: 'e.g. CBSE Board Exam' },
      { name: 'question_no', label: 'Question number', type: 'text' },
      { name: 'question_text', label: 'Question', type: 'textarea', required: true },
      { name: 'marks', label: 'Marks', type: 'number' },
      { name: 'answer_text', label: 'Model answer (optional)', type: 'textarea' }
    ],
    listColumns: [
      { name: 'subject_id', label: 'Subject', ref: 'subjects' },
      { name: 'year', label: 'Year' },
      { name: 'question_no', label: 'Q#' },
      { name: 'question_text', label: 'Question' }
    ]
  }
}

export const CURRICULUM_ORDER = [
  'boards',
  'classes',
  'subjects',
  'chapters',
  'topics',
  'textbooks',
  'pyqs'
] as const
