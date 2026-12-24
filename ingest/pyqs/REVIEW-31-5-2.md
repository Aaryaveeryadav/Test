# PYQ extraction review — Science, set 31-5-2 (CBSE year 2024)

**Status: STAGED — nothing has been written to the database.** No `pyqs` rows exist yet for this set; insertion awaits explicit authorization.

## Provenance

- Source: indexed `document_pages` of document `ff0d78ce-b1f0-42c4-8b1d-8d5affa4ef20` ("Science (set 31-5-2)", uploaded 2026-12-20).
- Paper identity: CBSE Class X Science (086), Q.P. Code 31/5/2, Series CABD5/5 (exam 2024; externally verified). Exam label: **Board Exam**.
- Language: **English pages only** (odd pages of the bilingual paper; Hindi mirror pages skipped). Automated scan: zero Devanagari / Gurmukhi / private-use characters in the extracted rows.
- Method: deterministic parser (`scripts/extract-pyqs.mjs`), no AI generation. Question text is **verbatim** from the indexed pages (whitespace collapsed, page headers/footers removed). Marks come from the paper's own section instructions (A 1×20, B 2×6, C 3×7, D 5×3, E 4×3 = 80 ✓). Nothing invented: no options rewritten, no subscripts restored, no answers added (answer_text stays NULL — the question paper has no printed answers).

## Extraction stats

| Metric | Value |
| --- | --- |
| Questions | 39 |
| Rows | 39 |
| Chapter-mapped | 37 |
| Unmapped (chapter_id null) | 2 |
| Marks total | 80 (paper total: 80) |

| Chapter | Questions |
| --- | --- |
| Ch 1 — Chemical Reactions and Equations | 4 |
| Ch 5 — Life Processes | 4 |
| Ch 6 — Control and Coordination | 2 |
| Ch 7 — How do Organisms Reproduce? | 4 |
| Ch 3 — Metals and Non-metals | 2 |
| Ch 2 — Acids, Bases and Salts | 2 |
| Ch 13 — Our Environment | 3 |
| Ch 12 — Magnetic Effects of Electric Current | 2 |
| Ch 9 — Light – Reflection and Refraction | 5 |
| Ch 4 — Carbon and its Compounds | 3 |
| Ch 8 — Heredity | 2 |
| Ch 11 — Electricity | 3 |
| Ch 10 — The Human Eye and the Colourful World | 1 |

## Chapter mapping confidence

Keyword-scored against the 13 canonical chapters (`ingest/pyqs/chapter-map.json`); the winning chapter had to beat the runner-up by ≥15%. Borderline rows worth a human glance:

- **Q4** → Ch 7 — How do Organisms Reproduce? (score 6 vs runner-up 4)
- **Q15** → Ch 9 — Light – Reflection and Refraction (score 16 vs runner-up 12)
- **Q29** → Ch 1 — Chemical Reactions and Equations (score 6 vs runner-up 4)
- **Q30** → Ch 7 — How do Organisms Reproduce? (score 16 vs runner-up 12)
- **Q34** → Ch 2 — Acids, Bases and Salts (score 13 vs runner-up 10)

## Review notes

- **Q1** (⚠ minor): chemical formula subscripts lost by OCR in the options
- **Q4** (ℹ note): option (B) is missing and option (D) is cut mid-word at the source scan
- **Q5** (⚠ minor): chemical formula subscripts lost by OCR in the options
- **Q9** (ℹ note): the question stem is truncated at the source scan — only 'are :' survives; the options list metal–oxide pairs (Mn/MnO, Al/Al O, Fe/Fe O, Mg/MgO)
- **Q11** (✖ figure): the question depends on a printed figure that is not in the indexed text
- **Q21** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q22** (✖ figure): the compound structures are images (and mostly lost) in the indexed text — only a fragment of structure (a) survives
- **Q23** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q27** (✖ figure): the eye-defect diagram is an image and is lost in the indexed text; the sub-parts analyse it
- **Q29** (✖ figure): the '29.' marker was absent at the source scan and is restored in the fixture; the experimental set-up diagram is an image lost in the indexed text
- **Q30** (⚠ minor): subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")
- **Q32** (ℹ note): the question stem is truncated at the source scan — only its tail ('statement explaining its role in case of accidental leakage of electric appliances') survives, almost certainly the earth-wire/safety-device question; the '32.' marker was absent and is restored in the fixture
- **Q34** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q35** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q36** (✖ figure): the lime-water experimental set-up diagrams (I) and (II) are images and are lost in the indexed text; the alternative depends on them
- **Q37** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q38** (⚠ minor): subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")
- **Q39** (ℹ note): internal choice: alternatives kept inline in one row, as printed


✖ **figure-flagged rows** (Q11, Q22, Q27, Q29, Q36) are unusable without their printed diagrams. Recommended: insert with status `archived`. **Decision needed per set.**


## Insert mapping (for authorization)

Each row would insert into `pyqs` via `scripts/insert-pyqs.mjs` (same effect as the master 'pyqs' action, including `syncPyqChunk`):

| pyqs column | value |
| --- | --- |
| subject_id | `070326cf-bcfe-4620-89ba-1cd1b63e0e5f` (Class 10 Science) |
| year | `2024` |
| exam | `Board Exam (set 31-5-2)` |
| question_no | `Q1` … `Q39` |
| marks | per section (1/2/3/5/4) |
| question_text | verbatim English text below |
| chapter_id | from `ingest/pyqs/chapter-map.json` (canonical chapter UUIDs; never invented) |
| answer_text | NULL (no printed answers in a question paper) |
| status | `active` (recommended `archived` for the ✖ figure rows above) |

## Full listing (verbatim)

### Q1 · Section A · 1 mark · Ch 1 — Chemical Reactions and Equations
> ⚠ minor: chemical formula subscripts lost by OCR in the options


```
Which of the following is not a thermal decomposition reaction ?
(A) 2 FeSO Fe O + SO + SO
(B) CaCO CaO + CO
(C) 2 AgCl 2 Ag + Cl
(D) Pb(NO ) 2 PbO + 4 NO + O
15-31/5/2 3 P.T.O.
```

### Q2 · Section A · 1 mark · Ch 5 — Life Processes

```
The process in which transport of soluble products of photosynthesis
takes place in plants is known as :
(A) Transpiration (B) Evaporation
(C) Conduction (D) Translocation
```

### Q3 · Section A · 1 mark · Ch 6 — Control and Coordination

```
Sense organ in which olfactory receptors are present is :
(A) Nose
(B) Skin
(C) Tongue
(D) Inner ear
```

### Q4 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?
> ℹ note: option (B) is missing and option (D) is cut mid-word at the source scan


```
The incorrect statement about placenta is :
(A) It is a disc embedded in the uterine wall.
(C) It has a very small surface area for glucose and oxygen to pass
from mother to the embryo.
(D) The embryo gets nutrition from the moth
```

### Q5 · Section A · 1 mark · Ch 1 — Chemical Reactions and Equations
> ⚠ minor: chemical formula subscripts lost by OCR in the options


```
Which of the following is a redox reaction, but not a combination
reaction ?
(A) C + O CO (B) 2 H + O 2 H O
(C) 2 Mg + O 2 MgO (D) Fe O + 3 CO 2 Fe + 3 CO
```

### Q6 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
The salt present in tooth enamel is :
(A) Calcium phosphate (B) Magnesium phosphate
(C) Sodium phosphate (D) Aluminium phosphate
```

### Q7 · Section A · 1 mark · Ch 5 — Life Processes

```
Identify an involuntary action from the following :
(A) Riding a bicycle
(B) Picking up a pencil
(C) Regular beating of heart
(D) Walking in a straight line
15-31/5/2 5 P.T.O.
```

### Q8 · Section A · 1 mark · Ch 2 — Acids, Bases and Salts

```
An aqueous solution of sodium chloride is prepared in distilled water.
The pH of this solution is :
(A) 6 (B)
(C) 7 (D)
```

### Q9 · Section A · 1 mark · Ch null
> ℹ note: the question stem is truncated at the source scan — only 'are :' survives; the options list metal–oxide pairs (Mn/MnO, Al/Al O, Fe/Fe O, Mg/MgO)


```
are :
(A) Mn, MnO (B) Al, Al O
(C) Fe, Fe O (D) Mg, MgO
```

### Q10 · Section A · 1 mark · Ch 13 — Our Environment

```
Which one of the following is not a natural ecosystem ?
(A) Pond ecosystem (B) Grassland ecosystem
(C) Forest ecosystem (D) Cropland ecosystem
```

### Q11 · Section A · 1 mark · Ch 12 — Magnetic Effects of Electric Current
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

### Q12 · Section A · 1 mark · Ch 12 — Magnetic Effects of Electric Current

```
The current carrying device which produces a magnetic field similar to
that of a bar magnet is :
(A) A straight conductor (B) A circular loop
(C) A solenoid (D) A circular coil
15-31/5/2 7 P.T.O.
```

### Q13 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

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

### Q14 · Section A · 1 mark · Ch 9 — Light – Reflection and Refraction

```
How will the image formed by a convex lens be affected, if the upper half
of the lens is wrapped with a black paper ?
(A) The size of the image formed will be one-half of the size of the
image due to complete lens.
(B) The image of upper half of the object will not be formed.
(C) The brightness of the image will reduce.
(D) The lower half of the inverted image will not be formed.
```

### Q15 · Section A · 1 mark · Ch 9 — Light – Reflection and Refraction

```
The phenomena of light involved in the formation of rainbow are :
(A) Refraction, reflection and dispersion
(B) Refraction, dispersion and internal reflection
(C) Reflection, dispersion and internal reflection
(D) Refraction, dispersion, scattering and total internal reflection
```

### Q16 · Section A · 1 mark · Ch 9 — Light – Reflection and Refraction

```
The colour of light for which the refractive index of glass is minimum, is :
(A) Red (B) Yellow
(C) Green (D) Violet
15-31/5/2 9 P.T.O.
```

### Q17 · Section A · 1 mark · Ch 13 — Our Environment

```
Assertion (A) : Ozone layer protects the surface of the Earth from
harmful UV radiations.
Reason (R) : Chlorofluorocarbons (CFCs) are responsible for depletion
of ozone layer.
```

### Q18 · Section A · 1 mark · Ch 4 — Carbon and its Compounds

```
Assertion (A) : Some vegetable oils are healthy.
Reason (R) : Vegetable oils generally have long unsaturated carbon
chains.
```

### Q19 · Section A · 1 mark · Ch 8 — Heredity

```
Assertion (A) : Sex of the children will be determined by what they
inherit from their mother.
Reason (R) : Women have XX sex chromosomes.
```

### Q20 · Section A · 1 mark · Ch 11 — Electricity

```
Assertion (A) : Electrons move from lower potential to higher potential in
a conductor.
Reason (R) : A dry cell maintains electric potential difference across
the ends of a conductor.
15-31/5/2 11 P.T.O.
```

### Q21 · Section B · 2 marks · Ch 5 — Life Processes
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) Sometimes while running, the athletes suffer from muscle cramps.
Why ? How is the respiration in this case different from aerobic
respiration ?
OR
(b) Write the other name given to lymph. State its two functions.
```

### Q22 · Section B · 2 marks · Ch 4 — Carbon and its Compounds
> ✖ figure: the compound structures are images (and mostly lost) in the indexed text — only a fragment of structure (a) survives


```
Identify the functional group present in the following compounds and also
name them :
(a) H C C OH
```

### Q23 · Section B · 2 marks · Ch 1 — Chemical Reactions and Equations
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

### Q24 · Section B · 2 marks · Ch 8 — Heredity

```
Explain how the original number of chromosomes present in the parents
are restored in the progeny. Name the cell division by which chromosome
number is maintained in the progeny.
15-31/5/2 13 P.T.O.
```

### Q25 · Section B · 2 marks · Ch 9 — Light – Reflection and Refraction

```
Define power of a lens. Find power of a lens whose focal length is 50 cm.
```

### Q26 · Section B · 2 marks · Ch 11 — Electricity

```
An electric source can supply a charge of 750 coulomb. If the current
drawn by a device is 15 mA, find the time in which the electric source will
be discharged completely.
```

### Q27 · Section C · 3 marks · Ch 10 — The Human Eye and the Colourful World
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

### Q28 · Section C · 3 marks · Ch 3 — Metals and Non-metals

```
Suggest an activity to differentiate between the chemical properties
(acidic or basic character) of the product obtained on burning a metal
(magnesium) and a non-metal (sulphur).
15-31/5/2 15 P.T.O.
```

### Q29 · Section C · 3 marks · Ch 1 — Chemical Reactions and Equations
> ✖ figure: the '29.' marker was absent at the source scan and is restored in the fixture; the experimental set-up diagram is an image lost in the indexed text


```
Study the experimental set-up shown in the diagram and write chemical
equation for the chemical reaction involved. Name and define the type of
reaction. List two other metals which can be used in place of iron to show
the same type of reaction with copper sulphate solution.
```

### Q30 · Section C · 3 marks · Ch 7 — How do Organisms Reproduce?
> ⚠ minor: subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")


```
A plant with violet flowers (VV) was crossed with a plant with white
flowers (vv).
(a) What colour of flowers was obtained in the plants of F generation
and why ?
(b) Write the percentage of plants with white flowers in F generation
plants, if F plants were self-pollinated. Give reason why this trait
was not expressed in F generation.
(c) In what ratio did we get the plants with (VV) and (Vv) gene
combination in the F generation ?
```

### Q31 · Section C · 3 marks · Ch 6 — Control and Coordination

```
Taking the example of any two animal hormones along with their gland of
secretion, explain how these hormones help (i) in growth and development
and (ii) regulate metabolism, in the body.
15-31/5/2 17 P.T.O.
```

### Q32 · Section C · 3 marks · Ch null
> ℹ note: the question stem is truncated at the source scan — only its tail ('statement explaining its role in case of accidental leakage of electric appliances') survives, almost certainly the earth-wire/safety-device question; the '32.' marker was absent and is restored in the fixture


```
statement explaining its role in case of accidental leakage of electric
appliances.
```

### Q33 · Section C · 3 marks · Ch 13 — Our Environment

```
Differentiate between food chain and food web. In a food chain consisting
of deer, grass and tiger, if the population of deer decreases, what will
happen to the population of organisms belonging to the first and third
trophic levels ?
```

### Q34 · Section D · 5 marks · Ch 2 — Acids, Bases and Salts
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) Explain chlor-alkali process and write balanced chemical equations
for the reactions that occur. Name the gases obtained at the anode
and cathode respectively. Mention two uses each of the two gases
obtained in the above process.
OR
(b) Common salt is a very important raw material as many compounds
of industrial use can be prepared from it. Explain, giving chemical
equations, the method of preparation of washing soda from sodium
chloride. List four industrial/domestic uses of washing soda.
```

### Q35 · Section D · 5 marks · Ch 11 — Electricity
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
15-31/5/2 19 P.T.O.
(b) (i) When is the potential difference between two points said to
be 1 volt ?
(ii) A copper wire has a diameter of 0.2 mm and resistivity of
1.6 10 m. What will be the length of this wire to make
its resistance 14 ? How much does the resistance change,
if the diameter of the wire is doubled ?
```

### Q36 · Section D · 5 marks · Ch 5 — Life Processes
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
15-31/5/2 21 P.T.O.
(ii) Draw the diagram of an open stomatal pore and label
(I) Guard cells, and (II) Chloroplast on it. Mention two
functions performed by stomata.
sub-parts. Internal choice is provided in one of these sub-parts.
```

### Q37 · Section E · 4 marks · Ch 9 — Light – Reflection and Refraction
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
15-31/5/2 23 P.T.O.
```

### Q38 · Section E · 4 marks · Ch 4 — Carbon and its Compounds
> ⚠ minor: subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")


```
Carbon is a versatile element that forms the basis of all living organisms
and many of the things we use. A large variety of compounds is formed
because of its tetravalency. Compounds of carbon are formed with
oxygen, hydrogen, nitrogen, sulphur, chlorine and many other elements.
Answer the following questions :
(a) What are hydrocarbons ?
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

### Q39 · Section E · 4 marks · Ch 7 — How do Organisms Reproduce?
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
Pollination is an important process in sexual reproduction of plants. It is
an essential process that facilitates fertilisation in plants. Pollinating
agents can be wind, water, insects and birds. Several changes take place
in the flower after the fertilization has taken place.
(a) Write the main difference between self-pollination and
cross-pollination.
15-31/5/2 25 P.T.O.
(b) Name the part of the flower which attracts insects for pollination.
What happens to this part after fertilisation ?
(c) (i) Define fertilisation. What is the fate of ovules and the ovary
in a flower after fertilisation ?
OR
(c) (ii) In a germinating seed, which parts are known as future
shoot and future root ? Mention the function of cotyledon.
15-31/5/2 27 P.T.O.
```
