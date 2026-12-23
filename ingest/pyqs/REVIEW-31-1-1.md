# PYQ extraction review — Science, set 31-1-1 (CBSE year 2025)

**Status: STAGED — nothing has been written to the database.** No `pyqs` rows exist yet for this set; insertion awaits explicit authorization.

## Provenance

- Source: indexed `document_pages` of document `96b62096-1f94-4d08-a5e0-7434bc0680ea` ("Science (set 31-1-1)", uploaded 2026-12-20).
- Paper identity: CBSE Class X Science (086), Q.P. Code 31/1/1, Series 1GEFH (Feb 2025 exam series; year recorded as **2025**).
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
| Ch 3 — Metals and Non-metals | 6 |
| Ch 2 — Acids, Bases and Salts | 3 |
| Ch 5 — Life Processes | 4 |
| Ch 6 — Control and Coordination | 2 |
| Ch 7 — How do Organisms Reproduce? | 3 |
| Ch 8 — Heredity | 3 |
| Ch 9 — Light – Reflection and Refraction | 4 |
| Ch 10 — The Human Eye and the Colourful World | 1 |
| Ch 13 — Our Environment | 4 |
| Ch 12 — Magnetic Effects of Electric Current | 2 |
| Ch 11 — Electricity | 3 |
| Ch 4 — Carbon and its Compounds | 1 |

## Chapter mapping confidence

Keyword-scored against the 13 canonical chapters (`ingest/pyqs/chapter-map.json`); the winning chapter had to beat the runner-up by ≥15%. Borderline rows worth a human glance:

- **Q4** → Ch 2 — Acids, Bases and Salts (score 13 vs runner-up 8)
- **Q14** → Ch 10 — The Human Eye and the Colourful World (score 20 vs runner-up 16)
- **Q27** → Ch 3 — Metals and Non-metals (score 8 vs runner-up 5)
- **Q33** → Ch 11 — Electricity (score 5 vs runner-up 4)
- **Q34** → Ch 4 — Carbon and its Compounds (score 20 vs runner-up 13)
- **Q39** → Ch 12 — Magnetic Effects of Electric Current (score 15 vs runner-up 11)

## Review notes

- **Q2** (⚠ minor): subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")
- **Q7** (✖ figure): the printed options are diagrams — not present in the indexed text, question is unusable without the figure
- **Q11** (⚠ minor): subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")
- **Q12** (✖ figure): the glucose-breakdown pathway diagram (sites a and b) is not in the indexed text
- **Q21** (✖ figure): the experiment diagram is not in the indexed text
- **Q23** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q25** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q28** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q32** (✖ figure): the circuit diagram (resistor values) is not in the indexed text
- **Q34** (⚠ minor): subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")
- **Q35** (✖ figure-part): one alternative references a printed diagram (not in indexed text); the other alternative is complete text
- **Q36** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q37** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q38** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q39** (ℹ note): internal choice: alternatives kept inline in one row, as printed


✖ **figure-flagged rows** (Q7, Q12, Q21, Q32) are unusable without their printed diagrams. Recommended: insert with status `archived`. 
✖ **figure-part rows** (Q35) have one diagram-dependent alternative; the OR alternative is complete text — recommended: insert `active` (as-is).
**Decision needed per set.**


## Insert mapping (for authorization)

Each row would insert into `pyqs` via `scripts/insert-pyqs.mjs` (same effect as the master 'pyqs' action, including `syncPyqChunk`):

| pyqs column | value |
| --- | --- |
| subject_id | `070326cf-bcfe-4620-89ba-1cd1b63e0e5f` (Class 10 Science) |
| year | `2025` |
| exam | `Board Exam (set 31-1-1)` |
| question_no | `Q1` … `Q39` |
| marks | per section (1/2/3/5/4) |
| question_text | verbatim English text below |
| chapter_id | from `ingest/pyqs/chapter-map.json` (canonical chapter UUIDs; never invented) |
| answer_text | NULL (no printed answers in a question paper) |
| status | `active` (recommended `archived` for the ✖ figure rows above) |

## Full listing (verbatim)

### Q1 · Section A · 1 mark · Ch 1 — Chemical Reactions and Equations

```
Electrolysis of water is a decomposition reaction. The mass ratio
(M : M ) of hydrogen and oxygen gases liberated at the electrodes
during electrolysis of water is :
(A) 8 : 1 (B) 2 : 1
(C) 1 : 2 (D) 1 : 8
```

### Q2 · Section A · 1 mark · Ch 3 — Metals and Non-metals
> ⚠ minor: subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")


```
The products formed when Aluminium and Magnesium are burnt in the
presence of air respectively are :
(A) Al O and MgO (B) Al O and MgO
(C) Al O and MgO (D) Al O and MgO
```

### Q3 · Section A · 1 mark · Ch 2 — Acids, Bases and Salts

```
The following table shows the pH values of four solutions A, B, C and D
on a pH scale :
The solutions A, B, C and D respectively are of a
(A) Strong acid, weak acid, neutral, strong base
(B) Weak acid, neutral, weak base, strong base
(C) Weak acid, neutral, strong base, weak base
(D) Weak acid, neutral, strong base, strong acid
```

### Q4 · Section A · 1 mark · Ch 2 — Acids, Bases and Salts

```
Consider the following reactions :
(i) Dilute hydrochloric acid reacts with sodium hydroxide.
(ii) Magnesium oxide reacts with dilute hydrochloric acid.
(iii) Carbon dioxide reacts with sodium hydroxide.
It is found that in each case :
(A) Salt and water is formed.
(B) Neutral salts are formed.
(C) Hydrogen gas is formed.
(D) Acidic salts are formed.
```

### Q5 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
Reaction between two elements A and B, forms a compound C. A loses
electrons and B gains electrons. Which one of the following properties
will not be shown by compound C ?
(A) It has high melting point.
(B) It is highly soluble in water.
(C) It has weak electrostatic forces of attraction between its oppositely
charged ions.
(D) It conducts electricity in its molten state or aqueous solution.
```

### Q6 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
The metals obtained from their molten chlorides by the process of
electrolytic reduction are :
(A) Gold and silver
(B) Calcium and magnesium
(C) Aluminium and silver
(D) Sodium and iron
```

### Q7 · Section A · 1 mark · Ch 3 — Metals and Non-metals
> ✖ figure: the printed options are diagrams — not present in the indexed text, question is unusable without the figure


```
The formation of magnesium oxide is correctly shown in option :
```

### Q8 · Section A · 1 mark · Ch 5 — Life Processes

```
Secretion of less saliva in mouth will effect the conversion of :
(A) proteins into amino acids
(B) fats into fatty acids and glycerol
(C) starch into simple sugars
(D) sugars into alcohol
```

### Q9 · Section A · 1 mark · Ch 6 — Control and Coordination

```
The plant hormone whose concentration stimulates the cells to grow
longer on the side of the shoot which is away from light is :
(A) Cytokinins
(B) Gibberellins
(C) Adrenaline
(D) Auxins
```

### Q10 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

```
The correct/true statement(s) for a bisexual flower is/are :
(i) They possess both stamen and pistil.
(ii) They possess either stamen or pistil.
(iii) They exhibit either self-pollination or cross-pollination.
(iv) They cannot produce fruits on their own.
(A) (i) only (B) (iv) only
(C) (i) and (iii) (D) (i) and (iv)
```

### Q11 · Section A · 1 mark · Ch 8 — Heredity
> ⚠ minor: subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")


```
If pea plants with round and green seeds (RRyy) are crossed with pea
plants having wrinkled and yellow seeds (rrYY), the seeds developed by
the plants of F generation will be :
(A) 50% round and green (B) 75% wrinkled and green
(C) 100% round and yellow (D) 75% wrinkled and yellow
```

### Q12 · Section A · 1 mark · Ch 5 — Life Processes
> ✖ figure: the glucose-breakdown pathway diagram (sites a and b) is not in the indexed text


```
The breakdown of glucose has taken the following pathway :
The sites ‘a’ and ‘b’ respectively are :
(A) Mitochondria and Oxygen deficient muscle cells
(B) Cytoplasm and Oxygen rich muscle cells
(C) Cytoplasm and Yeast cells
(D) Cytoplasm and Oxygen deficient muscle cells
```

### Q13 · Section A · 1 mark · Ch 9 — Light – Reflection and Refraction

```
Mirror ‘X’ is used to concentrate sunlight in solar furnace and Mirror ‘Y’
is fitted on the side of the vehicle to see the traffic behind the driver.
Which of the following statements are true for the two mirrors ?
(i) The image formed by mirror ‘X’ is real, diminished and at its focus.
(ii) The image formed by mirror ‘Y’ is virtual, diminished and erect.
(iii) The image formed by mirror ‘X’ is virtual, diminished and erect.
(iv) The image formed by mirror ‘Y’ is real, diminished and at its focus.
(A) (i) and (ii) (B) (ii) and (iii)
(C) (iii) and (iv) (D) (i) and (iv)
```

### Q14 · Section A · 1 mark · Ch 10 — The Human Eye and the Colourful World

```
An old person is suffering from an eye defect caused by weakening of
ciliary muscles and diminishing flexibility of the eye lens. If the defect of
vision is ‘a’ which can be corrected by lens ‘b’, then ‘a’ and ‘b’ respectively
are :
(A) hypermetropia and convex lens
(B) presbyopia and bifocal lens
(C) myopia and concave lens
(D) myopia and bifocal lens
```

### Q15 · Section A · 1 mark · Ch 13 — Our Environment

```
Which of the following groups do not constitute a food chain ?
(i) Wolf, rabbit, grass, lion
(ii) Plankton, man, grasshopper, fish
(iii) Hawk, grass, snake, grasshopper, frog
(iv) Grass, snake, wolf, tiger
(A) (i) and (iv) (B) (i) and (iii)
(C) (ii) and (iii) (D) (ii) and (iv)
```

### Q16 · Section A · 1 mark · Ch 13 — Our Environment

```
The percentage of solar energy which is not converted into food energy by
the leaves of green plants in a terrestrial ecosystem is about :
(A) 1% (B) 10%
(C) 90% (D) 99%
```

### Q17 · Section A · 1 mark · Ch 1 — Chemical Reactions and Equations

```
Assertion (A) : Decomposition reactions are generally endothermic
reactions.
Reason (R) : Decomposition of organic matter into compost is an
exothermic process.
```

### Q18 · Section A · 1 mark · Ch 8 — Heredity

```
Assertion (A) : A human child bears all the basic features of human
beings.
Reason (R) : It looks exactly like its parents, showing very little
variations.
```

### Q19 · Section A · 1 mark · Ch 12 — Magnetic Effects of Electric Current

```
Assertion (A) : No two magnetic field lines are found to cross each other.
Reason (R) : The compass needle cannot point towards two directions
at the point of intersection of two magnetic field lines.
```

### Q20 · Section A · 1 mark · Ch 13 — Our Environment

```
Assertion (A) : The amount of ozone in the atmosphere began to drop
sharply in the 1980s.
Reason (R) : The oxygen atoms combine with molecular oxygen to form
ozone.
```

### Q21 · Section B · 2 marks · Ch 1 — Chemical Reactions and Equations
> ✖ figure: the experiment diagram is not in the indexed text


```
A student performs the following experiment in his school laboratory.
List two observations to justify that in this experiment a chemical change
has taken place.
```

### Q22 · Section B · 2 marks · Ch 7 — How do Organisms Reproduce?

```
Draw labelled diagrams to show different stages of budding in Hydra.
```

### Q23 · Section B · 2 marks · Ch 5 — Life Processes
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) Besides minimising the loss of blood, why is it essential to plug any
leak in a blood vessel ? Name the component of blood which helps
in this process and state how this component perform this
function.
OR
(b) (i) The transport system in plants is relatively slower than in
animals. Give reasons.
(ii) State the role of phloem in the transport of materials in
plants.
```

### Q24 · Section B · 2 marks · Ch 9 — Light – Reflection and Refraction

```
An object is placed at a distance of 60 cm from a concave lens of focal
length 30 cm. Use lens formula to find the position of the image formed in
this case.
```

### Q25 · Section B · 2 marks · Ch 11 — Electricity
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) A wire of resistance R is cut into three equal parts. If these three
parts are then joined in parallel, calculate the total resistance of
the combination so formed.
OR
(b) Define electric power. When do we say that the power consumed in
an electric circuit is 1 watt ?
```

### Q26 · Section B · 2 marks · Ch 13 — Our Environment

```
‘‘Excessive use of chemicals and pesticides in agriculture adversely effect
the environment.’’ Justify this statement.
```

### Q27 · Section C · 3 marks · Ch 3 — Metals and Non-metals

```
(a) ‘‘Displacement reactions also play a key role in extracting metals
in the middle of the reactivity series.’’ Justify this statement with
two examples.
(b) Why can metals high up in the reactivity series not be obtained by
reduction of their oxides by carbon ?
```

### Q28 · Section C · 3 marks · Ch 3 — Metals and Non-metals
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) With the help of an activity, explain the conditions under which
iron articles get rusted.
OR
(b) (i) Name two metals which react violently with cold water. List
any three observations which a student notes when these
metal are dropped in a beaker containing water.
(ii) Write a test to identify the gas evolved (if any) during the
reaction of these metals with water.
```

### Q29 · Section C · 3 marks · Ch 6 — Control and Coordination

```
Plants have neither a nervous system nor muscles, even then they
respond to stimuli. For example, the leaves of chhui-mui (touch-me-not)
plant when touched begin to fold up and droop.
(a) How is the information communicated in ‘‘touch-me-not’’ plants ?
(b) What enables the plant cells to bring out the observable response ?
(c) Differentiate the movement mentioned above from the movement
of tendrils in a pea plant.
```

### Q30 · Section C · 3 marks · Ch 8 — Heredity

```
(a) What are chromosomes ?
(b) Explain in brief how stability of DNA content of a species is
ensured in sexually reproducing organisms ?
```

### Q31 · Section C · 3 marks · Ch 9 — Light – Reflection and Refraction

```
Draw ray diagrams to show the nature, position and relative size of the
image formed by a convex mirror when the object is placed (i) at infinity
and (ii) between infinity and pole P of the mirror.
```

### Q32 · Section C · 3 marks · Ch 11 — Electricity
> ✖ figure: the circuit diagram (resistor values) is not in the indexed text


```
Consider the following electric circuit :
Calculate the values of the following :
(a) The total resistance of the circuit
(b) The total current drawn from the source
(c) Potential difference across the parallel combination of 10 and
15 resistors
```

### Q33 · Section C · 3 marks · Ch 11 — Electricity

```
(a) Write the relationship between resistivity and resistance of a
cylindrical conductor of length l and area of cross-section A. Hence
derive the SI unit of resistivity.
(b) Why are alloys used in electrical heating devices ?
```

### Q34 · Section D · 5 marks · Ch 4 — Carbon and its Compounds
> ⚠ minor: subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")


```
(a) (i) Draw two isomeric structures of Butene (C H ).
(ii) Name the following compounds :
HHH
HHH
(iii) Write the chemical equations for the following reactions.
Mention one essential condition each for these reactions to
take place.
(I) Ethanol undergoes complete oxidation
(II) Propene undergoes hydrogenation
(III) Ethanoic acid reacts with ethanol
OR
(b) (i) A carbon compound X is a good solvent. On reaction with
sodium, X forms two products Y and Z. Z is used to convert
vegetable oil into vegetable ghee. Identify and name X, Y
and Z. Also write the equation of reaction of X with sodium
to justify your answer.
(ii) Write chemical equation to show what happens when
ethanol :
(I) burns in oxygen/air.
(II) is heated at 443 K in excess conc. H SO .
(III) reacts with acidified potassium dichromate.
```

### Q35 · Section D · 5 marks · Ch 7 — How do Organisms Reproduce?
> ✖ figure-part: one alternative references a printed diagram (not in indexed text); the other alternative is complete text


```
(a) (i) Write the functions of the following parts of human female
reproductive system :
(I) Ovary
(II) Fallopian tube
(III) Uterus
(ii) State briefly two contraceptive methods used by human
males.
OR
(b) (i) Differentiate between self-pollination and cross-pollination.
(ii) Identify A, B and C in the diagram given below and write
one function of each.
```

### Q36 · Section D · 5 marks · Ch 9 — Light – Reflection and Refraction
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) (i) The power of a lens ‘X’ is – 2·5 D. Name the lens and
determine its focal length in cm. For which eye defect of
vision will an optician prescribe this type of lens as a
corrective lens ?
(ii) ‘‘The value of magnification ‘m’ for a lens is – 2.’’ Using new
Cartesian Sign Convention and considering that an object is
placed at a distance of 20 cm from the optical centre of this
lens, state :
(I) the nature of the image formed;
(II) size of the image compared to the size of the object;
(III) position of the image, and
(IV) sign of the height of the image.
(iii) The numerical values of the focal lengths of two lenses A
and B are 10 cm and 20 cm respectively. Which one of the
two will show higher degree of convergence/divergence ?
Give reason to justify your answer.
OR
(b) (i) Draw a ray diagram to show the refraction of a ray of light
through a rectangular glass slab when it falls obliquely from
air into glass.
(ii) State Snell’s law of refraction of light.
(iii) Differentiate between the virtual images formed by a convex
lens and a concave lens on the basis of :
(I) object distance, and
(II) magnification.
```

### Q37 · Section E · 4 marks · Ch 2 — Acids, Bases and Salts
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
Seawater contains many salts dissolved in it. Common salt is separated
from these salts. Deposits of solid salt are also found in several parts of
the world. These large crystals are often brown due to impurities. This is
called rock salt and is mined like coal. The common salt is an important
raw material for chemicals of daily use.
(a) Write balanced chemical equations to show the products formed
during electrolysis of brine.
(b) List two uses of any one product obtained during electrolysis of
brine.
(c) (i) A mild non-corrosive basic salt ‘A’, used for faster cooking, is
strongly heated to produce a compound ‘B’, that is used for
removing permanent hardness of water. Identify A and B
and also write the equation for the reaction that occurs when
A is heated.
OR
(c) (ii) Define water of crystallisation. Give two examples of salts
that have water of crystallisation.
```

### Q38 · Section E · 4 marks · Ch 5 — Life Processes
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
The maintenance functions of all living organisms must go on even when
they are not doing anything particular. Even when we are just sitting in
a class or even asleep, this maintenance job has to go on. These
maintenance processes require energy to prevent damage and
break-down of cells and tissues, which is obtained by the individual
organism from the food prepared by the autotrophs, called producers.
(a) Name and define the process by which green plants prepare food.
(b) Write chemical equation involved in the above process.
(c) (i) State in proper sequence the events that occur in synthesis
of food by desert plants.
OR
(c) (ii) Explain giving reasons what happens to the rate at which
the green plants will prepare food
(I) during cloudy weather, and
(II) when stomata get blocked due to dust.
```

### Q39 · Section E · 4 marks · Ch 12 — Magnetic Effects of Electric Current
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
In our homes, we receive the supply of electric power through a main
supply also called mains, either supported through overhead electric
poles or by underground cables. In our country the potential difference
between the two wires (live wire and neutral wire) of this supply is 220 V.
(a) Write the colours of the insulation covers of the line wires through
which supply comes to our homes.
(b) What should be the current rating of the electric circuit (220 V) so
that an electric iron of 1 kW power rating can be operated ?
(c) (i) What is the function of the earth wire ? State the advantage
of the earth wire in domestic electric appliances such as
electric iron.
OR
(c) (ii) List two precautions to be taken to avoid electrical accidents.
State how these precautions prevent possible damage to the
circuit/appliance.
```
