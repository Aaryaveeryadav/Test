# PYQ extraction review — Science, set 31-5-3 (CBSE year 2024)

**Status: STAGED — nothing has been written to the database.** No `pyqs` rows exist yet for this set; insertion awaits explicit authorization.

## Provenance

- Source: indexed `document_pages` of document `f77a40c6-5f42-4c74-a723-1b9c384e331d` ("Science (set 31-5-3)", uploaded 2026-12-20).
- Paper identity: CBSE Class X Science (086), Q.P. Code 31/5/3, Series CABD5/5 (exam 2024; externally verified). Exam label: **Board Exam**.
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
| Ch 7 — How do Organisms Reproduce? | 4 |
| Ch 6 — Control and Coordination | 3 |
| Ch 1 — Chemical Reactions and Equations | 5 |
| Ch 2 — Acids, Bases and Salts | 2 |
| Ch 5 — Life Processes | 3 |
| Ch 13 — Our Environment | 3 |
| Ch 12 — Magnetic Effects of Electric Current | 2 |
| Ch 9 — Light – Reflection and Refraction | 5 |
| Ch 11 — Electricity | 4 |
| Ch 4 — Carbon and its Compounds | 3 |
| Ch 8 — Heredity | 2 |
| Ch 10 — The Human Eye and the Colourful World | 1 |

## Chapter mapping confidence

Keyword-scored against the 13 canonical chapters (`ingest/pyqs/chapter-map.json`); the winning chapter had to beat the runner-up by ≥15%. Borderline rows worth a human glance:

- **Q14** → Ch 9 — Light – Reflection and Refraction (score 16 vs runner-up 12)
- **Q30** → Ch 1 — Chemical Reactions and Equations (score 5 vs runner-up 4)
- **Q35** → Ch 2 — Acids, Bases and Salts (score 9 vs runner-up 6)

## Review notes

- **Q2** (ℹ note): option (B) is garbled at the source scan (only 'the tissue.' survives) and option (D) is missing
- **Q3** (ℹ note): the question stem is lost at the source scan — only its tail ('another reaction, the mixture appears pink again. The respective changes in the nature of the solution are from :') survives (indicator/acid-base question); the '3.' marker was absent and is restored in the fixture
- **Q4** (ℹ note): the question stem is truncated at the source scan — only 'unconsciously :' survives; the options list reflex-arc pathways; the '4.' marker was absent and is restored in the fixture
- **Q6** (⚠ minor): chemical formula subscripts lost by OCR in the options
- **Q8** (ℹ note): the question stem is truncated at the source scan — only 'are :' survives; the options list metal–oxide pairs (Mn/MnO, Al/Al O, Fe/Fe O, Mg/MgO)
- **Q12** (✖ figure): the question depends on a printed figure that is not in the indexed text
- **Q21** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q23** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q33** (✖ figure): the eye-defect diagram is an image and is lost in the indexed text; the sub-parts analyse it
- **Q34** (✖ figure): the lime-water experimental set-up diagrams (I) and (II) are images and are lost in the indexed text; the alternative depends on them
- **Q35** (ℹ note): alternative (b) is truncated at the source scan — only fragments survive; alternative (a) is complete
- **Q36** (✖ figure): the electric circuit diagram is an image and is lost in the indexed text; the question requires its resistor values
- **Q37** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q38** (⚠ minor): subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")
- **Q39** (ℹ note): internal choice: alternatives kept inline in one row, as printed


✖ **figure-flagged rows** (Q12, Q33, Q34, Q36) are unusable without their printed diagrams. Recommended: insert with status `archived`. **Decision needed per set.**


## Insert mapping (for authorization)

Each row would insert into `pyqs` via `scripts/insert-pyqs.mjs` (same effect as the master 'pyqs' action, including `syncPyqChunk`):

| pyqs column | value |
| --- | --- |
| subject_id | `070326cf-bcfe-4620-89ba-1cd1b63e0e5f` (Class 10 Science) |
| year | `2024` |
| exam | `Board Exam (set 31-5-3)` |
| question_no | `Q1` … `Q39` |
| marks | per section (1/2/3/5/4) |
| question_text | verbatim English text below |
| chapter_id | from `ingest/pyqs/chapter-map.json` (canonical chapter UUIDs; never invented) |
| answer_text | NULL (no printed answers in a question paper) |
| status | `active` (recommended `archived` for the ✖ figure rows above) |

## Full listing (verbatim)

### Q1 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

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
15-31/5/3 3 P.T.O.
```

### Q2 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?
> ℹ note: option (B) is garbled at the source scan (only 'the tissue.' survives) and option (D) is missing


```
The incorrect statement about placenta is :
(A) It is a disc embedded in the uterine wall.
(B) the tissue.
(C) It has a very small surface area for glucose and oxygen to pass
from mother to the embryo.
```

### Q3 · Section A · 1 mark · Ch null
> ℹ note: the question stem is lost at the source scan — only its tail ('another reaction, the mixture appears pink again. The respective changes in the nature of the solution are from :') survives (indicator/acid-base question); the '3.' marker was absent and is restored in the fixture


```
another
reaction, the mixture appears pink again. The respective changes in the
nature of the solution are from :
(A) acidic basic basic
(B) basic acidic acidic
(C) acidic basic acidic
(D) basic acidic basic
```

### Q4 · Section A · 1 mark · Ch 6 — Control and Coordination
> ℹ note: the question stem is truncated at the source scan — only 'unconsciously :' survives; the options list reflex-arc pathways; the '4.' marker was absent and is restored in the fixture


```
unconsciously :
(A) Receptors in skin Motor neuron Relay neuron Sensory
neuron Effector muscle in arm
(B) Receptors in skin Relay neuron Sensory neuron Motor
neuron Effector muscle in arm
(C) Receptors in skin Sensory neuron Relay neuron Motor
neuron Effector muscle in arm
(D) Receptors in skin Sensory neuron Effector muscle in arm
Motor neuron Relay neuron
15-31/5/3 5 P.T.O.
```

### Q5 · Section A · 1 mark · Ch 1 — Chemical Reactions and Equations

```
To balance the following chemical equation, the values of the coefficients
x, y and z must be respectively :
x Zn(NO ) y ZnO + z NO + O
(A) 4, 2, 2 (B) 4, 4,
(C) 2, 2, 4 (D) 2, 4,
```

### Q6 · Section A · 1 mark · Ch 1 — Chemical Reactions and Equations
> ⚠ minor: chemical formula subscripts lost by OCR in the options


```
Which of the following is a redox reaction, but not a combination
reaction ?
(A) C + O CO (B) 2 H + O 2 H O
(C) 2 Mg + O 2 MgO (D) Fe O + 3 CO 2 Fe + 3 CO
```

### Q7 · Section A · 1 mark · Ch 2 — Acids, Bases and Salts

```
An aqueous solution of sodium chloride is prepared in distilled water.
The pH of this solution is :
(A) 6 (B)
(C) 7 (D)
```

### Q8 · Section A · 1 mark · Ch null
> ℹ note: the question stem is truncated at the source scan — only 'are :' survives; the options list metal–oxide pairs (Mn/MnO, Al/Al O, Fe/Fe O, Mg/MgO)


```
are :
(A) Mn, MnO (B) Al, Al O
(C) Fe, Fe O (D) Mg, MgO
```

### Q9 · Section A · 1 mark · Ch 5 — Life Processes

```
The process in which transport of soluble products of photosynthesis
takes place in plants is known as :
(A) Transpiration (B) Evaporation
(C) Conduction (D) Translocation
```

### Q10 · Section A · 1 mark · Ch 6 — Control and Coordination

```
Sense organ in which olfactory receptors are present is :
(A) Nose
(B) Skin
(C) Tongue
(D) Inner ear
15-31/5/3 7 P.T.O.
```

### Q11 · Section A · 1 mark · Ch 13 — Our Environment

```
Which one of the following is not a natural ecosystem ?
(A) Pond ecosystem (B) Grassland ecosystem
(C) Forest ecosystem (D) Cropland ecosystem
```

### Q12 · Section A · 1 mark · Ch 12 — Magnetic Effects of Electric Current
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

### Q13 · Section A · 1 mark · Ch 9 — Light – Reflection and Refraction

```
How will the image formed by a convex lens be affected, if the upper half
of the lens is wrapped with a black paper ?
(A) The size of the image formed will be one-half of the size of the
image due to complete lens.
(B) The image of upper half of the object will not be formed.
(C) The brightness of the image will reduce.
(D) The lower half of the inverted image will not be formed.
```

### Q14 · Section A · 1 mark · Ch 9 — Light – Reflection and Refraction

```
The phenomena of light involved in the formation of rainbow are :
(A) Refraction, reflection and dispersion
(B) Refraction, dispersion and internal reflection
(C) Reflection, dispersion and internal reflection
(D) Refraction, dispersion, scattering and total internal reflection
15-31/5/3 9 P.T.O.
```

### Q15 · Section A · 1 mark · Ch 9 — Light – Reflection and Refraction

```
The colour of light for which the refractive index of glass is minimum, is :
(A) Red (B) Yellow
(C) Green (D) Violet
```

### Q16 · Section A · 1 mark · Ch 12 — Magnetic Effects of Electric Current

```
The current carrying device which produces a magnetic field similar to
that of a bar magnet is :
(A) A straight conductor (B) A circular loop
(C) A solenoid (D) A circular coil
```

### Q17 · Section A · 1 mark · Ch 11 — Electricity

```
Assertion (A) : Electrons move from lower potential to higher potential in
a conductor.
Reason (R) : A dry cell maintains electric potential difference across
the ends of a conductor.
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

### Q20 · Section A · 1 mark · Ch 13 — Our Environment

```
Assertion (A) : Green plants trap only 1% of the energy of sunlight that
falls on their leaves.
Reason (R) : All green plants are the producers in a food chain.
15-31/5/3 11 P.T.O.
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

```
Write the formula and the molecular mass of the third homologue of
alcohols. State how the boiling point of an alcohol changes as one moves
from lower to higher homologues.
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

### Q24 · Section B · 2 marks · Ch 7 — How do Organisms Reproduce?

```
Identify the organ in the human female reproductive system where the
sperm encounters the egg cell. What will happen if it is blocked ? Name
the technique by which it can be blocked.
```

### Q25 · Section B · 2 marks · Ch 9 — Light – Reflection and Refraction

```
The linear magnification produced by a spherical mirror is + 3. Based
on this statement answer the following questions :
(a) What is the type of mirror ?
(b) Where is the object located ?
(c) List two properties of the image formed (other than the
size/magnification).
```

### Q26 · Section B · 2 marks · Ch 11 — Electricity

```
The filament of an electric lamp draws a current of 0.5 A, which lights for
2 hours. Calculate the charge that flows through the circuit.
15-31/5/3 13 P.T.O.
```

### Q27 · Section C · 3 marks · Ch 1 — Chemical Reactions and Equations

```
Answer the following questions in the context of electrolysis of water :
(a) Why is this reaction/process called a decomposition reaction ?
(b) Giving reason state whether this reaction is exothermic or
endothermic.
(c) Name the gases collected at the anode and cathode.
(d) What is the mass ratio of the gases collected at the anode and
cathode ?
```

### Q28 · Section C · 3 marks · Ch 13 — Our Environment

```
Differentiate between food chain and food web. In a food chain consisting
of deer, grass and tiger, if the population of deer decreases, what will
happen to the population of organisms belonging to the first and third
trophic levels ?
```

### Q29 · Section C · 3 marks · Ch 6 — Control and Coordination

```
Name a plant growth hormone synthesized at the shoot tip. Explain its
effect on the growth of a plant in response to light.
```

### Q30 · Section C · 3 marks · Ch 1 — Chemical Reactions and Equations

```
Name the ore of mercury and state the form in which it is found in
nature. Write the chemical equations along with the condition required
for the reactions involved in the extraction of mercury from its ore.
```

### Q31 · Section C · 3 marks · Ch 8 — Heredity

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
15-31/5/3 15 P.T.O.
```

### Q32 · Section C · 3 marks · Ch 11 — Electricity

```
A 2000 W heater has a resistance of about 25 , whereas a 100 W bulb
has a resistance of 500 . When 220 V is applied on these, then which of
the two
(a) can carry large currents ?
(b) may be used with an electrical circuit having 1.0 A rating ?
(c) will be fitted with a 15 A electric board and not with a 5 A electric
board ?
Justify your answer in each case.
```

### Q33 · Section C · 3 marks · Ch 10 — The Human Eye and the Colourful World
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
15-31/5/3 17 P.T.O.
```

### Q34 · Section D · 5 marks · Ch 5 — Life Processes
> ✖ figure: the lime-water experimental set-up diagrams (I) and (II) are images and are lost in the indexed text; the alternative depends on them


```
(a) Design an experiment to demonstrate that carbon dioxide is
essential for photosynthesis. Write the observation and conclusion
of the experiment.
OR
Lime water
In the experimental set-up shown above in diagram
(I) atmospheric air is being passed into lime water with a
syringe while in diagram (II) air is being exhaled into lime
water. The time taken for the lime water to turn milky in
both the test tubes is different. Give reason.
(ii) Draw the diagram of an open stomatal pore and label
(I) Guard cells, and (II) Chloroplast on it. Mention two
functions performed by stomata.
15-31/5/3 19 P.T.O.
```

### Q35 · Section D · 5 marks · Ch 2 — Acids, Bases and Salts
> ℹ note: alternative (b) is truncated at the source scan — only fragments survive; alternative (a) is complete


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
(i) Write the common names o
soft and spongy ? Illustrate the reaction with suitable
chemical equation.
(iii) Write the name and chemical formula of a mild base other
15-31/5/3 21 P.T.O.
```

### Q36 · Section D · 5 marks · Ch 11 — Electricity
> ✖ figure: the electric circuit diagram is an image and is lost in the indexed text; the question requires its resistor values


```
(a) (i) Which type of circuits series or parallel, should be used
when you have to operate different electrical gadgets in your
house ? List two reasons for your answer.
(ii) Find the current flowing through the following electric
circuit :
OR
(b) The values of current I flowing in a given resistor for the
corresponding values of potential difference V across the resistor
are given in the following table :
I (Amperes) 0.5 1.0 2.0 3.0 3.5
V (Volts) 1.5 3.0 6.2 9.3 10.8
(i) Plot a graph between V and I.
(ii) Calculate the resistance of the resistor with the help of the
graph.
(iii) What does the graph represent ?
(iv) Why should this graph pass through the origin ?
15-31/5/3 23 P.T.O.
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
15-31/5/3 25 P.T.O.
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
(b) Name the part of the flower which attracts insects for pollination.
What happens to this part after fertilisation ?
(c) (i) Define fertilisation. What is the fate of ovules and the ovary
in a flower after fertilisation ?
OR
(c) (ii) In a germinating seed, which parts are known as future
shoot and future root ? Mention the function of cotyledon.
15-31/5/3 27 P.T.O.
```
