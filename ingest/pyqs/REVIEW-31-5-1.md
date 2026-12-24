# PYQ extraction review — Science, set 31-5-1 (CBSE year 2024)

**Status: STAGED — nothing has been written to the database.** No `pyqs` rows exist yet for this set; insertion awaits explicit authorization.

## Provenance

- Source: indexed `document_pages` of document `e9c67a0d-79d4-4cf1-8dd2-0ff1eb8928de` ("Science (set 31-5-1)", uploaded 2026-12-20).
- Paper identity: CBSE Class X Science (086), Q.P. Code 31/5/1, Series CABD5/5 (exam 2024; externally verified). Exam label: **Board Exam**.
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
| Ch 1 — Chemical Reactions and Equations | 5 |
| Ch 3 — Metals and Non-metals | 1 |
| Ch 2 — Acids, Bases and Salts | 2 |
| Ch 5 — Life Processes | 3 |
| Ch 6 — Control and Coordination | 3 |
| Ch 7 — How do Organisms Reproduce? | 4 |
| Ch 9 — Light – Reflection and Refraction | 5 |
| Ch 12 — Magnetic Effects of Electric Current | 3 |
| Ch 13 — Our Environment | 3 |
| Ch 4 — Carbon and its Compounds | 3 |
| Ch 8 — Heredity | 2 |
| Ch 11 — Electricity | 3 |
| Ch 10 — The Human Eye and the Colourful World | 1 |

## Chapter mapping confidence

Keyword-scored against the 13 canonical chapters (`ingest/pyqs/chapter-map.json`); the winning chapter had to beat the runner-up by ≥15%. Borderline rows worth a human glance:

- **Q9** → Ch 7 — How do Organisms Reproduce? (score 6 vs runner-up 4)
- **Q12** → Ch 9 — Light – Reflection and Refraction (score 16 vs runner-up 12)
- **Q27** → Ch 1 — Chemical Reactions and Equations (score 6 vs runner-up 4)
- **Q28** → Ch 1 — Chemical Reactions and Equations (score 5 vs runner-up 4)
- **Q34** → Ch 2 — Acids, Bases and Salts (score 7 vs runner-up 6)

## Review notes

- **Q2** (⚠ minor): chemical formula subscripts lost by OCR in the options
- **Q5** (ℹ note): the question stem is truncated at the source scan — only 'vely are :' survives; the options list metal–oxide pairs (Mn/MnO, Al/Al O, Fe/Fe O, Mg/MgO)
- **Q7** (ℹ note): the question stem is truncated at the source scan — only 'The corr' survives; the options list reflex-arc pathways (response carried out unconsciously)
- **Q9** (ℹ note): option (B) is missing and option (D) is cut mid-word at the source scan
- **Q15** (✖ figure): the question depends on a printed figure that is not in the indexed text
- **Q21** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q23** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q27** (✖ figure): the '27.' marker was absent at the source scan and is restored in the fixture; the experimental set-up diagram is an image lost in the indexed text
- **Q31** (✖ figure): the eye-defect diagram is an image and is lost in the indexed text; the sub-parts analyse it
- **Q34** (ℹ note): alternative (b) is truncated at the source scan — only fragments ('cakes', 'faster cooking', 'soft and spongy ?', 'a mild base other') survive (baking soda/powder question); alternative (a) is complete
- **Q35** (✖ figure): the lime-water experimental set-up diagrams (I) and (II) are images and are lost in the indexed text; the alternative depends on them
- **Q36** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q37** (⚠ minor): subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")
- **Q38** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q39** (ℹ note): internal choice: alternatives kept inline in one row, as printed


✖ **figure-flagged rows** (Q15, Q27, Q31, Q35) are unusable without their printed diagrams. Recommended: insert with status `archived`. **Decision needed per set.**


## Insert mapping (for authorization)

Each row would insert into `pyqs` via `scripts/insert-pyqs.mjs` (same effect as the master 'pyqs' action, including `syncPyqChunk`):

| pyqs column | value |
| --- | --- |
| subject_id | `070326cf-bcfe-4620-89ba-1cd1b63e0e5f` (Class 10 Science) |
| year | `2024` |
| exam | `Board Exam (set 31-5-1)` |
| question_no | `Q1` … `Q39` |
| marks | per section (1/2/3/5/4) |
| question_text | verbatim English text below |
| chapter_id | from `ingest/pyqs/chapter-map.json` (canonical chapter UUIDs; never invented) |
| answer_text | NULL (no printed answers in a question paper) |
| status | `active` (recommended `archived` for the ✖ figure rows above) |

## Full listing (verbatim)

### Q1 · Section A · 1 mark · Ch 1 — Chemical Reactions and Equations

```
To balance the following chemical equation, the values of the coefficients
x, y and z must be respectively :
x Zn(NO ) y ZnO + z NO + O
(A) 4, 2, 2 (B) 4, 4,
(C) 2, 2, 4 (D) 2, 4,
15-31/5/1 3 P.T.O.
```

### Q2 · Section A · 1 mark · Ch 1 — Chemical Reactions and Equations
> ⚠ minor: chemical formula subscripts lost by OCR in the options


```
Which of the following is a redox reaction, but not a combination
reaction ?
(A) C + O CO (B) 2 H + O 2 H O
(C) 2 Mg + O 2 MgO (D) Fe O + 3 CO 2 Fe + 3 CO
```

### Q3 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
The salt present in tooth enamel is :
(A) Calcium phosphate (B) Magnesium phosphate
(C) Sodium phosphate (D) Aluminium phosphate
```

### Q4 · Section A · 1 mark · Ch 2 — Acids, Bases and Salts

```
An aqueous solution of sodium chloride is prepared in distilled water.
The pH of this solution is :
(A) 6 (B)
(C) 7 (D)
```

### Q5 · Section A · 1 mark · Ch null
> ℹ note: the question stem is truncated at the source scan — only 'vely are :' survives; the options list metal–oxide pairs (Mn/MnO, Al/Al O, Fe/Fe O, Mg/MgO)


```
vely
are :
(A) Mn, MnO (B) Al, Al O
(C) Fe, Fe O (D) Mg, MgO
```

### Q6 · Section A · 1 mark · Ch 5 — Life Processes

```
The process in which transport of soluble products of photosynthesis
takes place in plants is known as :
(A) Transpiration (B) Evaporation
(C) Conduction (D) Translocation
```

### Q7 · Section A · 1 mark · Ch 6 — Control and Coordination
> ℹ note: the question stem is truncated at the source scan — only 'The corr' survives; the options list reflex-arc pathways (response carried out unconsciously)


```
The corr
unconsciously :
(A) Receptors in skin Motor neuron Relay neuron Sensory
neuron Effector muscle in arm
(B) Receptors in skin Relay neuron Sensory neuron Motor
neuron Effector muscle in arm
(C) Receptors in skin Sensory neuron Relay neuron Motor
neuron Effector muscle in arm
(D) Receptors in skin Sensory neuron Effector muscle in arm
Motor neuron Relay neuron
15-31/5/1 5 P.T.O.
```

### Q8 · Section A · 1 mark · Ch 6 — Control and Coordination

```
Sense organ in which olfactory receptors are present is :
(A) Nose
(B) Skin
(C) Tongue
(D) Inner ear
```

### Q9 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?
> ℹ note: option (B) is missing and option (D) is cut mid-word at the source scan


```
The incorrect statement about placenta is :
(A) It is a disc embedded in the uterine wall.
(C) It has a very small surface area for glucose and oxygen to pass
from mother to the embryo.
(D) The embryo gets nutrition from the mothe
```

### Q10 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

```
Select from the following the conditions responsible for the rapid spread
of bread mould on a slice of bread :
(i) Formation of large number of spores
(ii) Presence of moisture and nutrients in bread
(iii) Low temperature
(iv) Presence of hyphae
(A) (i) and (ii)
(B) (ii) and (iv)
(C) (ii) and (iii)
(D) (iii) and (iv)
```

### Q11 · Section A · 1 mark · Ch 9 — Light – Reflection and Refraction

```
How will the image formed by a convex lens be affected, if the upper half
of the lens is wrapped with a black paper ?
(A) The size of the image formed will be one-half of the size of the
image due to complete lens.
(B) The image of upper half of the object will not be formed.
(C) The brightness of the image will reduce.
(D) The lower half of the inverted image will not be formed.
15-31/5/1 7 P.T.O.
```

### Q12 · Section A · 1 mark · Ch 9 — Light – Reflection and Refraction

```
The phenomena of light involved in the formation of rainbow are :
(A) Refraction, reflection and dispersion
(B) Refraction, dispersion and internal reflection
(C) Reflection, dispersion and internal reflection
(D) Refraction, dispersion, scattering and total internal reflection
```

### Q13 · Section A · 1 mark · Ch 9 — Light – Reflection and Refraction

```
The colour of light for which the refractive index of glass is minimum, is :
(A) Red (B) Yellow
(C) Green (D) Violet
```

### Q14 · Section A · 1 mark · Ch 12 — Magnetic Effects of Electric Current

```
The current carrying device which produces a magnetic field similar to
that of a bar magnet is :
(A) A straight conductor (B) A circular loop
(C) A solenoid (D) A circular coil
```

### Q15 · Section A · 1 mark · Ch 12 — Magnetic Effects of Electric Current
> ✖ figure: the question depends on a printed figure that is not in the indexed text


```
A uniform magnetic field exists in the plane of paper as shown in the
diagram. In this field, an electron (e ) and a positron (p ) enter as shown.
The electron and positron experience forces :
(A) both pointing into the plane of the paper.
(B) both pointing out of the plane of the paper.
(C) pointing into the plane of the paper and out of the plane of the
paper respectively.
(D) pointing out of the plane of the paper and into the plane of the
paper respectively.
```

### Q16 · Section A · 1 mark · Ch 13 — Our Environment

```
Which one of the following is not a natural ecosystem ?
(A) Pond ecosystem (B) Grassland ecosystem
(C) Forest ecosystem (D) Cropland ecosystem
15-31/5/1 9 P.T.O.
```

### Q17 · Section A · 1 mark · Ch 4 — Carbon and its Compounds

```
Assertion (A) : Some vegetable oils are healthy.
Reason (R) : Vegetable oils generally have long unsaturated carbon
chains.
```

### Q18 · Section A · 1 mark · Ch 8 — Heredity

```
Assertion (A) : Sex of the children will be determined by what they
inherit from their mother.
Reason (R) : Women have XX sex chromosomes.
```

### Q19 · Section A · 1 mark · Ch 11 — Electricity

```
Assertion (A) : Electrons move from lower potential to higher potential in
a conductor.
Reason (R) : A dry cell maintains electric potential difference across
the ends of a conductor.
```

### Q20 · Section A · 1 mark · Ch 13 — Our Environment

```
Assertion (A) : Ozone layer protects the surface of the Earth from
harmful UV radiations.
Reason (R) : Chlorofluorocarbons (CFCs) are responsible for depletion
of ozone layer.
15-31/5/1 11 P.T.O.
```

### Q21 · Section B · 2 marks · Ch 1 — Chemical Reactions and Equations
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) Copper powder is taken in a china dish and heated over a burner.
Name the product formed and state its colour. Write the chemical
equation for the reaction involved.
OR
(b) Write chemical equation for the chemical reaction which occurs
when the aqueous solutions of barium chloride and sodium
sulphate react together. Write the symbols of the ions present in
the compound precipitated in the reaction.
```

### Q22 · Section B · 2 marks · Ch 4 — Carbon and its Compounds

```
The melting and boiling points of carbon compounds are generally low
and they are largely non-conductors of electricity. State two conclusions
based on these two properties.
```

### Q23 · Section B · 2 marks · Ch 5 — Life Processes
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) Sometimes while running, the athletes suffer from muscle cramps.
Why ? How is the respiration in this case different from aerobic
respiration ?
OR
(b) Write the other name given to lymph. State its two functions.
```

### Q24 · Section B · 2 marks · Ch 7 — How do Organisms Reproduce?

```
Some unicellular organisms such as Plasmodium and Leishmania differ
in the manner in which they reproduce. Name and explain the
reproductive process taking place in them.
```

### Q25 · Section B · 2 marks · Ch 9 — Light – Reflection and Refraction

```
The heat produced at a point due to concentration of sunlight by a convex
lens burns a paper.
(a) Explain why it happens.
(b) Name the term (in the context of the lens used) given to the point
at which the paper starts burning. What does the bright spot
formed on the paper represent ?
```

### Q26 · Section B · 2 marks · Ch 11 — Electricity

```
An electric source can supply a charge of 500 coulomb. If the current
drawn by a device is 25 mA, find the time in which the electric source will
be discharged completely.
15-31/5/1 13 P.T.O.
```

### Q27 · Section C · 3 marks · Ch 1 — Chemical Reactions and Equations
> ✖ figure: the '27.' marker was absent at the source scan and is restored in the fixture; the experimental set-up diagram is an image lost in the indexed text


```
Study the experimental set-up shown in the diagram and write chemical
equation for the chemical reaction involved. Name and define the type of
reaction. List two other metals which can be used in place of iron to show
the same type of reaction with copper sulphate solution.
```

### Q28 · Section C · 3 marks · Ch 1 — Chemical Reactions and Equations

```
Name the ore of mercury and state the form in which it is found in
nature. Write the chemical equations along with the condition required
for the reactions involved in the extraction of mercury from its ore.
```

### Q29 · Section C · 3 marks · Ch 6 — Control and Coordination

```
Taking the example of any two animal hormones along with their gland of
secretion, explain how these hormones help (i) in growth and development
and (ii) regulate metabolism, in the body.
```

### Q30 · Section C · 3 marks · Ch 8 — Heredity

```
Mendel crossed pure tall pea plants (TT) with pure short pea plants (tt)
and obtained F progeny. When the plants of F progeny were
self-pollinated, plants of F progeny were obtained.
(a) What did the plants of F progeny look like ? Give their gene
combination.
(b) Why could the gene for shortness not be expressed in plants of
F progeny ?
(c) Write the ratio of the plants obtained in F progeny and state the
conclusion that can be drawn from this experiment.
15-31/5/1 15 P.T.O.
```

### Q31 · Section C · 3 marks · Ch 10 — The Human Eye and the Colourful World
> ✖ figure: the eye-defect diagram is an image and is lost in the indexed text; the sub-parts analyse it


```
(a) Study the diagram given below and answer the questions that
follow :
(i) Name the defect of vision depicted in this diagram stating
the part of the eye responsible for this condition.
(ii) List two causes of this defect.
(iii) Name the type of lens used to correct this defect and state
its role in this case.
OR
(b) What is dispersion of white light ? State its cause. Draw a diagram
to show dispersion of a beam of white light by a glass prism.
```

### Q32 · Section C · 3 marks · Ch 12 — Magnetic Effects of Electric Current

```
(a) What happens when a bundle of wires of soft iron is placed inside
the coil of a solenoid carrying a steady current ? Name the device
obtained. Why is it called so ?
(b) Draw the magnetic field lines inside a current carrying solenoid.
What does this pattern of magnetic field lines indicate ?
```

### Q33 · Section C · 3 marks · Ch 13 — Our Environment

```
Differentiate between food chain and food web. In a food chain consisting
of deer, grass and tiger, if the population of deer decreases, what will
happen to the population of organisms belonging to the first and third
trophic levels ?
15-31/5/1 17 P.T.O.
```

### Q34 · Section D · 5 marks · Ch 2 — Acids, Bases and Salts
> ℹ note: alternative (b) is truncated at the source scan — only fragments ('cakes', 'faster cooking', 'soft and spongy ?', 'a mild base other') survive (baking soda/powder question); alternative (a) is complete


```
(a) A few crystals of ferrous sulphate were taken in a dry boiling tube
and heated. Tiny water droplets were observed in the tube after
some time.
(i) From where did these water droplets appear ? Explain.
(ii) What colour change will be observed during heating ?
(iii) How many molecules of water are attached per molecule of
FeSO crystal ? Write the molecular formula of crystalline
forms of (I) Copper sulphate, and (II) Sodium carbonate.
(iv) State how is Plaster of Paris obtained from gypsum. Write
two uses of Plaster of Paris.
OR
cakes
faster cooking.
soft and spongy ? Illustrate the reaction with suitable
chemical equation.
(iii) Write the name and chemical formula of a mild base other
15-31/5/1 19 P.T.O.
```

### Q35 · Section D · 5 marks · Ch 5 — Life Processes
> ✖ figure: the lime-water experimental set-up diagrams (I) and (II) are images and are lost in the indexed text; the alternative depends on them


```
(a) Design an experiment to demonstrate that carbon dioxide is
essential for photosynthesis. Write the observation and conclusion
of the experiment.
OR
Lime water
In the experimental set-up shown above in diagram (I)
atmospheric air is being passed into lime water with a
syringe while in diagram (II) air is being exhaled into lime
water. The time taken for the lime water to turn milky in
both the test tubes is different. Give reason.
(ii) Draw the diagram of an open stomatal pore and label
(I) Guard cells, and (II) Chloroplast on it. Mention two
functions performed by stomata.
15-31/5/1 21 P.T.O.
```

### Q36 · Section D · 5 marks · Ch 11 — Electricity
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) (i) The potential difference across the two ends of a circuit
component is decreased to one-third of its initial value, while
its resistance remains constant. What change will be
observed in the current flowing through it ? Name and state
the law which helps us to answer this question.
(ii) Draw a schematic diagram of a circuit consisting of a battery
of four 1.5 V cells, a 5 resistor, a 10 resistor and a
resistor and a plug key, all connected in series. Now find
(I) the electric current passing through the circuit, and
(II) potential difference across the 10 resistor when the
plug key is closed.
OR
(b) (i) When is the potential difference between two points said to
be 1 volt ?
(ii) A copper wire has a diameter of 0.2 mm and resistivity of
1.6 10 m. What will be the length of this wire to make
its resistance 14 ? How much does the resistance change,
if the diameter of the wire is doubled ?
sub-parts. Internal choice is provided in one of these sub-parts.
```

### Q37 · Section E · 4 marks · Ch 4 — Carbon and its Compounds
> ⚠ minor: subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")


```
Carbon is a versatile element that forms the basis of all living organisms
and many of the things we use. A large variety of compounds is formed
because of its tetravalency. Compounds of carbon are formed with
oxygen, hydrogen, nitrogen, sulphur, chlorine and many other elements.
Answer the following questions :
(a) What are hydrocarbons ?
15-31/5/1 23 P.T.O.
(b) List two properties by virtue of which carbon can form a large
number of compounds.
(c) (i) Write the formula of the functional group present in
(1) aldehydes, and (2) ketones. Write chemical equation for
the reaction that occurs between ethanoic acid and ethanol
in the presence of a catalyst.
OR
(c) (ii) What are structural isomers ? Write the structures of two
isomers of butane (C H ).
```

### Q38 · Section E · 4 marks · Ch 7 — How do Organisms Reproduce?
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
Pollination is an important process in sexual reproduction of plants. It is
an essential process that facilitates fertilisation in plants. Pollinating
agents can be wind, water, insects and birds. Several changes take place
in the flower after the fertilization has taken place.
(a) Write the main difference between self-pollination and
cross-pollination.
(b) Name the part of the flower which attracts insects for pollination.
What happens to this part after fertilisation ?
(c) (i) Define fertilisation. What is the fate of ovules and the ovary
in a flower after fertilisation ?
OR
(c) (ii) In a germinating seed, which parts are known as future
shoot and future root ? Mention the function of cotyledon.
15-31/5/1 25 P.T.O.
```

### Q39 · Section E · 4 marks · Ch 9 — Light – Reflection and Refraction
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
A highly polished surface such as a mirror reflects most of the light
falling on it. In our daily life we use two types of mirrors plane and
spherical. The reflecting surface of a spherical mirrors may be curved
inwards or outwards. In concave mirrors, reflection takes place from the
inner surface, while in convex mirrors reflection takes place from the
outer surface.
(a) Define the principal axis of a concave mirror.
(b) A ray of light is incident on a concave mirror, parallel to its
principal axis. If this ray after reflection from the mirror passes
through the principal axis from a point at a distance of 10 cm from
the pole of the mirror, find the radius of curvature of the mirror.
(c) (i) An object is placed at a distance of 10 cm from the pole of a
convex mirror of focal length 15 cm. Find the position of the
image.
OR
(c) (ii) A mirror forms a virtual, erect and diminished image of an
object. Identify the type of this mirror. Draw a ray diagram
to show the image formation in this case.
15-31/5/1 27 P.T.O.
```
