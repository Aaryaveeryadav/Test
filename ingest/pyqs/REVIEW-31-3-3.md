# PYQ extraction review — Science, set 31-3-3 (CBSE year 2025)

**Status: STAGED — nothing has been written to the database.** No `pyqs` rows exist yet for this set; insertion awaits explicit authorization.

## Provenance

- Source: indexed `document_pages` of document `3cdd2986-db1d-4173-b4ca-80a11fd5fd49` ("Science (set 31-3-3)", uploaded 2026-12-20).
- Paper identity: CBSE Class X Science (086), Q.P. Code 31/3/3, Series 1GEFH (Feb 2025 exam series; year recorded as **2025**).
- Language: **English pages only** (odd pages of the bilingual paper; Hindi mirror pages skipped). Automated scan: zero Devanagari / Gurmukhi / private-use characters in the extracted rows.
- Method: deterministic parser (`scripts/extract-pyqs.mjs`), no AI generation. Question text is **verbatim** from the indexed pages (whitespace collapsed, page headers/footers removed). Marks come from the paper's own section instructions (A 1×20, B 2×6, C 3×7, D 5×3, E 4×3 = 80 ✓). Nothing invented: no options rewritten, no subscripts restored, no answers added (answer_text stays NULL — the question paper has no printed answers).

## Extraction stats

| Metric | Value |
| --- | --- |
| Questions | 39 |
| Rows | 39 |
| Chapter-mapped | 38 |
| Unmapped (chapter_id null) | 1 |
| Marks total | 80 (paper total: 80) |

| Chapter | Questions |
| --- | --- |
| Ch 3 — Metals and Non-metals | 3 |
| Ch 1 — Chemical Reactions and Equations | 4 |
| Ch 4 — Carbon and its Compounds | 2 |
| Ch 2 — Acids, Bases and Salts | 3 |
| Ch 7 — How do Organisms Reproduce? | 3 |
| Ch 6 — Control and Coordination | 4 |
| Ch 5 — Life Processes | 3 |
| Ch 9 — Light – Reflection and Refraction | 2 |
| Ch 10 — The Human Eye and the Colourful World | 3 |
| Ch 12 — Magnetic Effects of Electric Current | 5 |
| Ch 13 — Our Environment | 3 |
| Ch 8 — Heredity | 2 |
| Ch 11 — Electricity | 1 |

## Chapter mapping confidence

Keyword-scored against the 13 canonical chapters (`ingest/pyqs/chapter-map.json`); the winning chapter had to beat the runner-up by ≥15%. Borderline rows worth a human glance:

- **Q7** → Ch 6 — Control and Coordination (score 10 vs runner-up 6)
- **Q25** → Ch 10 — The Human Eye and the Colourful World (score 5 vs runner-up 4)
- **Q27** → Ch 1 — Chemical Reactions and Equations (score 6 vs runner-up 4)
- **Q28** → Ch 2 — Acids, Bases and Salts (score 13 vs runner-up 7)
- **Q31** → Ch 10 — The Human Eye and the Colourful World (score 9 vs runner-up 6)
- **Q34** → Ch 3 — Metals and Non-metals (score 25 vs runner-up 13)
- **Q38** → Ch 2 — Acids, Bases and Salts (score 10 vs runner-up 6)

## Review notes

- **Q2** (✖ figure): the chemical equation to balance is an image lost in the indexed text
- **Q3** (✖ figure): the hydrocarbon structures (the substance of the question) are printed as images and are lost in the indexed text
- **Q5** (⚠ minor): chemical formula subscripts lost by OCR in the options
- **Q11** (ℹ note): option (D) is garbled at the source scan — the value after 'at a distance' (f/2) is lost
- **Q12** (ℹ note): option (B) is partially garbled at the source scan — only its trailing words 'of red light.' survive
- **Q21** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q25** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q26** (✖ figure): the question stem is truncated at the source scan — only its second half survived ('square ABCD as shown ...'); the '26.' marker was absent there and is restored in the fixture to keep numbering aligned
- **Q28** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q30** (⚠ minor): subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")
- **Q32** (✖ figure): the three diagrams showing a positive charge entering a magnetic field are images and are lost in the indexed text
- **Q34** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q35** (✖ figure): alternative (b)(ii) is garbled at the source scan — the mirror's focal length and object distance are lost; alternative (a) also needs ray diagrams, so both alternatives are figure-dependent
- **Q36** (✖ figure): the question depends on a printed figure that is not in the indexed text
- **Q37** (✖ figure): the question depends on a printed figure that is not in the indexed text
- **Q38** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q39** (ℹ note): internal choice: alternatives kept inline in one row, as printed


✖ **figure-flagged rows** (Q2, Q3, Q26, Q32, Q35, Q36, Q37) are unusable without their printed diagrams. Recommended: insert with status `archived`. **Decision needed per set.**


## Insert mapping (for authorization)

Each row would insert into `pyqs` via `scripts/insert-pyqs.mjs` (same effect as the master 'pyqs' action, including `syncPyqChunk`):

| pyqs column | value |
| --- | --- |
| subject_id | `070326cf-bcfe-4620-89ba-1cd1b63e0e5f` (Class 10 Science) |
| year | `2025` |
| exam | `Board Exam (set 31-3-3)` |
| question_no | `Q1` … `Q39` |
| marks | per section (1/2/3/5/4) |
| question_text | verbatim English text below |
| chapter_id | from `ingest/pyqs/chapter-map.json` (canonical chapter UUIDs; never invented) |
| answer_text | NULL (no printed answers in a question paper) |
| status | `active` (recommended `archived` for the ✖ figure rows above) |

## Full listing (verbatim)

### Q1 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
The most common method of extraction of metals from their oxide ores
is :
(A) Reduction with carbon
(B) Reduction with hydrogen
(C) Reduction with aluminium
(D) Electrolytic reduction
```

### Q2 · Section A · 1 mark · Ch 1 — Chemical Reactions and Equations
> ✖ figure: the chemical equation to balance is an image lost in the indexed text


```
Consider the following chemical equation :
To balance this chemical equation, the values of ‘p’, ‘q’, ‘r’ and ‘s’ must be
respectively :
(A) 3, 2, 2, 1 (B) 2, 3, 3,
(C) 2, 3, 1, 3 (D) 3, 1, 2,
```

### Q3 · Section A · 1 mark · Ch 4 — Carbon and its Compounds
> ✖ figure: the hydrocarbon structures (the substance of the question) are printed as images and are lost in the indexed text


```
Given below are the structures of some hydrocarbons. Select the two
structures which are related to each other from the given options :
HHH H H H H
HHH
(A) (i) and (iv) (B) (ii) and (iv)
(C) (ii) and (iii) (D) (i) and (iii)
```

### Q4 · Section A · 1 mark · Ch 4 — Carbon and its Compounds

```
Choose the incorrect statement about the common reaction used in
hydrogenation of vegetable oils.
(A) It is an addition reaction.
(B) It takes place in the presence of nickel or palladium catalyst.
(C) The product contains only single bonds between carbon atoms.
(D) It is an addition reaction which occurs in the presence of an acid
catalyst.
```

### Q5 · Section A · 1 mark · Ch 2 — Acids, Bases and Salts
> ⚠ minor: chemical formula subscripts lost by OCR in the options


```
Which of the given option represents a family of salts ?
(A) NaCl, Na SO , CaSO (B) K SO , Na SO , CaSO
(C) NaNO , CaCO , Na CO (D) MgSO , CuSO , MgCl
```

### Q6 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

```
Select a pair of bisexual flowers from the following :
(A) Papaya and mustard (B) Hibiscus and mustard
(C) Hibiscus and papaya (D) Hibiscus and watermelon
```

### Q7 · Section A · 1 mark · Ch 6 — Control and Coordination

```
The growth of the pollen tubes towards ovules is an example of :
(A) Phototropism (B) Hydrotropism
(C) Geotropism (D) Chemotropism
```

### Q8 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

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

### Q9 · Section A · 1 mark · Ch 6 — Control and Coordination

```
The plant hormone present in greater concentration in the areas of
rapidly dividing cells is :
(A) Auxin (B) Cytokinins
(C) Gibberellins (D) Abscisic acid
```

### Q10 · Section A · 1 mark · Ch 5 — Life Processes

```
Parasitic mode of nutrition is observed in :
(A) Bryophyllum (B) Hibiscus
(C) Cuscuta (D) Helianthus
```

### Q11 · Section A · 1 mark · Ch 9 — Light – Reflection and Refraction
> ℹ note: option (D) is garbled at the source scan — the value after 'at a distance' (f/2) is lost


```
A candle flame is placed in front of the reflecting surface of a convex
mirror of focal length f. If the distance of the flame from the pole of the
mirror is ‘f ’, its image is formed :
(A) at infinite distance from the mirror
(B) behind the mirror at the principal focus
(C) behind the mirror at a distance 2f
(D) behind the mirror at a distance
```

### Q12 · Section A · 1 mark · Ch 10 — The Human Eye and the Colourful World
> ℹ note: option (B) is partially garbled at the source scan — only its trailing words 'of red light.' survive


```
Select the correct statement from the following :
(A) The size of the molecules of air is larger than the wavelength of
visible light.
of red light.
(C) When sunlight passes through the fine particles in air, they scatter
the blue colour of visible light more strongly than red.
(D) The light of red colour is scattered the most by fog or smoke.
```

### Q13 · Section A · 1 mark · Ch 12 — Magnetic Effects of Electric Current

```
In domestic electric circuits, the colour of insulation covers of wires in the
cables of electric iron/electric toaster is generally :
(A) red for live wire, green for neutral wire and black for earth wire
(B) red for live wire, black for neutral wire and green for earth wire
(C) green for live wire, black for neutral wire and red for earth wire
(D) green for live wire, red for neutral wire and black for earth wire
```

### Q14 · Section A · 1 mark · Ch 12 — Magnetic Effects of Electric Current

```
The strength of magnetic field produced inside a long straight current
carrying solenoid does not depend upon :
(A) number of turns in the solenoid
(B) direction of current flowing through the solenoid
(C) material of the core filled inside the solenoid
(D) radius of the coil of the solenoid
```

### Q15 · Section A · 1 mark · Ch 12 — Magnetic Effects of Electric Current

```
Which one of the following statements is not true about a bar magnet ?
(A) It sets itself in north-south direction when suspended freely.
(B) It has attractive power for iron filings.
(C) It produces magnetic field lines.
(D) The direction of magnetic field lines inside a bar magnet is from its
north pole to its south pole.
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

### Q17 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
Assertion (A) : Brass is prepared by first melting copper and then
dissolving tin into it in a definite proportion.
Reason (R) : The primary metal of brass is copper.
```

### Q18 · Section A · 1 mark · Ch 13 — Our Environment

```
Assertion (A) : Use of jute bags for shopping reduces pollution.
Reason (R) : Jute is biodegradable and its bag may be reused as and
when needed.
```

### Q19 · Section A · 1 mark · Ch 6 — Control and Coordination

```
Assertion (A) : In our actions of writing or talking, our nervous system
communicates with the muscles.
Reason (R) : Cranial nerves and spinal nerves form the peripheral
nervous system.
```

### Q20 · Section A · 1 mark · Ch 12 — Magnetic Effects of Electric Current

```
Assertion (A) : Magnetic field lines around a bar magnet never intersect
each other.
Reason (R) : Magnetic field produced by a bar magnet is a quantity
that has both magnitude and direction.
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

### Q22 · Section B · 2 marks · Ch 1 — Chemical Reactions and Equations

```
A chemical compound ‘X’ is used to bleach washed clothes in laundry as
well as to make drinking water free from germs. Identify ‘X’. How is this
compound represented ? Write the method of its preparation along with
the chemical equation for the reaction that occurs.
```

### Q23 · Section B · 2 marks · Ch 5 — Life Processes

```
State the main function of veins in human circulatory system. Why do
they not need thick walls ?
```

### Q24 · Section B · 2 marks · Ch 8 — Heredity

```
‘‘Sex of the children is determined by type of sex chromosome which they
inherit from their father.’’ Justify the statement.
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

### Q26 · Section B · 2 marks · Ch null
> ✖ figure: the question stem is truncated at the source scan — only its second half survived ('square ABCD as shown ...'); the '26.' marker was absent there and is restored in the fixture to keep numbering aligned


```
square ABCD as shown. Using appropriate formula, determine the
equivalent resistance of the combination between its two ends A and B.
```

### Q27 · Section C · 3 marks · Ch 1 — Chemical Reactions and Equations

```
State the change that is observed when a China dish containing copper
powder is heated over the flame of a burner. Name the phenomenon
responsible for the change and write balanced equation for the chemical
reaction that occurs. How is this reaction different from the reaction that
occurs when copper wares kept in open air slowly lose their shiny brown
surface and gain a coat ? Write chemical name of the coating and state its
colour.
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
Why is blood circulation in vertebrates known as ‘‘double circulation’’?
Trace its path in the form of a flow chart.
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
A person is suffering from an eye defect in which the far point of the eye
is much nearer than infinity. Name the defect of vision the person is
suffering from. List two main causes of this defect. Write the type of the
corrective lens and draw a ray diagram to show the function of the
corrective lens.
```

### Q32 · Section C · 3 marks · Ch 12 — Magnetic Effects of Electric Current
> ✖ figure: the three diagrams showing a positive charge entering a magnetic field are images and are lost in the indexed text


```
(a) Name and state the rule which determines the force on a current
carrying conductor placed in a uniform magnetic field.
(b) Consider the following three diagrams in which the entry of a
positive charge (+Q) in a magnetic field is shown. Identify giving
reason the case in which the force experienced by the charge is
(i) maximum, and (ii) minimum.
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

### Q35 · Section D · 5 marks · Ch 9 — Light – Reflection and Refraction
> ✖ figure: alternative (b)(ii) is garbled at the source scan — the mirror's focal length and object distance are lost; alternative (a) also needs ray diagrams, so both alternatives are figure-dependent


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

### Q36 · Section D · 5 marks · Ch 7 — How do Organisms Reproduce?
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

### Q37 · Section E · 4 marks · Ch 11 — Electricity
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

### Q38 · Section E · 4 marks · Ch 2 — Acids, Bases and Salts
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
‘A’ and ‘B’ are two salts used for washing purposes. Salt ‘A’ is used for
bathing also. Four test tubes I, II, III and IV as mentioned below are
taken.
I. Rain water + solution of salt ‘A’
II. Rain water + solution of salt ‘B’
III. Tubewell water + solution of salt ‘A’
IV. Tubewell water + solution of salt ‘B’
The test tubes are shaken one by one almost identically for the same time
and the lengths of foam formed in each test tube is noted.
(a) In which one of the four test tubes is the foam formed the
minimum ?
(b) Differentiate between salt A and salt B.
(c) (i) What are esters ? What happens when an ester reacts with
an alkali (say sodium hydroxide) ? Give chemical equation for
the reaction.
OR
(c) (ii) What is the cause of hardness of water ? Sometimes it is
observed that while bathing foam is formed with difficulty
and an insoluble substance is formed. Name this substance
and write the cause of its formation.
```

### Q39 · Section E · 4 marks · Ch 6 — Control and Coordination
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
