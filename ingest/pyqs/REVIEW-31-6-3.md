# PYQ extraction review — Science, set 31-6-3 (CBSE year 2022)

**Status: STAGED — nothing has been written to the database.** No `pyqs` rows exist yet for this set; insertion awaits explicit authorization.

## Provenance

- Source: indexed `document_pages` of document `a82381dd-c633-4ca6-be8f-e750e03c924d` ("Science (set 31-6-3)", uploaded 2026-12-20).
- Paper identity: CBSE Class X Science (086) Compartment (Term-2 format), Q.P. Code 31/6/3, Series SRQPE/C (2022; externally verified). Exam label: **Compartment Exam**.
- Language: **English pages only** (odd pages of the bilingual paper; Hindi mirror pages skipped). Automated scan: zero Devanagari / Gurmukhi / private-use characters in the extracted rows.
- Method: deterministic parser (`scripts/extract-pyqs.mjs`), no AI generation. Question text is **verbatim** from the indexed pages (whitespace collapsed, page headers/footers removed). Marks come from the paper's own section instructions (A 1×20, B 2×6, C 3×7, D 5×3, E 4×3 = 80 ✓). Nothing invented: no options rewritten, no subscripts restored, no answers added (answer_text stays NULL — the question paper has no printed answers).

## Extraction stats

| Metric | Value |
| --- | --- |
| Questions | 15 |
| Rows | 15 |
| Chapter-mapped | 12 |
| Unmapped (chapter_id null) | 3 |
| Marks total | 40 (paper total: 80) |

| Chapter | Questions |
| --- | --- |
| Ch 4 — Carbon and its Compounds | 2 |
| Ch 7 — How do Organisms Reproduce? | 2 |
| Ch 12 — Magnetic Effects of Electric Current | 1 |
| Ch 13 — Our Environment | 2 |
| Ch 8 — Heredity | 2 |
| Ch 11 — Electricity | 3 |

## Chapter mapping confidence

Keyword-scored against the 13 canonical chapters (`ingest/pyqs/chapter-map.json`); the winning chapter had to beat the runner-up by ≥15%. Borderline rows worth a human glance:

None — every winner beat the runner-up by a wide margin.

## Review notes

- **Q1** (ℹ note): the question stem is heavily truncated at the source scan ('group and 3rd period of Modern Periodic Table ...'); it belongs to Periodic Classification of Elements, outside the 13-chapter map — left chapter-null
- **Q3** (✖ figure): the eye-defect diagram is an image and is lost in the indexed text; the sub-parts analyse it
- **Q5** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q6** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q7** (ℹ note): part (a) is truncated at the source scan — only 'respectively. Statistical probability of getting either a male or a reason.' survives; the complete OR alternative (b) is the Tt x tt cross
- **Q8** (✖ figure): the compound structure is an image and is lost in the indexed text; the sub-parts identify its heteroatom/functional group
- **Q9** (ℹ note): the question stem is lost at the source scan — only the tail '(ii) O and (ii) YH be placed ?' survives; it belongs to Periodic Classification of Elements, outside the 13-chapter map — left chapter-null
- **Q10** (✖ figure): the electric circuit diagram is an image and is lost in the indexed text; the question requires its resistor values
- **Q14** (✖ figure): the question depends on a printed figure that is not in the indexed text
- **Q15** (⚠ minor): subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")


✖ **figure-flagged rows** (Q3, Q8, Q10, Q14) are unusable without their printed diagrams. Recommended: insert with status `archived`. **Decision needed per set.**


## Insert mapping (for authorization)

Each row would insert into `pyqs` via `scripts/insert-pyqs.mjs` (same effect as the master 'pyqs' action, including `syncPyqChunk`):

| pyqs column | value |
| --- | --- |
| subject_id | `070326cf-bcfe-4620-89ba-1cd1b63e0e5f` (Class 10 Science) |
| year | `2022` |
| exam | `Board Exam (set 31-6-3)` |
| question_no | `Q1` … `Q15` |
| marks | per section (1/2/3/5/4) |
| question_text | verbatim English text below |
| chapter_id | from `ingest/pyqs/chapter-map.json` (canonical chapter UUIDs; never invented) |
| answer_text | NULL (no printed answers in a question paper) |
| status | `active` (recommended `archived` for the ✖ figure rows above) |

## Full listing (verbatim)

### Q1 · Section A · 2 marks · Ch null
> ℹ note: the question stem is heavily truncated at the source scan ('group and 3rd period of Modern Periodic Table ...'); it belongs to Periodic Classification of Elements, outside the 13-chapter map — left chapter-null


```
group and 3rd period of Modern Periodic
Table.
(a) o members of the same group.
(b)
```

### Q2 · Section A · 2 marks · Ch 4 — Carbon and its Compounds

```
Carbon forms compounds mainly by covalent bonding. Why ?
```

### Q3 · Section A · 2 marks · Ch null
> ✖ figure: the eye-defect diagram is an image and is lost in the indexed text; the sub-parts analyse it


```
Name the parts A, B and C of the diagram given below. Write a function
of the part B.
```

### Q4 · Section A · 2 marks · Ch 7 — How do Organisms Reproduce?

```
What is placenta ? Why is it extremely essential for the
development of embryo ?
31/6/3 3 P.T.O.
```

### Q5 · Section A · 2 marks · Ch 12 — Magnetic Effects of Electric Current
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) (i) A magnetic compass shows a deflection when placed near a
current carrying wire. How will the deflection of the
compass get affected if the current in the wire is increased ?
What does it indicate ?
(ii) State Right hand thumb rule.
OR
(b) List two factors on which the strength of magnetic field at a point
due to a current carrying straight conductor depends. State the
rule that determines the direction of magnetic field produced in
this case.
```

### Q6 · Section A · 2 marks · Ch 13 — Our Environment
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) (i) Why are crop fields considered as artificial ecosystems ?
(ii) Write a common food chain of four steps operating in a
terrestrial ecosystem.
OR
(b) (i) Why should biodegradable and non-biodegradable wastes be
discarded separately ?
(ii) What destructive effect do chlorofluorocarbons bring about
in the atmosphere and to the mankind ?
```

### Q7 · Section A · 2 marks · Ch 8 — Heredity
> ℹ note: part (a) is truncated at the source scan — only 'respectively. Statistical probability of getting either a male or a reason.' survives; the complete OR alternative (b) is the Tt x tt cross


```
(a)
respectively. Statistical probability of getting either a male or a
reason.
OR
(b) If we cross a tall plant (Tt) with a short plant (tt), what ratio of (Tt)
and (tt) plants shall we obtain in F generation ? Show with the
help of a diagram (flow chart) only.
31/6/3 5 P.T.O.
```

### Q8 · Section A · 3 marks · Ch 4 — Carbon and its Compounds
> ✖ figure: the compound structure is an image and is lost in the indexed text; the sub-parts identify its heteroatom/functional group


```
(a) (i) In the given below compound
identify (I) the heteroatom, and (II) the functional group.
(ii) Write the structural formula of butane (C H ).
(iii) Draw the complete structure of the molecule of
(I) Cyclohexane, and (II) Benzene.
Which of the two is unsaturated ?
OR
(b) (i) A compound with molecular formula C H O has two isomers.
(I) Draw the structures of both the isomers.
(II) Write their functional group.
(ii) Why are the compounds of carbon exceptionally
stable ?
```

### Q9 · Section A · 3 marks · Ch null
> ℹ note: the question stem is lost at the source scan — only the tail '(ii) O and (ii) YH be placed ?' survives; it belongs to Periodic Classification of Elements, outside the 13-chapter map — left chapter-null


```
(a)
31/6/3 7 P.T.O.
O and (ii) YH be placed ?
```

### Q10 · Section A · 3 marks · Ch 11 — Electricity
> ✖ figure: the electric circuit diagram is an image and is lost in the indexed text; the question requires its resistor values


```
(a) Find the current flowing through the following electric circuit :
OR
(b) List three advantages of connecting electrical appliances in
parallel with the mains instead of connecting them in series.
```

### Q11 · Section A · 3 marks · Ch 7 — How do Organisms Reproduce?

```
Differentiate between binary fission and multiple fission giving one
example for each.
```

### Q12 · Section A · 3 marks · Ch 13 — Our Environment

```
Give reasons for the following :
(a) The existence of decomposers is essential in a biosphere.
(b) Flow of energy is unidirectional in a food chain.
(c) A food chain generally consists of only three or four trophic levels.
```

### Q13 · Section A · 3 marks · Ch 11 — Electricity

```
Define the term electric power. An electric device of resistance R when
connected across an electric source of voltage V draws a current I. Derive
an expression for the power in terms of resistance R and voltage V. What
is the power of a device of resistance 400 operating at 200 V ?
31/6/3 9 P.T.O.
This section has 2 case-based questions (14 and 15). Each case is followed by
3 sub-questions (a), (b) and (c). Parts (a) and (b) are compulsory. However, an
internal choice has been provided in part (c).
```

### Q14 · Section A · 4 marks · Ch 11 — Electricity
> ✖ figure: the question depends on a printed figure that is not in the indexed text


```
Take two different coils of copper wire having large number of turns, say
50 and 100 turns respectively. Insert them over a non-conducting roll as
shown in the given figure. Connect the Coil-1, having large number of
turns, in series with a battery and a plug key. Also connect the other
Coil-2 with a galvanometer.
(a) Name the two coils used in the given activity.
(b) Define the phenomenon involved in this case.
31/6/3 11 P.T.O.
(c) (i) Explain the reason for the current which is responsible for
the deflection in the galvanometer.
OR
(ii) A coil AB of copper wire is connected to a galvanometer as
shown in the figure. What is observed when N-pole of a
strong bar magnet is
(I) pushed into the coil, and
(II) held stationary inside the coil ?
State the reason for each observation.
```

### Q15 · Section A · 4 marks · Ch 8 — Heredity
> ⚠ minor: subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")


```
A student crossed pea plants having round and yellow seeds with pea
plants having wrinkled and green seeds. He found that only one type of
seeds were produced in the F generation. When these F generation pea
plants were self-pollinated with each other, then in addition to the seed
type of F generation, some new types of seed combinations were also
obtained in the F generation.
(a) Which traits in the above mentioned cross are dominant traits ?
(b) What are the new possible combinations of seeds likely to be
observed in F generation ?
31/6/3 13 P.T.O.
(c) (i) Give reason why the traits which were not visible in
the seeds of F generation reappeared in the seeds of
F generation. Write the ratio of different types of seeds
obtained in F generation in this case.
OR
(ii) What is meant by the terms (I) dominant, and (II) recessive
traits ? Explain.
31/6/3 15 P.T.O.
```
