# PYQ extraction review — Science, set 31-C-1 (CBSE year 2023)

**Status: STAGED — nothing has been written to the database.** No `pyqs` rows exist yet for this set; insertion awaits explicit authorization.

## Provenance

- Source: indexed `document_pages` of document `c10a8033-5151-45b6-a025-7515ca69bc5a` ("Science (set 31-C-1)", uploaded 2026-12-20).
- Paper identity: CBSE Class X Science (086) Compartment, Q.P. Code 31/C/1, Series Z1XYW/C (2023; externally verified). Exam label: **Compartment Exam**.
- Language: **English pages only** (odd pages of the bilingual paper; Hindi mirror pages skipped). Automated scan: zero Devanagari / Gurmukhi / private-use characters in the extracted rows.
- Method: deterministic parser (`scripts/extract-pyqs.mjs`), no AI generation. Question text is **verbatim** from the indexed pages (whitespace collapsed, page headers/footers removed). Marks come from the paper's own section instructions (A 1×20, B 2×6, C 3×7, D 5×3, E 4×3 = 80 ✓). Nothing invented: no options rewritten, no subscripts restored, no answers added (answer_text stays NULL — the question paper has no printed answers).

## Extraction stats

| Metric | Value |
| --- | --- |
| Questions | 38 |
| Rows | 38 |
| Chapter-mapped | 36 |
| Unmapped (chapter_id null) | 2 |
| Marks total | 78 (paper total: 80) |

| Chapter | Questions |
| --- | --- |
| Ch 1 — Chemical Reactions and Equations | 1 |
| Ch 4 — Carbon and its Compounds | 3 |
| Ch 3 — Metals and Non-metals | 5 |
| Ch 2 — Acids, Bases and Salts | 2 |
| Ch 5 — Life Processes | 5 |
| Ch 7 — How do Organisms Reproduce? | 3 |
| Ch 8 — Heredity | 2 |
| Ch 9 — Light – Reflection and Refraction | 3 |
| Ch 10 — The Human Eye and the Colourful World | 3 |
| Ch 11 — Electricity | 2 |
| Ch 12 — Magnetic Effects of Electric Current | 3 |
| Ch 6 — Control and Coordination | 2 |
| Ch 13 — Our Environment | 2 |

## Chapter mapping confidence

Keyword-scored against the 13 canonical chapters (`ingest/pyqs/chapter-map.json`); the winning chapter had to beat the runner-up by ≥15%. Borderline rows worth a human glance:

- **Q3** → Ch 3 — Metals and Non-metals (score 4 vs runner-up 3)
- **Q14** → Ch 11 — Electricity (score 10 vs runner-up 6)
- **Q28** → Ch 4 — Carbon and its Compounds (score 10 vs runner-up 7)

## Review notes

- **Q11** (⚠ minor): subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")
- **Q15** (ℹ note): keyword-poor MCQ (options are Length / Area of cross-section / Shape / Material); every candidate keyword (cross-section, resistivity) would flip already-live unmapped rows in earlier sets, so left unmapped per zero-drift policy; concept chapter is Electricity
- **Q17** (ℹ note): Assertion-Reason on double-displacement precipitation (Na2SO4 + BaCl2); 'precipitated' keyword would flip live unmapped rows in 31-4-2/31-5-x, so left unmapped per zero-drift policy; concept chapter is Chemical Reactions
- **Q21** (ℹ note): alternative (a) is truncated at the source scan — only '... hot water, ... all. Identify the metals A, B, C and D.' survives (reactivity-with-water family); alternative (b) is complete
- **Q24** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q28** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q32** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q34** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q35** (✖ figure): alternative (b)(ii) requires the printed diagram (parts A, B, C, D) which is lost in the indexed text; the tail after it is also garbled at source
- **Q36** (ℹ note): part (a) is garbled at the source scan — words lost between 'is commonly known as' and 'actual name and establish the relationship' (kilowatt-hour vs SI joule question); part (b) is complete
- **Q37** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q38** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q39** (✖ figure): the refractive-index values are lost at the source scan in (b) and (c) ('are and respectively'), and the OR-alternative (c) is truncated to 'any medium emerges parallel to / diagram to justify this statement'


✖ **figure-flagged rows** (Q35, Q39) are unusable without their printed diagrams. Recommended: insert with status `archived`. **Decision needed per set.**


## Insert mapping (for authorization)

Each row would insert into `pyqs` via `scripts/insert-pyqs.mjs` (same effect as the master 'pyqs' action, including `syncPyqChunk`):

| pyqs column | value |
| --- | --- |
| subject_id | `070326cf-bcfe-4620-89ba-1cd1b63e0e5f` (Class 10 Science) |
| year | `2023` |
| exam | `Board Exam (set 31-C-1)` |
| question_no | `Q1` … `Q38` |
| marks | per section (1/2/3/5/4) |
| question_text | verbatim English text below |
| chapter_id | from `ingest/pyqs/chapter-map.json` (canonical chapter UUIDs; never invented) |
| answer_text | NULL (no printed answers in a question paper) |
| status | `active` (recommended `archived` for the ✖ figure rows above) |

## Full listing (verbatim)

### Q1 · Section A · 1 mark · Ch 1 — Chemical Reactions and Equations

```
In the electrolysis of water, if the mass of the gas collected at the anode is
m and the mass of the gas collected at the cathode is m , the value of
(m /m ) is :
(a) 8 (b)
31/C/1 H 3 H P.T.O.
```

### Q2 · Section A · 1 mark · Ch 4 — Carbon and its Compounds

```
Consider the following substances :
(i) Acidified K Cr O
(ii) Alkaline KMnO
(iii) Oxygen
(iv) Hydrogen
Out of these, the commonly used oxidising agents are :
(a) (i) and (ii) only
(b) (ii) and (iii) only
(c) (i), (ii) and (iii)
(d) (i), (ii) and (iv)
```

### Q3 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
Select from the following compounds which is not a base :
(a) Sodium hydroxide
(b) Calcium hydroxide
(c) Sodium sulphate
(d) Zinc oxide
```

### Q4 · Section A · 1 mark · Ch 2 — Acids, Bases and Salts

```
2 g of yellow sulphur powder is burnt in a china dish and the fumes are
collected in a test tube. Water is added in the test tube and the solution is
tested separately with blue and red litmus paper. The correct option is :
(a) Blue litmus remains blue and red litmus turns blue.
(b) Blue litmus turns red and red litmus remains red.
(c) Blue litmus turns red and red litmus turns blue.
(d) Blue litmus remains blue and red litmus remains red.
```

### Q5 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
Which one of the following metals is malleable and a poor conductor of
electricity ?
(a) Copper (b) Zinc
(c) Lead (d) Silver
31/C/1 H 5 H P.T.O.
```

### Q6 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
You want to test for hardness of water but hard water is not available in
the laboratory. Which of the following compounds may be dissolved in
pure water to make it hard ?
(i) Hydrogen Carbonate of Sodium
(ii) Sulphate of Magnesium
(iii) Chloride of Calcium
(iv) Carbonate of Sodium
(a) (i) and (ii)
(b) (ii) and (iii)
(c) (iii) and (iv)
(d) (i) and (iv)
```

### Q7 · Section A · 1 mark · Ch 4 — Carbon and its Compounds

```
Which one of the following properties of Carbon is not responsible for its
formation of large number of compounds ?
(a) Tetravalency
(b) Isomerism
(c) Allotropy
(d) Catenation
```

### Q8 · Section A · 1 mark · Ch 5 — Life Processes

```
Which one of the following molecules is produced initially when glucose
breaks down in the cytoplasm of a cell in aerobic as well as anaerobic
respiration ?
(a) Lactic acid (b) Ethanol
(c) Carbon dioxide (d) Pyruvate
```

### Q9 · Section A · 1 mark · Ch 5 — Life Processes

```
As compared to daytime, the amount of carbon dioxide released by the
plants during night is more because :
(a) It is not produced during daytime.
(b) It is stored in the leaves of plants during daytime.
(c) Major amount of carbon dioxide produced is used up for
photosynthesis during daytime.
(d) Plants do not respire during daytime.
31/C/1 H 7 H P.T.O.
```

### Q10 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

```
The organism in which an outgrowth on the parent body develops into a
new individual is :
(a) Amoeba (b) Paramecium
(c) Rhizopus (d) Yeast
```

### Q11 · Section A · 1 mark · Ch 8 — Heredity
> ⚠ minor: subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")


```
In a cross between pure tall pea plants (TT) and pure dwarf pea plants
(tt) the offsprings of F generation were all tall. When F generation was
self-crossed, the gene combinations of the offsprings of F generation will
be :
(a) TT : Tt : tt (b) TT : tt
(c) Tt : tt (d) TT : Tt
```

### Q12 · Section A · 1 mark · Ch 9 — Light – Reflection and Refraction

```
When an object is placed beyond 2F of a convex lens, the nature of the
image formed is :
(a) Real, inverted and diminished
(b) Real, erect and magnified
(c) Virtual, erect and magnified
(d) Real, inverted and magnified
```

### Q13 · Section A · 1 mark · Ch 10 — The Human Eye and the Colourful World

```
When a narrow beam of white light passes through a glass prism it splits
into its component colours ? This phenomenon is called :
(a) Diffusion of light
(b) Total reflection of light
(c) Scattering of light
(d) Dispersion of light
```

### Q14 · Section A · 1 mark · Ch 11 — Electricity

```
A material used for making heating elements of electrical heating devices
should have :
(a) High resistivity and high melting point.
(b) High resistivity and low melting point.
(c) Low resistivity and high melting point.
(d) Low resistivity and low melting point.
31/C/1 H 9 H P.T.O.
```

### Q15 · Section A · 1 mark · Ch null
> ℹ note: keyword-poor MCQ (options are Length / Area of cross-section / Shape / Material); every candidate keyword (cross-section, resistivity) would flip already-live unmapped rows in earlier sets, so left unmapped per zero-drift policy; concept chapter is Electricity


```
The resistance of a wire does not depend on its :
(a) Length
(b) Area of cross-section
(c) Shape
(d) Material
```

### Q16 · Section A · 1 mark · Ch 12 — Magnetic Effects of Electric Current

```
The shape of magnetic field lines produced (i) inside a solenoid
(ii) around a straight conductor, both carrying current of the same
magnitude are, respectively :
(a) (i) straight, (ii) circular
(b) (i) circular, (ii) circular
(c) (i) straight, (ii) straight
(d) (i) circular, (ii) straight
(a) Both Assertion (A) and Reason (R) are true and Reason (R) is the
(b) Both Assertion (A) and Reason (R) are true, but Reason (R) is not
(c) Assertion (A) is true, but Reason (R) is false.
(d) Assertion (A) is false, but Reason (R) is true.
```

### Q17 · Section A · 1 mark · Ch null
> ℹ note: Assertion-Reason on double-displacement precipitation (Na2SO4 + BaCl2); 'precipitated' keyword would flip live unmapped rows in 31-4-2/31-5-x, so left unmapped per zero-drift policy; concept chapter is Chemical Reactions


```
Assertion (A) : In the reaction, Na SO + BaCl BaSO + 2NaCl,
sodium chloride is precipitated.
Reason (R) : When an aqueous solution is added to another aqueous
solution, an insoluble substance is formed, which is called
precipitate.
31/C/1 H 11 H P.T.O.
```

### Q18 · Section A · 1 mark · Ch 6 — Control and Coordination

```
Assertion (A) : A hormone called abscisic acid inhibits growth in plants.
Reason (R) : The role of auxins is opposite to that of abscisic acid in
plants.
```

### Q19 · Section A · 1 mark · Ch 8 — Heredity

```
Assertion (A) : Each human trait is influenced by both paternal and
maternal DNA.
Reason (R) : As compared to the father, the mother contributes more
amount of genetic material to the child.
```

### Q20 · Section A · 1 mark · Ch 10 — The Human Eye and the Colourful World

```
Assertion (A) : A rainbow is an artificial spectrum of white light
appearing in the sky after a rain shower.
Reason (R) : The water droplets act like small prisms.
```

### Q21 · Section B · 2 marks · Ch 3 — Metals and Non-metals
> ℹ note: alternative (a) is truncated at the source scan — only '... hot water, ... all. Identify the metals A, B, C and D.' survives (reactivity-with-water family); alternative (b) is complete


```
(a)
hot water,
all. Identify the metals A , B , C and D .
OR
(b) When two compounds namely sodium chloride and calcium
chloride are heated directly, one by one on the flame of a burner,
they impart different colours to the flame.
(i) Name the colour imparted by (1) sodium chloride and
(2) calcium chloride.
(ii) Are these compounds soluble in organic solvents such as
kerosene or petrol ? Justify your answer.
```

### Q22 · Section B · 2 marks · Ch 7 — How do Organisms Reproduce?

```
Name the glands which add their secretions to the sperms. List two
function of these secretions.
31/C/1 H 13 H P.T.O.
```

### Q24 · Section B · 2 marks · Ch 9 — Light – Reflection and Refraction
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) Find the magnification of the image formed by a spherical mirror
from the following data :
u = 20 cm, f = 15 cm.
OR
(b) Draw a labelled ray diagram for the image formation by a concave
mirror when an object is placed between its centre of curvature
and focus.
```

### Q25 · Section B · 2 marks · Ch 12 — Magnetic Effects of Electric Current

```
What will happen if an electric oven of rating 3 kW; 220 V is operated in
a domestic electric circuit (220 V) that has a current rating of 10 A ? Give
reason to justify your answer.
```

### Q26 · Section B · 2 marks · Ch 13 — Our Environment

```
(a) State any one advantage of using cloth bags over plastic bags.
(b) List any two methods by which the solid wastes generated in
urban areas can be safely disposed off.
```

### Q27 · Section C · 3 marks · Ch 5 — Life Processes

```
What is photosynthesis ? Name the organelle and the organs in which
photosynthesis takes place. Where does the oxygen liberated come from
during this process ? What happens to the carbohydrates which are not
immediately used by the plant ?
```

### Q28 · Section C · 3 marks · Ch 4 — Carbon and its Compounds
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) An organic compound X when reacts with sodium liberates
hydrogen. The same compound X when heated at 443 K in the
presence of concentrated sulphuric acid gives an unsaturated
hydrocarbon.
(i) Identify X
(ii) Write the chemical equations for the above mentioned
reactions and state the role of concentrated sulphuric acid in
the second reaction.
OR
31/C/1 H 15 H P.T.O.
(b) (i) Why are carbon compounds exceptionally stable ?
(ii) Differentiate between saturated and unsaturated
compounds. Give structures of both the types of compounds
having three carbon atoms in their molecules.
```

### Q29 · Section C · 3 marks · Ch 5 — Life Processes

```
(a) Give the structure and function of alveoli in human respiratory
system.
(b) What is meant by residual volume of air in the lungs ?
```

### Q30 · Section C · 3 marks · Ch 5 — Life Processes

```
Write any two ways by which plants obtain carbon dioxide. What causes
the opening and closing of the stomata ?
```

### Q31 · Section C · 3 marks · Ch 10 — The Human Eye and the Colourful World

```
What is Tyndall effect ? Give two examples where this phenomenon is
observed. Give reason to explain this phenomenon.
```

### Q32 · Section C · 3 marks · Ch 12 — Magnetic Effects of Electric Current
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) (i) Differentiate between a solenoid and a circular coil.
(ii) Explain how a solenoid can be made in a school laboratory.
(iii) Write one use of the strong magnetic field produced inside a
current carrying solenoid.
OR
(b) With the help of a labelled circuit diagram, illustrate the pattern of
the magnetic field lines of the magnetic field produced around a
straight current carrying conductor. Explain how, with the help of
right-hand thumb rule, we can determine and mark the direction
of magnetic field lines due to a current.
```

### Q33 · Section C · 3 marks · Ch 13 — Our Environment

```
Define trophic levels. At which trophic level do we find (i) secondary and
(ii) tertiary consumers in a food chain ? What will happen if all the
organisms of a trophic level die ? Give reasons to justify your answer.
31/C/1 H 17 H P.T.O.
```

### Q34 · Section D · 5 marks · Ch 2 — Acids, Bases and Salts
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) (i) An aqueous solution turns blue litmus red. Which of the
following solutions when added in excess would reverse the
change ?
(1) Lemon juice
(2) Magnesium hydroxide
(3) Vinegar
(4) Calcium sulphate
(ii) Out of the following, which compound/compounds will turn
the phenolphthalein solution pink ?
(1) CH COOH
(2) Ca(OH)
(3) HCl
(4) NaOH
(iii) Name a gas whose aqueous solution is basic. Write the
formula/name of this solution.
(iv) A basic substance is used to treat a honey-bee sting. Why ?
(v) Name the acid which is present in (1) Tomato and
(2) Tamarind.
OR
(b) (i) Define water of crystallisation.
(ii) Write the chemical name and formula of a compound having
water of crystallisation in its molecule and appears blue.
(iii) Write the chemical formula of bleaching powder. Write a
balanced chemical equation of the reaction involved in its
preparation. List its three uses.
31/C/1 H 19 H P.T.O.
```

### Q35 · Section D · 5 marks · Ch 7 — How do Organisms Reproduce?
> ✖ figure: alternative (b)(ii) requires the printed diagram (parts A, B, C, D) which is lost in the indexed text; the tail after it is also garbled at source


```
(a) (i) Name the parts in the human female reproductive system
where the following functions take place :
(1) Maturation of eggs
(2) Fusion of the egg and the sperm
(3) Implantation of the zygote
(ii) What happens to the egg
(1) when it is fertilised ?
(2) when it is not fertilised ? 3+2=5
OR
(b) (i) Explain by giving one example each :
(1) Unisexual flowers
(2) Bisexual flowers
(ii) Name the labelled parts A, B, C and D in the diagram given
justify this statement.
31/C/1 H 21 H P.T.O.
```

### Q36 · Section D · 5 marks · Ch 11 — Electricity
> ℹ note: part (a) is garbled at the source scan — words lost between 'is commonly known as' and 'actual name and establish the relationship' (kilowatt-hour vs SI joule question); part (b) is complete


```
(a) The commercial unit of electric energy is commonly known as
actual name and establish the relationship between
this unit and the SI unit of energy.
(b) The current rating of a circuit is 1.0 A. How many LED lamps of
power rating 8 W; 220 V can safely be used simultaneously in this
circuit ?
The following questions are source-based/case-based questions. Read the case
```

### Q37 · Section E · 4 marks · Ch 3 — Metals and Non-metals
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
The iron pillar in Qutab Minar complex in Delhi was built 1600 years
ago. It is still standing intact and shows no signs of rusting even today.
This shows that the ancient metallurgists of India in those times had
fully developed metallurgical processes as well as the techniques of
protection of different metals. The protection of metals, was done by
several processes like coating of a thin film of another metal, alloying etc.
(a) Where is iron placed in the reactivity series of metals ? Write the
form/forms in which its ores are found in nature.
(b) Differentiate between roasting and calcination.
(c) Explain any two methods that are employed to prevent
rusting/corrosion of metals.
OR
(c) Why is aluminium used to join railway tracks or the cracked
machine parts of iron ? Write a balanced chemical equation for
the reaction which occurs.
31/C/1 H 23 H P.T.O.
```

### Q38 · Section E · 4 marks · Ch 6 — Control and Coordination
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
In animals the control and coordination is provided by nervous and
muscular tissues. Nervous tissue is made of an organized network of
nerve cells or neurons. In human beings, thinking is a complex activity
which involves more complex mechanisms and neural connections. These
are concentrated in the brain which is the main coordinating centre of the
human body. The brain and spinal cord constitute the Central Nervous
System which receives information from all parts of the body and
integrates it.
(a) How is the brain protected from shocks and injuries ?
(b) Write the main functions of (i) sensory neuron and (ii) motor
neuron in a reflex arc.
(c) Which part of the brain is involved in activities like (i) picking a
pencil and (ii) vomiting ? State whether these actions are
voluntary or involuntary.
OR
(c) How does the central nervous system communicate with other
parts of the body to carry out various activities ? Name two
components of this system.
```

### Q39 · Section E · 4 marks · Ch 9 — Light – Reflection and Refraction
> ✖ figure: the refractive-index values are lost at the source scan in (b) and (c) ('are and respectively'), and the OR-alternative (c) is truncated to 'any medium emerges parallel to / diagram to justify this statement'


```
When a ray of light moving in a medium enters obliquely into another
medium, it bends from its path. This phenomenon is called refraction of
light. The ability of a medium to refract light is also expressed in terms of
optical density. It is not the same as mass density. We use the terms
that the refractive index of medium A is more than the refractive index of
medium. Thus a ray of light travelling from a rarer medium to a denser
medium slows down and bends towards the normal.
31/C/1 H 25 H P.T.O.
(a) Define the term absolute refractive index of a medium.
(b) Absolute refractive indices of water and glass are and
respectively.
(i) In which one of the two media is the speed of light more ?
(ii) If a ray of light enters obliquely from glass to water, will it
bend towards the normal or away from the normal ?
(c) The absolute refractive indices of water and glass are and
respectively. If the speed of light in glass is 2 10 m/s, find the
speed of light in (i) water and (ii) vacuum.
OR
any medium emerges parallel to
diagram to justify this statement.
31/C/1 H 27 H P.T.O.
```
