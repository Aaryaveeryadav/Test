# PYQ extraction review — Science, set 31-2-3 (CBSE year 2025)

**Status: STAGED — nothing has been written to the database.** No `pyqs` rows exist yet for this set; insertion awaits explicit authorization.

## Provenance

- Source: indexed `document_pages` of document `e5009574-085d-4dd0-8f9a-f95b7e3ceb06` ("Science (set 31-2-3)", uploaded 2026-12-20).
- Paper identity: CBSE Class X Science (086), Q.P. Code 31/2/3, Series 1GEFH (Feb 2025 exam series; year recorded as **2025**).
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
| Ch 2 — Acids, Bases and Salts | 3 |
| Ch 3 — Metals and Non-metals | 4 |
| Ch 5 — Life Processes | 4 |
| Ch 6 — Control and Coordination | 3 |
| Ch 7 — How do Organisms Reproduce? | 5 |
| Ch 11 — Electricity | 5 |
| Ch 10 — The Human Eye and the Colourful World | 2 |
| Ch 9 — Light – Reflection and Refraction | 4 |
| Ch 13 — Our Environment | 2 |
| Ch 8 — Heredity | 1 |
| Ch 4 — Carbon and its Compounds | 2 |
| Ch 12 — Magnetic Effects of Electric Current | 1 |

## Chapter mapping confidence

Keyword-scored against the 13 canonical chapters (`ingest/pyqs/chapter-map.json`); the winning chapter had to beat the runner-up by ≥15%. Borderline rows worth a human glance:

- **Q21** → Ch 1 — Chemical Reactions and Equations (score 5 vs runner-up 3)
- **Q30** → Ch 7 — How do Organisms Reproduce? (score 12 vs runner-up 10)
- **Q35** → Ch 4 — Carbon and its Compounds (score 14 vs runner-up 9)

## Review notes

- **Q3** (✖ figure): the question depends on a printed figure that is not in the indexed text
- **Q7** (✖ figure): the question stem references a printed figure that is not in the indexed text
- **Q12** (✖ figure): the question depends on a printed figure that is not in the indexed text
- **Q14** (✖ figure): the refractive-index symbols are printed as images and are lost in the indexed text; the options are missing
- **Q24** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q25** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q27** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q30** (⚠ minor): subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")
- **Q34** (✖ figure): the question depends on a printed figure that is not in the indexed text
- **Q35** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q36** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q37** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q38** (✖ figure): the question depends on a printed figure that is not in the indexed text
- **Q39** (ℹ note): internal choice: alternatives kept inline in one row, as printed


✖ **figure-flagged rows** (Q3, Q7, Q12, Q14, Q34, Q38) are unusable without their printed diagrams. Recommended: insert with status `archived`. **Decision needed per set.**


## Insert mapping (for authorization)

Each row would insert into `pyqs` via `scripts/insert-pyqs.mjs` (same effect as the master 'pyqs' action, including `syncPyqChunk`):

| pyqs column | value |
| --- | --- |
| subject_id | `070326cf-bcfe-4620-89ba-1cd1b63e0e5f` (Class 10 Science) |
| year | `2025` |
| exam | `Board Exam (set 31-2-3)` |
| question_no | `Q1` … `Q39` |
| marks | per section (1/2/3/5/4) |
| question_text | verbatim English text below |
| chapter_id | from `ingest/pyqs/chapter-map.json` (canonical chapter UUIDs; never invented) |
| answer_text | NULL (no printed answers in a question paper) |
| status | `active` (recommended `archived` for the ✖ figure rows above) |

## Full listing (verbatim)

### Q1 · Section A · 1 mark · Ch 1 — Chemical Reactions and Equations

```
In the electrolysis of water, the mass ratio of hydrogen and oxygen gases
liberated at the electrodes is :
(A) 1 : 2
(B) 1 : 4
(C) 1 : 8
(D) 1 : 16
```

### Q2 · Section A · 1 mark · Ch 2 — Acids, Bases and Salts

```
The body of human beings works within the pH range of :
(A) 61 to 68 (B) 65 to
(C) 70 to 78 (D) 75 to
```

### Q3 · Section A · 1 mark · Ch 3 — Metals and Non-metals
> ✖ figure: the question depends on a printed figure that is not in the indexed text


```
The warning sign shown in the given figure must invariably be
displayed/pasted on the containers which contain hydroxide of :
(A) Aluminium (B) Calcium
(C) Sodium (D) Magnesium
```

### Q4 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
Two metals zinc and tin are dissolved separately in definite proportions
in molten copper (the primary metal) to obtain two different alloys
respectively known as :
(A) Bronze and Brass (B) Brass and Solder
(C) Brass and Bronze (D) Solder and Bronze
```

### Q5 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
Aluminium powder is used in thermit welding because :
(A) Its reaction with iron is highly exothermic.
(B) When it is heated with iron (III) oxide, molten iron is obtained.
(C) When it is heated with iron (III) oxide, molten aluminium oxide is
obtained to join railway tracks.
(D) Its melting point is low as compared to iron and a molten alloy of
iron and aluminium is formed on heating which is used to join
railway tracks.
```

### Q6 · Section A · 1 mark · Ch 5 — Life Processes

```
Select the correct option from the following statements about the
functioning of the human heart.
(A) Right atrium receives deoxygenated blood from different parts of
the body and sends it to pulmonary veins.
(B) Left atrium sends oxygenated blood to right ventricle which pumps
it to different parts of the body.
(C) Right atrium receives deoxygenated blood from the body and sends
it to the right ventricle.
(D) Left atrium receives oxygenated blood from the pulmonary arteries
and sends it to the left ventricle.
```

### Q7 · Section A · 1 mark · Ch 6 — Control and Coordination
> ✖ figure: the question stem references a printed figure that is not in the indexed text


```
Observe the given figures A and B. When chhui-mui (sensitive) plant is
touched, its leaves fold. This is due to :
Figure A Figure B
(A) Hormonal effect
(B) Thermal effect
(C) Change in amount of water in cells
(D) Electromagnetic effect
```

### Q8 · Section A · 1 mark · Ch 5 — Life Processes

```
One-cell thick blood vessels are known as :
(A) Alveoli (B) Capillaries
(C) Arteries (D) Veins
```

### Q9 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

```
Which of the following is the correct sequence of parts of female
reproductive system of flowering plants in terms of their placement ?
(A) Stigma, ovule, ovary, style
(B) Ovule, stigma, ovary, style
(C) Style, stigma, ovule, ovary
(D) Stigma, style, ovary, ovule
```

### Q10 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

```
The number of chromosomes in a cell division is halved. This kind of cell
division is observed in :
(A) Only testis (B) Only ovary
(C) Ovary and testis both (D) All cells of the body
```

### Q11 · Section A · 1 mark · Ch 11 — Electricity

```
An electric bulb is connected to a power supply of 220 V. If the current
drawn by the bulb from the supply is 500 mA, the power of the bulb is :
(A) 11 W (B) 110 W
(C) 220 W (D) 1100 W
```

### Q12 · Section A · 1 mark · Ch 11 — Electricity
> ✖ figure: the question depends on a printed figure that is not in the indexed text


```
Four identical resistors of 12 each are connected in series to form a
square ABCD as shown in the figure. The resistance of the network
between the two points 1 and 2 is :
(A) 48 (B)
(C) 9 (D)
```

### Q13 · Section A · 1 mark · Ch 10 — The Human Eye and the Colourful World

```
The part of the human eye which can modify the curvature of the eye lens
to some extent is :
(A) Pupil
(B) Cornea
(C) Ciliary muscles
(D) Aqueous humour
```

### Q14 · Section A · 1 mark · Ch 9 — Light – Reflection and Refraction
> ✖ figure: the refractive-index symbols are printed as images and are lost in the indexed text; the options are missing


```
If the absolute refractive indices of two media X and Y are and
respectively, then the refractive index of Y with respect to X will be :
```

### Q15 · Section A · 1 mark · Ch 9 — Light – Reflection and Refraction

```
An object is placed at a distance of 30 cm from the pole of a concave
mirror. If its real and inverted image is formed at 60 cm in front of the
mirror, the focal length of the mirror is :
(A) – 15 cm (B) – 20 cm
(C) + 20 cm (D) + 15 cm
```

### Q16 · Section A · 1 mark · Ch 13 — Our Environment

```
Identify from the following a group containing all non-biodegradable
substances.
(A) Leather, Glass, Plastic (B) Cotton, Wood, Nylon
(C) DDT, Polyester, Glass (D) Leather, Silk, Wool
```

### Q17 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
Assertion (A) : Ductility is that property of metals which enables copper
to be used in making cooking utensils.
Reason (R) : Copper is a metal which is ductile as well as malleable.
```

### Q18 · Section A · 1 mark · Ch 8 — Heredity

```
Assertion (A) : A mango seed will germinate to form a mango tree.
Reason (R) : Heredity determines the process by which traits and
characteristics are reliably inherited from parents to
offspring.
```

### Q19 · Section A · 1 mark · Ch 11 — Electricity

```
Assertion (A) : The bending of a wire in the form of a coil of several turns
does not affect its electrical resistance.
Reason (R) : The electrical resistance of a wire is directly proportional
to its electrical resistivity.
```

### Q20 · Section A · 1 mark · Ch 5 — Life Processes

```
Assertion (A) : Animals will not get energy if they eat (consume) coal as
food.
Reason (R) : Specific enzymes are needed for the breakdown of a
particular food.
```

### Q21 · Section B · 2 marks · Ch 1 — Chemical Reactions and Equations

```
(a) In common practice silver is recovered from silver nitrate solution
by the use of copper metal. Name the type of reaction that takes
place in this process and give the chemical equation of the reaction
involved.
(b) Name the method used for refining silver.
```

### Q22 · Section B · 2 marks · Ch 4 — Carbon and its Compounds

```
What are micelles ? Draw the structure.
```

### Q23 · Section B · 2 marks · Ch 6 — Control and Coordination

```
A person is making a list to purchase few things from a nearby market.
Explain how the fore-brain plays an important role in performing this
activity.
```

### Q24 · Section B · 2 marks · Ch 7 — How do Organisms Reproduce?
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) Write one function each of the following, in a seed :
(i) Seed coat (ii) Cotyledon
(iii) Radicle (iv) Plumule
OR
(b) Write the main steps to culture yeast in the laboratory.
```

### Q25 · Section B · 2 marks · Ch 9 — Light – Reflection and Refraction
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) Out of the two lenses, one concave and the other convex, state
which one will diverge a parallel beam of light falling on it. Draw a
ray diagram to show the principal focus of the lens.
OR
(b) A ray of light after refraction from a convex lens emerges parallel
to its principal axis.
(i) Draw a labelled ray diagram to show it.
(ii) In this case, the incident ray before refraction from the lens
passes through a point on its principal axis. Name the point.
```

### Q26 · Section B · 2 marks · Ch 11 — Electricity

```
How and why is an electric fuse used in an electric circuit ? Briefly
describe its function.
```

### Q27 · Section C · 3 marks · Ch 1 — Chemical Reactions and Equations
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) (i) Define the term decomposition reaction. Write one chemical
equation each for decomposition reaction where energy is
supplied in the form of heat, light or electricity.
(ii) Decomposition of vegetable matter into compost is
considered an exothermic reaction. Why ?
OR
(b) Why are decomposition reactions called the opposite of
combination reactions ? Write one chemical equation each for these
two types of reactions mentioning the name of the reactant(s) and
the product(s) involved in the reactions.
```

### Q28 · Section C · 3 marks · Ch 2 — Acids, Bases and Salts

```
Two substances ‘A’ and ‘B’ are burnt in air separately. For ‘A’, ashes are
collected and dissolved in water to get solution ‘X’, while for ‘B’, fumes
produced are passed through water to get solution ‘Y’. Both the solutions
‘X’ and ‘Y’ are then tested with pH paper.
(a) If ‘X’ gives light blue colour and ‘Y’ gives orange colour to the pH
paper, then write the nature and range of pH of ‘X’ and ‘Y’.
(b) Which one of the two – A and B, is a metal ? Justify your answer.
```

### Q29 · Section C · 3 marks · Ch 6 — Control and Coordination

```
(a) Define hormone.
(b) “Hormones should be secreted in precise quantities. We have a
feedback mechanism through which this is done.” With the help of
an example justify the statement.
```

### Q30 · Section C · 3 marks · Ch 7 — How do Organisms Reproduce?
> ⚠ minor: subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")


```
A pure pea plant bearing terminal flowers was cross-pollinated with a
pure plant having axillary flowers. In F generation, plants with axial
flowers only were obtained. F generation plants are self-pollinated and
F generation is obtained.
(a) Work out the pattern of inheritance in this case.
(b) What will be the ratio of plants obtained in F generation ?
```

### Q31 · Section C · 3 marks · Ch 9 — Light – Reflection and Refraction

```
A convex mirror used for rear view on an automobile has a focal length of
15 m. If a 3 m high bus is located at 60 m from the mirror, use mirror
formula to determine the position and size of the image of the bus as seen
in the mirror.
```

### Q32 · Section C · 3 marks · Ch 11 — Electricity

```
Three resistors of 2 , 3 and 6 are connected in (i) series, and
(ii) parallel. Draw the arrangements of the resistors and find the
equivalent resistance of each arrangement.
```

### Q33 · Section C · 3 marks · Ch 13 — Our Environment

```
Some harmful chemicals get accumulated in human bodies through the
food chain. Name this phenomenon. Explain the reason of maximum
concentration of these chemicals found in our bodies.
```

### Q34 · Section D · 5 marks · Ch 12 — Magnetic Effects of Electric Current
> ✖ figure: the question depends on a printed figure that is not in the indexed text


```
(a) The given figure shows the current passing through the straight
conductor XY.
(i) Copy the diagram and draw the magnetic field lines when
current flows from conductor X to Y.
(ii) Name and state the rule used in determining the direction of
the magnetic field lines in the situation given above.
(iii) State Fleming’s left hand rule. Using this rule, determine
the direction of force applied on an electron entering a
uniform magnetic field as shown in the figure.
OR
(b) (i) Define the term solenoid. Draw the pattern of the magnetic
field lines in and around a current carrying straight
solenoid. Mark on the pattern the (i) direction of current,
(ii) direction of field lines near the ends of the solenoid, and
(iii) region where the magnetic field is uniform.
(ii) How would you make an electromagnet using a current
carrying solenoid ?
```

### Q35 · Section D · 5 marks · Ch 4 — Carbon and its Compounds
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) (i) A compound ‘X’ having two carbon atoms in its molecule
turns blue litmus red and 5 – 8% solution of ‘X’ in water is
widely used as a preservative. Identify the compound ‘X’ and
write its structure.
(ii) Compare its pH nature with a mineral acid.
(iii) ‘X’ on reacting with alcohols produces sweet smelling
compounds, used in making perfumes. Name the reaction
and write its chemical equation.
(iv) When sodium carbonate is added to ‘X’, a colourless gas
is produced which turns lime water milky. Write the
chemical equation for the reaction giving the name of the
salt produced.
OR
(b) (i) Differentiate between saturated and unsaturated
hydrocarbons by giving one example each, with a structural
formula.
(ii) Write the method of converting an unsaturated hydrocarbon
into a saturated hydrocarbon. Name the industry where this
reaction is commonly used.
(iii) Write the name and structure of a hydrocarbon having
double bond and four carbon atoms in its one molecule.
```

### Q36 · Section D · 5 marks · Ch 5 — Life Processes
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) (i) “The length of the small intestine in various animals
depends on the food they eat.” Justify the statement.
(ii) Discuss the role of the pancreas and bile juice in the
digestion of food in human beings.
(iii) How is the small intestine designed to absorb digested food ?
OR
(b) (i) State the role of rings of cartilage present in the throat.
(ii) Discuss the role of the ribs and diaphragm when air is taken
in during the breathing cycle.
(iii) Why do we get muscle cramps during heavy exercise ?
Explain.
The following questions are source-based/case-based questions. Read the case
```

### Q37 · Section E · 4 marks · Ch 7 — How do Organisms Reproduce?
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
When a girl is born, the ovaries already contain thousands of immature
eggs. On reaching puberty, some of these start maturing. One matured
egg is released every month by one of the ovaries. The two oviducts unite
into an elastic bag-like structure known as uterus.
(a) Write the site of fertilization in human female.
(b) How does the uterus prepare itself to receive and nurture the
growing embryo ? Explain.
(c) (i) What happens when the egg is not fertilized ?
OR
(c) (ii) How does the developing embryo get nutrition from the
mother’s blood ? Explain.
```

### Q38 · Section E · 4 marks · Ch 10 — The Human Eye and the Colourful World
> ✖ figure: the question depends on a printed figure that is not in the indexed text


```
A person allowed a narrow beam of white light from the sun to enter a
dark room through a small aperture and placed a glass prism in its path
in such a manner that the beam falls on the face AB of the prism as
shown in the figure.
A screen S is placed on the other side of the prism, facing AC. On turning
the prism slowly, a beautiful band of colours is obtained on the screen. It
is the spectrum of sunlight.
(a) Name the phenomenon due to which a prism splits the incident
white light into a band of colours.
(b) State the reason of getting a band of seven colours in the above
case.
(c) (i) Explain with the help of a labelled ray diagram, an
experimental arrangement to show the recombination of the
spectrum of white light.
OR
(c) (ii) Draw a labelled ray diagram to show the formation of a
rainbow.
```

### Q39 · Section E · 4 marks · Ch 2 — Acids, Bases and Salts
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
Acid-base indicators can be used to distinguish between an acid and a
base. Universal indicator, a mixture of several indicators, shows different
colours at different concentrations of acids and bases, thereby indicating
their pH on the pH scale of 0 – 14. The pH of a solution is measured by
pH paper, which is a paper impregnated with a universal indicator.
pH Scale
Answer the following questions :
(a) Solution P is a strong acid while solution Q is a strong base. On the
pH scale, where would you place the solutions P and Q ?
(b) A solution has a pH of 7. Name a compound you would use to
(i) increase its pH, and (ii) decrease its pH. 1
(c) (i) When the pH of a solution is decreased from 4 to 2, what
effect does it produce on its hydronium ion concentration ?
State the colour change shown by the pH paper.
OR
(c) (ii) A person is feeling pain and irritation in the stomach due
to indigestion. What could be the pH of the fluid in the
stomach ? Write the common name of the medicines people
use for remedy. Give the chemical name of ‘‘milk of
magnesia’’ often used for this purpose.
```
