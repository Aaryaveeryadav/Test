# PYQ extraction review — Science, set 31-2-2 (CBSE year 2025)

**Status: STAGED — nothing has been written to the database.** No `pyqs` rows exist yet for this set; insertion awaits explicit authorization.

## Provenance

- Source: indexed `document_pages` of document `939e760e-6f55-4241-b4cf-2e16b24acc1f` ("Science (set 31-2-2)", uploaded 2026-12-20).
- Paper identity: CBSE Class X Science (086), Q.P. Code 31/2/2, Series 1GEFH (Feb 2025 exam series; year recorded as **2025**).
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
| Ch 3 — Metals and Non-metals | 6 |
| Ch 1 — Chemical Reactions and Equations | 4 |
| Ch 7 — How do Organisms Reproduce? | 4 |
| Ch 5 — Life Processes | 3 |
| Ch 6 — Control and Coordination | 3 |
| Ch 11 — Electricity | 4 |
| Ch 9 — Light – Reflection and Refraction | 4 |
| Ch 10 — The Human Eye and the Colourful World | 2 |
| Ch 13 — Our Environment | 2 |
| Ch 4 — Carbon and its Compounds | 3 |
| Ch 8 — Heredity | 2 |
| Ch 12 — Magnetic Effects of Electric Current | 1 |
| Ch 2 — Acids, Bases and Salts | 1 |

## Chapter mapping confidence

Keyword-scored against the 13 canonical chapters (`ingest/pyqs/chapter-map.json`); the winning chapter had to beat the runner-up by ≥15%. Borderline rows worth a human glance:

- **Q9** → Ch 7 — How do Organisms Reproduce? (score 6 vs runner-up 4)
- **Q21** → Ch 1 — Chemical Reactions and Equations (score 3 vs runner-up 2)
- **Q28** → Ch 1 — Chemical Reactions and Equations (score 6 vs runner-up 4)
- **Q34** → Ch 4 — Carbon and its Compounds (score 14 vs runner-up 9)

## Review notes

- **Q1** (✖ figure): the question stem references a printed figure that is not in the indexed text
- **Q10** (✖ figure): the question stem references a printed figure that is not in the indexed text
- **Q11** (✖ figure): the question stem references a printed figure that is not in the indexed text
- **Q12** (✖ figure): the refractive-index symbols are printed as images and are lost in the indexed text; the options are missing
- **Q21** (✖ figure): the equations to balance are printed as images (labels like Sunlight/Chlorophyll survived the scan) — question is unusable without them
- **Q22** (⚠ minor): structural formulas partially lost in OCR (bond-line drawings reduced to letter runs)
- **Q23** (✖ figure): the printed diagram/set-up is not in the indexed text
- **Q24** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q25** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q27** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q28** (✖ figure): the printed diagram/set-up is not in the indexed text
- **Q32** (✖ figure): text is garbled at the source scan (formula/table region lost) — excluded from student flows
- **Q34** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q35** (✖ figure): the question stem references a printed figure that is not in the indexed text
- **Q36** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q37** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q38** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q39** (ℹ note): internal choice: alternatives kept inline in one row, as printed


✖ **figure-flagged rows** (Q1, Q10, Q11, Q12, Q21, Q23, Q28, Q32, Q35) are unusable without their printed diagrams. Recommended: insert with status `archived`. **Decision needed per set.**


## Insert mapping (for authorization)

Each row would insert into `pyqs` via `scripts/insert-pyqs.mjs` (same effect as the master 'pyqs' action, including `syncPyqChunk`):

| pyqs column | value |
| --- | --- |
| subject_id | `070326cf-bcfe-4620-89ba-1cd1b63e0e5f` (Class 10 Science) |
| year | `2025` |
| exam | `Board Exam (set 31-2-2)` |
| question_no | `Q1` … `Q39` |
| marks | per section (1/2/3/5/4) |
| question_text | verbatim English text below |
| chapter_id | from `ingest/pyqs/chapter-map.json` (canonical chapter UUIDs; never invented) |
| answer_text | NULL (no printed answers in a question paper) |
| status | `active` (recommended `archived` for the ✖ figure rows above) |

## Full listing (verbatim)

### Q1 · Section A · 1 mark · Ch 3 — Metals and Non-metals
> ✖ figure: the question stem references a printed figure that is not in the indexed text


```
The warning sign shown in the given figure must invariably be
displayed/pasted on the containers which contain hydroxide of :
(A) Aluminium (B) Calcium
(C) Sodium (D) Magnesium
```

### Q2 · Section A · 1 mark · Ch 3 — Metals and Non-metals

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

### Q3 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
A few pieces of granulated zinc are taken in a test tube and 2 mL of
sodium hydroxide solution is added to it. When the contents are warmed,
the product formed is :
(A) Na ZnO (B) NaZnO
(C) Na ZnO (D) NaZn(OH)
```

### Q4 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
Two metals zinc and tin are dissolved separately in definite proportions
in molten copper (the primary metal) to obtain two different alloys
respectively known as :
(A) Bronze and Brass (B) Brass and Solder
(C) Brass and Bronze (D) Solder and Bronze
```

### Q5 · Section A · 1 mark · Ch 1 — Chemical Reactions and Equations

```
The correct balanced chemical equation showing exothermic reaction in
which natural gas burns in air is :
```

### Q6 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
The essential element used in the synthesis of proteins is :
(A) Nitrogen (B) Phosphorus
(C) Iron (D) Magnesium
```

### Q7 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

```
The number of chromosomes in a cell division is halved. This kind of cell
division is observed in :
(A) Only testis (B) Only ovary
(C) Ovary and testis both (D) All cells of the body
```

### Q8 · Section A · 1 mark · Ch 5 — Life Processes

```
One-cell thick blood vessels are known as :
(A) Alveoli (B) Capillaries
(C) Arteries (D) Veins
```

### Q9 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

```
Which one of the following statements is not correct for the plants raised
by vegetative propagation ?
(A) Can bear flowers and fruits earlier than those produced from
seeds.
(B) Those plants that have lost the capacity to produce seeds can be
grown.
(C) As compared to the parent plant, vegetatively propagated plants
show more variations.
(D) All the plants produced in this way are genetically similar to the
parent plant.
```

### Q10 · Section A · 1 mark · Ch 6 — Control and Coordination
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

### Q11 · Section A · 1 mark · Ch 11 — Electricity
> ✖ figure: the question stem references a printed figure that is not in the indexed text


```
Four identical resistors of 12 each are connected in series to form a
square ABCD as shown in the figure. The resistance of the network
between the two points 1 and 2 is :
(A) 48 (B)
(C) 9 (D)
```

### Q12 · Section A · 1 mark · Ch 9 — Light – Reflection and Refraction
> ✖ figure: the refractive-index symbols are printed as images and are lost in the indexed text; the options are missing


```
If the absolute refractive indices of two media X and Y are and
respectively, then the refractive index of Y with respect to X will be :
```

### Q13 · Section A · 1 mark · Ch 10 — The Human Eye and the Colourful World

```
In the human eye, most of the refraction for the light rays entering the
eye occurs at the surface of :
(A) Cornea (B) Crystalline lens
(C) Pupil (D) Aqueous humor
```

### Q14 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
The resistivity of a wire made of an alloy is generally :
(A) Lower than that of its constituent metals.
(B) Higher than that of its constituent metals.
(C) Decreases with increase in its area of cross-section.
(D) Increases with increase in its length.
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

### Q17 · Section A · 1 mark · Ch 4 — Carbon and its Compounds

```
Assertion (A) : Propanal and propanone are structural isomers.
Reason (R) : Propanal and propanone both have the same molecular
formula.
```

### Q18 · Section A · 1 mark · Ch 11 — Electricity

```
Assertion (A) : Nichrome is an alloy which is commonly used in electrical
heating devices such as electric irons, toasters, etc.
Reason (R) : The resistivity of nichrome is high and its resistance
decreases with increase in temperature.
```

### Q19 · Section A · 1 mark · Ch 8 — Heredity

```
Assertion (A) : A mango seed will germinate to form a mango tree.
Reason (R) : Heredity determines the process by which traits and
characteristics are reliably inherited from parents to
offspring.
```

### Q20 · Section A · 1 mark · Ch 5 — Life Processes

```
Assertion (A) : Animals will not get energy if they eat (consume) coal as
food.
Reason (R) : Specific enzymes are needed for the breakdown of a
particular food.
```

### Q21 · Section B · 2 marks · Ch 1 — Chemical Reactions and Equations
> ✖ figure: the equations to balance are printed as images (labels like Sunlight/Chlorophyll survived the scan) — question is unusable without them


```
Balance the following chemical equations :
Sunlight
Chlorophyll
Heat
```

### Q22 · Section B · 2 marks · Ch 4 — Carbon and its Compounds
> ⚠ minor: structural formulas partially lost in OCR (bond-line drawings reduced to letter runs)


```
(a) Select from the following the members of same homologous series :
HHH HH
(1) H – C – C – C = O (2) H – C – C – C – H
HH HHO
HHO HHHH
(3) H – C – C – C – OH (4) H – C – C – C – C = O
HH HHH
(b) What happens to (i) the melting point, and (ii) the solubility of
compounds as the molecular mass of the compounds in a
homologous series increases ?
```

### Q23 · Section B · 2 marks · Ch 6 — Control and Coordination
> ✖ figure: the printed diagram/set-up is not in the indexed text


```
Study the given diagram and write the type of movement exhibited by :
(a) Root, and
(b) Shoot,
mentioning the stimulus in each case.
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
An electric fuse is rated 8 A. Can it be used with an electrical appliance of
rating 5 kW, 200 V ? Justify your answer.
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

### Q28 · Section C · 3 marks · Ch 1 — Chemical Reactions and Equations
> ✖ figure: the printed diagram/set-up is not in the indexed text


```
Study the experimental set-up given in the figure and answer the
following questions :
(a) Identify these metals from the following which can be used as
‘‘metal sample’’ in the given set-up :
Aluminium, Copper, Iron, Lead, Silver
(b) Write balanced chemical equations for the reaction in each case.
```

### Q29 · Section C · 3 marks · Ch 6 — Control and Coordination

```
(a) What is meant by reflex arc ? Where are they formed in the human
body ?
(b) Why have reflex arcs evolved in animals ?
```

### Q30 · Section C · 3 marks · Ch 8 — Heredity

```
The lowest part of the ear called earlobe, is closely attached to the side of
the head in some of us (Figure ‘X’), and not in others, called free earlobe
(Figure ‘Y’). Attached and free earlobes are two variants found in human
populations. The gene for free earlobe is dominant over attached
earlobes.
Figure ‘X’ Figure ‘Y’
(a) A man with attached earlobes marries a woman having free
earlobes. 50% of their children have free earlobes and 50% have
attached earlobes. Explain the inheritance of this trait and write
the trait combinations of the progeny.
(b) Write the gene combinations of the father and the mother in the
above case.
```

### Q31 · Section C · 3 marks · Ch 9 — Light – Reflection and Refraction

```
An object is placed at a distance of 20 cm from the optical centre of a
concave lens and its image is formed on the same side of the lens as the
object. If the distance of the image from optical centre of the lens is
10 cm, use lens formula to determine (i) focal length, and (ii) power of the
lens in new Cartesian sign conventions.
```

### Q32 · Section C · 3 marks · Ch 11 — Electricity
> ✖ figure: text is garbled at the source scan (formula/table region lost) — excluded from student flows


```
Resistance of a wire of length 1 m is 35 at 20°C. If the diameter of the
wire is 02 mm, determine the resistivity of the material of the wire at
that temperature. How will the resistivity of the wire change if the length
and diameter of the wire both are doubled ? Justify your answer.
(Given that = )
```

### Q33 · Section C · 3 marks · Ch 13 — Our Environment

```
Write the essential function performed by ozone at the higher levels of
the atmosphere. How is it formed in the upper atmosphere ? Write the
name of the group of chemicals mainly responsible for the depletion of
ozone layer.
```

### Q34 · Section D · 5 marks · Ch 4 — Carbon and its Compounds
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

### Q35 · Section D · 5 marks · Ch 12 — Magnetic Effects of Electric Current
> ✖ figure: the question stem references a printed figure that is not in the indexed text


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

### Q37 · Section E · 4 marks · Ch 2 — Acids, Bases and Salts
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

### Q38 · Section E · 4 marks · Ch 7 — How do Organisms Reproduce?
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

### Q39 · Section E · 4 marks · Ch 10 — The Human Eye and the Colourful World
> ℹ note: internal choice: alternatives kept inline in one row, as printed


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
