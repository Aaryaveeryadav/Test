# PYQ extraction review — Science, set 31-3-1 (CBSE year 2025)

**Status: STAGED — nothing has been written to the database.** No `pyqs` rows exist yet for this set; insertion awaits explicit authorization.

## Provenance

- Source: indexed `document_pages` of document `642d18f9-7ebe-4d8d-832e-8eec7387409c` ("Science (set 31-3-1)", uploaded 2026-12-20).
- Paper identity: CBSE Class X Science (086), Q.P. Code 31/3/1, Series 1GEFH (Feb 2025 exam series; year recorded as **2025**).
- Language: **English pages only** (odd pages of the bilingual paper; Hindi mirror pages skipped). Automated scan: zero Devanagari / Gurmukhi / private-use characters in the extracted rows.
- Method: deterministic parser (`scripts/extract-pyqs.mjs`), no AI generation. Question text is **verbatim** from the indexed pages (whitespace collapsed, page headers/footers removed). Marks come from the paper's own section instructions (A 1×20, B 2×6, C 3×7, D 5×3, E 4×3 = 80 ✓). Nothing invented: no options rewritten, no subscripts restored, no answers added (answer_text stays NULL — the question paper has no printed answers).

## Extraction stats

| Metric | Value |
| --- | --- |
| Questions | 39 |
| Rows | 39 |
| Chapter-mapped | 39 |
| Unmapped (chapter_id null) | 0 |
| Marks total | 80 (paper total: 80) |

| Chapter | Questions |
| --- | --- |
| Ch 1 — Chemical Reactions and Equations | 3 |
| Ch 2 — Acids, Bases and Salts | 4 |
| Ch 3 — Metals and Non-metals | 3 |
| Ch 4 — Carbon and its Compounds | 2 |
| Ch 7 — How do Organisms Reproduce? | 3 |
| Ch 6 — Control and Coordination | 4 |
| Ch 5 — Life Processes | 3 |
| Ch 9 — Light – Reflection and Refraction | 2 |
| Ch 10 — The Human Eye and the Colourful World | 3 |
| Ch 11 — Electricity | 3 |
| Ch 12 — Magnetic Effects of Electric Current | 4 |
| Ch 13 — Our Environment | 3 |
| Ch 8 — Heredity | 2 |

## Chapter mapping confidence

Keyword-scored against the 13 canonical chapters (`ingest/pyqs/chapter-map.json`); the winning chapter had to beat the runner-up by ≥15%. Borderline rows worth a human glance:

- **Q25** → Ch 10 — The Human Eye and the Colourful World (score 5 vs runner-up 4)
- **Q27** → Ch 3 — Metals and Non-metals (score 10 vs runner-up 6)
- **Q28** → Ch 2 — Acids, Bases and Salts (score 13 vs runner-up 7)
- **Q34** → Ch 3 — Metals and Non-metals (score 25 vs runner-up 13)
- **Q37** → Ch 2 — Acids, Bases and Salts (score 10 vs runner-up 6)

## Review notes

- **Q1** (✖ figure): the chemical equation to balance is an image lost in the indexed text
- **Q2** (⚠ minor): chemical formula subscripts lost by OCR in the options
- **Q4** (✖ figure): the hydrocarbon structures (the substance of the question) are printed as images and are lost in the indexed text
- **Q11** (✖ figure): the refractive-index values/symbols are printed as images and are lost in the indexed text; the options are missing
- **Q21** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q25** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q27** (⚠ minor): chemical formula subscripts lost by OCR in the options
- **Q28** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q30** (⚠ minor): subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")
- **Q32** (✖ figure): the question depends on a printed figure that is not in the indexed text
- **Q34** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q35** (✖ figure): the question depends on a printed figure that is not in the indexed text
- **Q36** (✖ figure): alternative (b)(ii) is garbled at the source scan — the mirror's focal length and object distance are lost; the question cannot be answered as printed
- **Q37** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q38** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q39** (✖ figure): the question depends on a printed figure that is not in the indexed text


✖ **figure-flagged rows** (Q1, Q4, Q11, Q32, Q35, Q36, Q39) are unusable without their printed diagrams. Recommended: insert with status `archived`. **Decision needed per set.**


## Insert mapping (for authorization)

Each row would insert into `pyqs` via `scripts/insert-pyqs.mjs` (same effect as the master 'pyqs' action, including `syncPyqChunk`):

| pyqs column | value |
| --- | --- |
| subject_id | `070326cf-bcfe-4620-89ba-1cd1b63e0e5f` (Class 10 Science) |
| year | `2025` |
| exam | `Board Exam (set 31-3-1)` |
| question_no | `Q1` … `Q39` |
| marks | per section (1/2/3/5/4) |
| question_text | verbatim English text below |
| chapter_id | from `ingest/pyqs/chapter-map.json` (canonical chapter UUIDs; never invented) |
| answer_text | NULL (no printed answers in a question paper) |
| status | `active` (recommended `archived` for the ✖ figure rows above) |

## Full listing (verbatim)

### Q1 · Section A · 1 mark · Ch 1 — Chemical Reactions and Equations
> ✖ figure: the chemical equation to balance is an image lost in the indexed text


```
Consider the following chemical equation :
To balance this chemical equation, the values of ‘p’, ‘q’, ‘r’ and ‘s’ must be
respectively :
(A) 3, 2, 2, 1 (B) 2, 3, 3,
(C) 2, 3, 1, 3 (D) 3, 1, 2,
```

### Q2 · Section A · 1 mark · Ch 2 — Acids, Bases and Salts
> ⚠ minor: chemical formula subscripts lost by OCR in the options


```
Which of the given option represents a family of salts ?
(A) NaCl, Na SO , CaSO (B) K SO , Na SO , CaSO
(C) NaNO , CaCO , Na CO (D) MgSO , CuSO , MgCl
```

### Q3 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
The most common method of extraction of metals from their oxide ores
is :
(A) Reduction with carbon
(B) Reduction with hydrogen
(C) Reduction with aluminium
(D) Electrolytic reduction
```

### Q4 · Section A · 1 mark · Ch 4 — Carbon and its Compounds
> ✖ figure: the hydrocarbon structures (the substance of the question) are printed as images and are lost in the indexed text


```
Given below are the structures of some hydrocarbons. Select the two
structures which are related to each other from the given options :
HHH H H H H
HHH
(A) (i) and (iv)
(B) (ii) and (iv)
(C) (ii) and (iii)
(D) (i) and (iii)
```

### Q5 · Section A · 1 mark · Ch 4 — Carbon and its Compounds

```
Choose the incorrect statement about the common reaction used in
hydrogenation of vegetable oils.
(A) It is an addition reaction.
(B) It takes place in the presence of nickel or palladium catalyst.
(C) The product contains only single bonds between carbon atoms.
(D) It is an addition reaction which occurs in the presence of an acid
catalyst.
```

### Q6 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

```
Match Column-I with Column-II and select the correct option from the
choices provided.
Column-I Column-II
a. Site of fertilisation of egg with the sperm (i) Vagina
b. Site of implantation of embryo (ii) Uterus
c. Site of entry of sperm into the female reproductive (iii) Oviduct
tract
d. Site through which the waste materials generated (iv) Placenta
by the developing embryo are removed
(v) Cervix
```

### Q7 · Section A · 1 mark · Ch 6 — Control and Coordination

```
The part of the brain which maintains the posture and balance of the
body is :
(A) Pons (B) Cerebrum
(C) Cerebellum (D) Medulla
```

### Q8 · Section A · 1 mark · Ch 6 — Control and Coordination

```
The plant hormone present in greater concentration in the areas of
rapidly dividing cells is :
(A) Auxin (B) Cytokinins
(C) Gibberellins (D) Abscisic acid
```

### Q9 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

```
Select a pair of bisexual flowers from the following :
(A) Papaya and mustard (B) Hibiscus and mustard
(C) Hibiscus and papaya (D) Hibiscus and watermelon
```

### Q10 · Section A · 1 mark · Ch 5 — Life Processes

```
The gastric glands present in the wall of the stomach release :
(A) Mucus and Trypsin
(B) Pepsin and Trypsin
(C) Mucus and Pepsin
(D) Pepsin and Salivary amylase
```

### Q11 · Section A · 1 mark · Ch 9 — Light – Reflection and Refraction
> ✖ figure: the refractive-index values/symbols are printed as images and are lost in the indexed text; the options are missing


```
Absolute refractive index of water and glass is and respectively. If
the speed of light in glass is 2 10 m/s, the speed of light in water is :
```

### Q12 · Section A · 1 mark · Ch 10 — The Human Eye and the Colourful World

```
When a beam of white light passes through a region of very fine dust
particles, the colour of light that scatters the most in that region is :
(A) red (B) orange
(C) blue (D) yellow
```

### Q13 · Section A · 1 mark · Ch 11 — Electricity

```
A wire of length ‘l’ is gradually stretched so that its length increases to 3l.
If its original resistance is R, then its new resistance will be :
(A) 3R (B) 6R
(C) 9R (D) 27R
```

### Q14 · Section A · 1 mark · Ch 12 — Magnetic Effects of Electric Current

```
Which one of the following statements is not true about a bar magnet ?
(A) It sets itself in north-south direction when suspended freely.
(B) It has attractive power for iron filings.
(C) It produces magnetic field lines.
(D) The direction of magnetic field lines inside a bar magnet is from its
north pole to its south pole.
```

### Q15 · Section A · 1 mark · Ch 12 — Magnetic Effects of Electric Current

```
The strength of magnetic field produced inside a long straight current
carrying solenoid does not depend upon :
(A) number of turns in the solenoid
(B) direction of current flowing through the solenoid
(C) material of the core filled inside the solenoid
(D) radius of the coil of the solenoid
```

### Q16 · Section A · 1 mark · Ch 13 — Our Environment

```
Other than the abiotic components, which of the given biotic components
are not required to make an aquarium with small herbivorous fishes a
self-sustaining system ?
(i) Aquatic plants and aquatic animals
(ii) Terrestrial plants and terrestrial animals
(iii) Decomposers as bacteria and fungi
(iv) Consumers as clown fishes and sea urchins
(A) (i) and (iv) (B) (ii) and (iii)
(C) (i) and (iii) (D) (ii) and (iv)
```

### Q17 · Section A · 1 mark · Ch 1 — Chemical Reactions and Equations

```
Assertion (A) : Hydrogen gas is not evolved when a metal reacts with
nitric acid.
Reason (R) : Nitric acid is a strong reducing agent and reduces the
hydrogen produced in the reaction to water.
```

### Q18 · Section A · 1 mark · Ch 6 — Control and Coordination

```
Assertion (A) : In our actions of writing or talking, our nervous system
communicates with the muscles.
Reason (R) : Cranial nerves and spinal nerves form the peripheral
nervous system.
```

### Q19 · Section A · 1 mark · Ch 12 — Magnetic Effects of Electric Current

```
Assertion (A) : Magnetic field lines around a bar magnet never intersect
each other.
Reason (R) : Magnetic field produced by a bar magnet is a quantity
that has both magnitude and direction.
```

### Q20 · Section A · 1 mark · Ch 13 — Our Environment

```
Assertion (A) : Use of jute bags for shopping reduces pollution.
Reason (R) : Jute is biodegradable and its bag may be reused as and
when needed.
```

### Q21 · Section B · 2 marks · Ch 1 — Chemical Reactions and Equations
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) List the possible sources of energy required in decomposition
reactions. Illustrate any one with a suitable example.
OR
(b) What is observed when hydrated ferrous sulphate crystals are
heated in a dry boiling tube ? Give balanced chemical equation(s)
of the reactions(s) that occur(s).
```

### Q22 · Section B · 2 marks · Ch 2 — Acids, Bases and Salts

```
(a) Write the formula of the ions which (i) acids, and (ii) bases
generate in water solutions.
(b) Dry HCl gas does not change the colour of dry litmus paper. Why ?
```

### Q23 · Section B · 2 marks · Ch 5 — Life Processes

```
State the main function of veins in human circulatory system. Why do
they not need thick walls ?
```

### Q24 · Section B · 2 marks · Ch 8 — Heredity

```
(a) Explain how the proteins control the ‘characteristics’ in an
organism with the help of an example of ‘tallness’ trait in pea
plant.
(b) Name the section of DNA that controls the ‘characteristics’ in an
organism.
```

### Q25 · Section B · 2 marks · Ch 10 — The Human Eye and the Colourful World
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) A student has difficulty in reading his textbooks but can read the
blackboard clearly while sitting in the last row. Name the defect of
vision the student is suffering from. List two reasons due to which
this defect arises. Write the nature of the lenses required to correct
this defect.
OR
(b) Draw a ray diagram to show the path of a ray of light falling
obliquely on one of the refracting faces of a triangular glass prism
and mark the angle of deviation on it.
```

### Q26 · Section B · 2 marks · Ch 11 — Electricity

```
An electric kettle is rated 230 V; 1000 W. Calculate the resistance of its
heating element when in operation.
```

### Q27 · Section C · 3 marks · Ch 3 — Metals and Non-metals
> ⚠ minor: chemical formula subscripts lost by OCR in the options


```
(a) What is a reactivity series of elements ? How is it developed ?
Arrange the following elements as they are arranged in the
reactivity series :
Aluminum, Calcium, Copper, Lead
(b) Write balanced chemical equation to show the reaction of
iron (III) oxide (Fe O ) with aluminium.
```

### Q28 · Section C · 3 marks · Ch 2 — Acids, Bases and Salts
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) Common salt is an important raw material for various chemicals of
daily use. State in brief the method of preparation of
(i) Sodium hydroxide, and (ii) Sodium hydrogen carbonate from
common salt. Write balanced chemical equations of the reactions
that occur.
OR
(b) Design an experimental set-up to demonstrate that ‘‘Alcohol and
glucose contain hydrogen but are not categorised as acids’’. Also
give the reason to justify this fact.
```

### Q29 · Section C · 3 marks · Ch 5 — Life Processes

```
On the basis of the characteristics of the processes given in the brackets
in each case, differentiate between the following :
(a) Products of breakdown of pyruvate in aerobic and anaerobic
respiration in human beings (product(s) of the processes)
(b) Respiration and photosynthesis in plants (gas released)
(c) Respiration in terrestrial animals and fishes (organs involved)
```

### Q30 · Section C · 3 marks · Ch 8 — Heredity
> ⚠ minor: subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")


```
A pure pea plant having round (R), yellow (Y) seeds is crossed with
another pure pea plant having wrinkled (r), green (y) seeds. Subsequently
F progeny is self-pollinated to obtain F progeny.
(a) What do the seeds of F generation look like ?
(b) Give the possible combinations of traits in seeds of F generation.
Also give their ratio.
(c) State the reason of obtaining seeds of new combination of traits in
F generation.
```

### Q31 · Section C · 3 marks · Ch 10 — The Human Eye and the Colourful World

```
What is a rainbow ? Draw a labelled diagram to show its formation.
```

### Q32 · Section C · 3 marks · Ch 12 — Magnetic Effects of Electric Current
> ✖ figure: the question depends on a printed figure that is not in the indexed text


```
Consider a rectangular cardboard having two holes P and Q through
which a current carrying circular loop has been inserted as shown in the
diagram.
(a) Make this diagram on your answer sheet and draw three magnetic
field lines, one each passing through the points 1 (near P), 2 (at the
centre of the loop) and 3 (near Q).
(b) List two factors on which the intensity of the magnetic field
produced at the centre of the loop depends.
(c) Name the rule you will apply to determine the direction of
magnetic field produced due to a current carrying straight
conductor.
```

### Q33 · Section C · 3 marks · Ch 13 — Our Environment

```
(a) ‘‘In a food chain energy flow is unidirectional.’’ Give two reasons for
the given statement.
(b) If 10,000 J energy is available at the producer level, how much
energy will be available to the secondary consumers ? Give reason
to justify your answer.
```

### Q34 · Section D · 5 marks · Ch 3 — Metals and Non-metals
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) (i) Consider the following metals :
K, Ca, Al, Cu, Ag, Fe
Select from the above metals, a metal which
I. does not react with oxygen even at high temperature.
II. reacts with oxygen at ordinary temperature and
forms a protective oxide layer which prevents the
metal from further oxidation.
III. catches fire when kept in the open.
IV. does not burn in oxygen but the hot metal is coated
with a black coloured oxide layer.
(ii) What are amphoteric oxides ? With the help of balanced
chemical equations show that aluminium oxide is an
amphoteric oxide.
(iii) What are alkalis ? Give one example.
OR
(b) (i) With the help of balanced chemical equations state the
process of extracting (I) mercury from its ore called cinnabar,
and (II) copper from its sulphide ore.
(ii) Silver and copper articles slowly lose their shiny surfaces
when exposed to air. Name the compounds formed on
(I) silver articles, and (II) copper articles in the form of
coating.
```

### Q35 · Section D · 5 marks · Ch 7 — How do Organisms Reproduce?
> ✖ figure: the question depends on a printed figure that is not in the indexed text


```
(a) (i) Identify the parts ‘X’ and ‘Y’ in the figure given below :
(ii) Name the yellowish coloured structures produced by the
part labelled as ‘Y’.
(iii) Write the name of the process by which these are
transferred to the part labelled as ‘X’.
(iv) Explain the process of seed formation in a flowering plant.
OR
(b) (i) Name the type of asexual mode of reproduction shown in the
given figure.
(ii) Identify the unicellular organism in the diagram.
(iii) List any two advantages of asexual reproduction over sexual
reproduction.
(iv) Name and explain any one mode of asexual reproduction
observed in Hydra.
```

### Q36 · Section D · 5 marks · Ch 9 — Light – Reflection and Refraction
> ✖ figure: alternative (b)(ii) is garbled at the source scan — the mirror's focal length and object distance are lost; the question cannot be answered as printed


```
(a) (i) ‘‘In refraction of light through a rectangular glass slab, the
emergent ray is always parallel to the direction of the
incident ray.’’ Why ? Explain with the help of a ray diagram.
What happens when a ray of light falls normally on one of
the faces of a rectangular glass prism ? Draw diagram.
(ii) An object is placed at a distance of 30 cm from the optical
centre of a concave lens of focal length 20 cm. Use Lens
formula to determine the position of the image formed in
this case.
OR
(b) (i) A student wishes to study the image formation by a concave
mirror using candle flame as object. State the type of the
image formed by the mirror and mention the change in the
image formed, if any, that he observes when the candle
flame is gradually moved away from the pole of the mirror.
Draw a ray diagram to show the image formation when the
object distance is nearly equal to the radius of curvature of
the mirror.
(ii) A convex mirror used for rear-view on an automobile has a
mirror, use mirror formula to find the position of the image
of the bus as seen in the mirror.
```

### Q37 · Section E · 4 marks · Ch 2 — Acids, Bases and Salts
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
‘A’ and ‘B’ are two salts used for washing purposes. Salt ‘A’ is used for
bathing also. Four test tubes I, II, III and IV as mentioned below are
taken.
I. Rain water + solution of salt ‘A’
II. Rain water + solution of salt ‘B’
III. Tubewell water + solution of salt ‘A’
IV. Tubewell water + solution of salt ‘B’
The test tubes are shaken one by one almost identically for the
same time and the lengths of foam formed in each test tube is
noted.
(a) In which one of the four test tubes is the foam formed the
minimum ?
(b) Differentiate between salt A and salt B.
(c) (i) What are esters ? What happens when an ester reacts
with an alkali (say sodium hydroxide) ? Give chemical
equation for the reaction.
OR
(c) (ii) What is the cause of hardness of water ? Sometimes it
is observed that while bathing foam is formed with
difficulty and an insoluble substance is formed. Name
this substance and write the cause of its formation.
```

### Q38 · Section E · 4 marks · Ch 6 — Control and Coordination
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
A person while climbing up a rocky hill comes into a panic state and fear.
His body starts reacting in a ‘‘flight-or-flight’’ condition to adjust to the
dangerous and stressful situation.
Based on the above facts, answer the questions that follow.
(a) (i) Name the hormone secreted in the blood of the person in this
situation.
OR
(a) (ii) Name the source gland of the hormone secreted in this
condition.
(b) State any two responses in the body of the person as a result of the
secretion of this hormone.
(c) How does the action of the chemical signal in terms of hormones
differ from the electrical impulses via nerve cells ?
```

### Q39 · Section E · 4 marks · Ch 11 — Electricity
> ✖ figure: the question depends on a printed figure that is not in the indexed text


```
As shown in the diagram, an electric circuit consisting of an ammeter, a
Voltmeter and ammeter readings were recorded in the observation table
for four arrangements as given below :
Arrangement No. 1 – only resistor R in gap XY
Arrangement No. 2 – only resistor R in gap XY
Arrangement No. 3 – Resistors R and R in series in gap XY
Arrangement No. 4 – Resistors R and R in parallel in gap XY
Based on the observations, four V – I graphs A, B, C and D as shown in
figure were drawn. Study these graphs.
(a) Which one of the graphs represents the series combination of R
and R ?
(b) Which one of these graphs represents the parallel combination of
R and R ?
(c) (i) Show an arrangement of three resistors, each of resistance
10 , so that the combination has a resistance of 15 . Give
justification for your answer.
OR
(c) (ii) A battery of 6 V is connected with a series combination of
your answer.
```
