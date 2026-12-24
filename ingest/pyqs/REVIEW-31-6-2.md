# PYQ extraction review — Science, set 31-6-2 (CBSE year 2022)

**Status: STAGED — nothing has been written to the database.** No `pyqs` rows exist yet for this set; insertion awaits explicit authorization.

## Provenance

- Source: indexed `document_pages` of document `2751c6f7-36fd-4f5f-aef9-04aa36f961f4` ("Science (set 31-6-2)", uploaded 2026-12-20).
- Paper identity: CBSE Class X Science (086) Compartment (Term-2 format), Q.P. Code 31/6/2, Series SRQPE/C (2022; externally verified). Exam label: **Compartment Exam**.
- Language: **English pages only** (odd pages of the bilingual paper; Hindi mirror pages skipped). Automated scan: zero Devanagari / Gurmukhi / private-use characters in the extracted rows.
- Method: deterministic parser (`scripts/extract-pyqs.mjs`), no AI generation. Question text is **verbatim** from the indexed pages (whitespace collapsed, page headers/footers removed). Marks come from the paper's own section instructions (A 1×20, B 2×6, C 3×7, D 5×3, E 4×3 = 80 ✓). Nothing invented: no options rewritten, no subscripts restored, no answers added (answer_text stays NULL — the question paper has no printed answers).

## Extraction stats

| Metric | Value |
| --- | --- |
| Questions | 15 |
| Rows | 15 |
| Chapter-mapped | 13 |
| Unmapped (chapter_id null) | 2 |
| Marks total | 40 (paper total: 80) |

| Chapter | Questions |
| --- | --- |
| Ch 13 — Our Environment | 2 |
| Ch 12 — Magnetic Effects of Electric Current | 1 |
| Ch 8 — Heredity | 3 |
| Ch 7 — How do Organisms Reproduce? | 2 |
| Ch 4 — Carbon and its Compounds | 2 |
| Ch 11 — Electricity | 3 |

## Chapter mapping confidence

Keyword-scored against the 13 canonical chapters (`ingest/pyqs/chapter-map.json`); the winning chapter had to beat the runner-up by ≥15%. Borderline rows worth a human glance:

None — every winner beat the runner-up by a wide margin.

## Review notes

- **Q1** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q2** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q3** (ℹ note): part (a) is truncated at the source scan — only 'respectively. Statistical probability of getting either a male or a' survives; the complete OR alternative (b) is the Tt x tt cross
- **Q6** (ℹ note): belongs to Periodic Classification of Elements, which is outside the 13-chapter syllabus map — left chapter-null
- **Q7** (✖ figure): the organic compound structures are images and are lost in the indexed text; the sub-parts identify their functional group
- **Q10** (✖ figure): the resistor-combination diagrams are images and are lost in the indexed text; the options/sub-parts reference circuits I-IV
- **Q12** (✖ figure): the compound structure is an image and is lost in the indexed text; the sub-parts identify its heteroatom/functional group
- **Q13** (ℹ note): the question stem is truncated at the source scan (only '(a)' and the tail 'O and (ii) YH be placed ?' survive); it belongs to Periodic Classification of Elements, outside the 13-chapter map — left chapter-null
- **Q14** (✖ figure): the question depends on a printed figure that is not in the indexed text
- **Q15** (⚠ minor): subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")


✖ **figure-flagged rows** (Q7, Q10, Q12, Q14) are unusable without their printed diagrams. Recommended: insert with status `archived`. **Decision needed per set.**


## Insert mapping (for authorization)

Each row would insert into `pyqs` via `scripts/insert-pyqs.mjs` (same effect as the master 'pyqs' action, including `syncPyqChunk`):

| pyqs column | value |
| --- | --- |
| subject_id | `070326cf-bcfe-4620-89ba-1cd1b63e0e5f` (Class 10 Science) |
| year | `2022` |
| exam | `Board Exam (set 31-6-2)` |
| question_no | `Q1` … `Q15` |
| marks | per section (1/2/3/5/4) |
| question_text | verbatim English text below |
| chapter_id | from `ingest/pyqs/chapter-map.json` (canonical chapter UUIDs; never invented) |
| answer_text | NULL (no printed answers in a question paper) |
| status | `active` (recommended `archived` for the ✖ figure rows above) |

## Full listing (verbatim)

### Q1 · Section A · 2 marks · Ch 13 — Our Environment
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

### Q2 · Section A · 2 marks · Ch 12 — Magnetic Effects of Electric Current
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

### Q3 · Section A · 2 marks · Ch 8 — Heredity
> ℹ note: part (a) is truncated at the source scan — only 'respectively. Statistical probability of getting either a male or a' survives; the complete OR alternative (b) is the Tt x tt cross


```
(a)
respectively. Statistical probability of getting either a male or a
OR
31/6/2 3 P.T.O.
(b) If we cross a tall plant (Tt) with a short plant (tt), what ratio of (Tt)
and (tt) plants shall we obtain in F generation ? Show with the
help of a diagram (flow chart) only.
```

### Q4 · Section A · 2 marks · Ch 8 — Heredity

```
The number of chromosomes in the progeny of sexually reproducing
organisms is restored. Comment.
```

### Q5 · Section A · 2 marks · Ch 7 — How do Organisms Reproduce?

```
Mention the changes that occur in the following after fertilisation in a
flower :
(a) Petals
(b) Zygote
(c) Ovary
(d) Ovule
```

### Q6 · Section A · 2 marks · Ch null
> ℹ note: belongs to Periodic Classification of Elements, which is outside the 13-chapter syllabus map — left chapter-null


```
Consider the four elements of the 3rd period of the Modern Periodic Table
as given below :
(i) Si, (ii) Na, (iii) Cl, and (iv) Ar
Which of these is
(a) most metallic,
(b) a noble gas,
(c) most electronegative, and
(d) a metalloid ?
```

### Q7 · Section A · 2 marks · Ch 4 — Carbon and its Compounds
> ✖ figure: the organic compound structures are images and are lost in the indexed text; the sub-parts identify their functional group


```
Consider the following organic compounds :
(a) Name the functional group present in these compounds.
(b) Write the general formula of the compounds having this functional
group. 2
31/6/2 5 P.T.O.
```

### Q8 · Section A · 3 marks · Ch 13 — Our Environment

```
Give reasons for the following :
(a) The existence of decomposers is essential in a biosphere.
(b) Flow of energy is unidirectional in a food chain.
(c) A food chain generally consists of only three or four trophic levels.
```

### Q9 · Section A · 3 marks · Ch 11 — Electricity

```
Define the term electric power. An electric device of resistance R when
connected across an electric source of voltage V draws a current I. Derive
an expression for the power in terms of resistance R and voltage V. What
is the power of a device of resistance 400 operating at 200 V ?
```

### Q10 · Section A · 3 marks · Ch 11 — Electricity
> ✖ figure: the resistor-combination diagrams are images and are lost in the indexed text; the options/sub-parts reference circuits I-IV


```
(a) The values of current I flowing through a resistor for the
corresponding values of potential difference V across it are given
below :
V (volts) 1.5 3.0 6.0 9.0
I (amperes) 0.5 1.0 2.0 3.0
(i) Plot a graph between V and I.
(ii) Why should this graph pass through the origin ?
(iii) Name and state the law which is represented by the graph.
OR
(b) Find the equivalent resistance of the following combinations of
resistors :
31/6/2 7 P.T.O.
```

### Q11 · Section A · 3 marks · Ch 7 — How do Organisms Reproduce?

```
(a) Explain the surgical method of contraception used by (i) males, and
(ii) females to prevent fertilisation.
(b) Write the role of oral pills taken by women as a contraceptive.
```

### Q12 · Section A · 3 marks · Ch 4 — Carbon and its Compounds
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

### Q13 · Section A · 3 marks · Ch null
> ℹ note: the question stem is truncated at the source scan (only '(a)' and the tail 'O and (ii) YH be placed ?' survive); it belongs to Periodic Classification of Elements, outside the 13-chapter map — left chapter-null


```
(a)
O and (ii) YH be placed ?
31/6/2 9 P.T.O.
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
(a) State what is observed in the galvanometer, when
(i) the key is closed.
(ii) the key is opened.
(b) Define the phenomenon involved in this case.
31/6/2 11 P.T.O.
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
(a) Mention the dominant traits observed in F generation.
(b) Write any two contrasting visible characters other than the ones
shown above, taken by Mendel for his experiment.
31/6/2 13 P.T.O.
(c) (i) Give reason why the traits which were not visible in
the seeds of F generation reappeared in the seeds of
F generation. Write the ratio of different types of seeds
obtained in F generation in this case.
OR
(ii) What is meant by the terms (I) dominant, and (II) recessive
traits ? Explain.
31/6/2 15 P.T.O.
```
