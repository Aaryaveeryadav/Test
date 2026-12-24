# PYQ extraction review — Science, set 31-4-2 (CBSE year 2024)

**Status: STAGED — nothing has been written to the database.** No `pyqs` rows exist yet for this set; insertion awaits explicit authorization.

## Provenance

- Source: indexed `document_pages` of document `e6984f0a-a2b8-4f78-bbeb-8fda5bc4e8d8` ("Science (set 31-4-2)", uploaded 2026-12-20).
- Paper identity: CBSE Class X Science (086), Q.P. Code 31/4/2, Series D4CBA/4 (exam 2 March 2024; externally verified). Exam label: **Board Exam**.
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
| Ch 1 — Chemical Reactions and Equations | 4 |
| Ch 7 — How do Organisms Reproduce? | 4 |
| Ch 6 — Control and Coordination | 2 |
| Ch 2 — Acids, Bases and Salts | 4 |
| Ch 3 — Metals and Non-metals | 2 |
| Ch 4 — Carbon and its Compounds | 2 |
| Ch 5 — Life Processes | 4 |
| Ch 13 — Our Environment | 3 |
| Ch 11 — Electricity | 5 |
| Ch 9 — Light – Reflection and Refraction | 2 |
| Ch 10 — The Human Eye and the Colourful World | 3 |
| Ch 12 — Magnetic Effects of Electric Current | 2 |
| Ch 8 — Heredity | 2 |

## Chapter mapping confidence

Keyword-scored against the 13 canonical chapters (`ingest/pyqs/chapter-map.json`); the winning chapter had to beat the runner-up by ≥15%. Borderline rows worth a human glance:

- **Q22** → Ch 1 — Chemical Reactions and Equations (score 5 vs runner-up 4)
- **Q27** → Ch 1 — Chemical Reactions and Equations (score 7 vs runner-up 4)
- **Q31** → Ch 4 — Carbon and its Compounds (score 13 vs runner-up 9)
- **Q38** → Ch 2 — Acids, Bases and Salts (score 12 vs runner-up 9)

## Review notes

- **Q6** (⚠ minor): subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")
- **Q9** (⚠ minor): subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")
- **Q12** (✖ figure): the question depends on a printed figure that is not in the indexed text
- **Q13** (✖ figure): the refractive-index values/symbols are printed as images and are lost in the indexed text; the options are missing
- **Q15** (✖ figure): the resistor-combination diagrams are images and are lost in the indexed text; the options/sub-parts reference circuits I-IV
- **Q21** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q23** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q24** (⚠ minor): subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")
- **Q26** (ℹ note): the question stem is truncated at the source scan — only the fragment '...eful in electric circuits where fuse is used as a safety device ?' survived (almost certainly asking why a fuse wire is useful in electric circuits)
- **Q29** (✖ figure): the picture (three food chains) is an image and is lost in the indexed text; the sub-parts reference it
- **Q33** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q34** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q35** (✖ figure): the u-v observation table is an image and its values are lost in the indexed text; the sub-parts analyse it
- **Q36** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q37** (✖ figure): the circuit diagram is an image and is lost in the indexed text; the sub-parts require its resistor values
- **Q38** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q39** (ℹ note): internal choice: alternatives kept inline in one row, as printed


✖ **figure-flagged rows** (Q12, Q13, Q15, Q29, Q35, Q37) are unusable without their printed diagrams. Recommended: insert with status `archived`. **Decision needed per set.**


## Insert mapping (for authorization)

Each row would insert into `pyqs` via `scripts/insert-pyqs.mjs` (same effect as the master 'pyqs' action, including `syncPyqChunk`):

| pyqs column | value |
| --- | --- |
| subject_id | `070326cf-bcfe-4620-89ba-1cd1b63e0e5f` (Class 10 Science) |
| year | `2024` |
| exam | `Board Exam (set 31-4-2)` |
| question_no | `Q1` … `Q39` |
| marks | per section (1/2/3/5/4) |
| question_text | verbatim English text below |
| chapter_id | from `ingest/pyqs/chapter-map.json` (canonical chapter UUIDs; never invented) |
| answer_text | NULL (no printed answers in a question paper) |
| status | `active` (recommended `archived` for the ✖ figure rows above) |

## Full listing (verbatim)

### Q1 · Section A · 1 mark · Ch 1 — Chemical Reactions and Equations

```
A chemical reaction in which exchange of ions occurs between the
reactants, is known as :
(A) Endothermic Reaction
(B) Exothermic Reaction
(C) Double Displacement Reaction
(D) Displacement Reaction
```

### Q2 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

```
A zygote is formed by the fusion of a male gamete and a female gamete.
The number of chromosomes in the zygote of a human is :
(A) 23 (B)
(C) 46 (D)
14-31/4/2 3 P.T.O.
```

### Q3 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

```
The part of seed which is a source of food during germination of seed is :
(A) Cotyledon (B) Radicle
(C) Plumule (D) Embryo
```

### Q4 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

```
The plants that can be raised by the method of vegetative propagation
are :
(A) Sugarcane, roses, grapes (B) Sugarcane, mustard, potato
(C) Banana, orange, mustard (D) Papaya, mustard, potato
```

### Q5 · Section A · 1 mark · Ch 6 — Control and Coordination

```
A plant growth inhibitor hormone which causes wilting of leaves is
called :
(A) Auxin (B) Cytokinin
(C) Abscisic acid (D) Gibberellin
```

### Q6 · Section A · 1 mark · Ch 2 — Acids, Bases and Salts
> ⚠ minor: subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")


```
An aqueous solution of a salt turns blue litmus to red. The salt could be
the one obtained by the reaction of :
(A) HNO and NaOH (B) H SO and KOH
(C) CH COOH and NaOH (D) HCl and NH OH
```

### Q7 · Section A · 1 mark · Ch 2 — Acids, Bases and Salts

```
Four solutions, namely glucose, alcohol, hydrochloric acid and sulphuric
acid filled in four separate beakers are connected one by one in an electric
circuit with a bulb. The solutions in which the bulb will glow when
current is passed are :
(A) Glucose and alcohol
(B) Alcohol and hydrochloric acid
(C) Glucose and sulphuric acid
(D) Hydrochloric acid and sulphuric acid
```

### Q8 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
The metals which are found in both free state as well as combined state
are :
(A) Gold and platinum (B) Platinum and silver
(C) Copper and silver (D) Gold and silver
```

### Q9 · Section A · 1 mark · Ch 4 — Carbon and its Compounds
> ⚠ minor: subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")


```
The number of single and double bonds present in a molecule of benzene
(C H ) respectively, are :
(A) 6 and 6 (B) 9 and
(C) 3 and 9 (D) 3 and
14-31/4/2 5 P.T.O.
```

### Q10 · Section A · 1 mark · Ch 5 — Life Processes

```
In human beings, when the process of digestion is completed, the
(i) proteins, (ii) carbohydrates, and (iii) fats are respectively finally
converted into :
(A) (i) Amino acids, (ii) glucose and (iii) fatty acids
(B) (i) Amino acids, (ii) glucose, (iii) fatty acids and glycerol
(C) (i) Glucose, (ii) fatty acids and glycerol, (iii) amino acids
(D) (i) Sugars, (ii) amino acids, (iii) fatty acids and glycerol
```

### Q11 · Section A · 1 mark · Ch 13 — Our Environment

```
Some wastes are given below :
(i) Garden waste
(ii) Ball point pen refills
(iii) Empty medicine bottles made of glass
(iv) Peels of fruits and vegetables
(v) Old cotton shirt
The non-biodegradable wastes among these are :
(A) (i) and (ii)
(B) (ii) and (iii)
(C) (i), (iv) and (v)
(D) (i), (iii) and (iv)
```

### Q12 · Section A · 1 mark · Ch 11 — Electricity
> ✖ figure: the question depends on a printed figure that is not in the indexed text


```
A rectangular loop ABCD carrying a current I is situated near a straight
conductor XY, such that the conductor is parallel to the side AB of the
loop and is in the plane of the loop. If a steady current I is established in
the conductor as shown, the conductor XY will
(A) remain stationary.
(B) move towards the side AB of the loop.
(C) move away from the side AB of the loop.
(D) rotate about its axis.
14-31/4/2 7 P.T.O.
```

### Q13 · Section A · 1 mark · Ch 9 — Light – Reflection and Refraction
> ✖ figure: the refractive-index values/symbols are printed as images and are lost in the indexed text; the options are missing


```
Absolute refractive index of glass and water is and respectively. If
the speed of light in glass is 2 10 m/s, the speed of light in water is :
(A) 10 m/s (B) 10 m/s
(C) 10 m/s (D) 10 m/s
```

### Q14 · Section A · 1 mark · Ch 10 — The Human Eye and the Colourful World

```
When a beam of white light passes through a region having very fine
dust particles, the colour of light mainly scattered in that region is :
(A) Red (B) Orange
(C) Blue (D) Yellow
```

### Q15 · Section A · 1 mark · Ch 11 — Electricity
> ✖ figure: the resistor-combination diagrams are images and are lost in the indexed text; the options/sub-parts reference circuits I-IV


```
Consider the following combinations of resistors :
The combinations having equivalent resistance 1 is/are :
(A) I and IV (B) Only IV
(C) I and II (D) I, II and III
```

### Q16 · Section A · 1 mark · Ch 11 — Electricity

```
An electric iron of resistance 20 draws a current of 5 A. The heat
developed in the iron in 30 seconds is :
(A) 15000 J (B) 6000 J
(C) 1500 J (D) 3000 J
14-31/4/2 9 P.T.O.
```

### Q17 · Section A · 1 mark · Ch 13 — Our Environment

```
Assertion (A) : Oxygen is essential for all aerobic forms of life.
Reason (R) : Free oxygen atoms combine with molecular oxygen to
form ozone.
```

### Q18 · Section A · 1 mark · Ch 5 — Life Processes

```
Assertion (A) : Most of the plants close their stomata at night.
Reason (R) : Closing of stomata helps to conserve water as large
amount of water evaporates from the leaves.
```

### Q19 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
Assertion (A) : The extraction of metals from their sulphide ores cannot
take place without roasting of the ore.
Reason (R) : Roasting converts sulphide ores directly into metals.
```

### Q20 · Section A · 1 mark · Ch 12 — Magnetic Effects of Electric Current

```
Assertion (A) : Magnetic field lines never intersect each other.
Reason (R) : If they intersect, then at the point of intersection, the
compass needle would point towards two directions, which
is not possible.
14-31/4/2 11 P.T.O.
```

### Q21 · Section B · 2 marks · Ch 5 — Life Processes
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) We need to water the soil in plants on a regular basis. But it
ultimately reaches the leaves of the plant. Explain how this takes
place.
OR
(b) Name the type of nutrition exhibited by Amoeba. Explain how food
is taken in and digested by this organism.
```

### Q22 · Section B · 2 marks · Ch 1 — Chemical Reactions and Equations

```
A spatula full of sodium carbonate is taken in a test tube and 2 mL of
dilute ethanoic acid is added to it.
(a) Write a chemical equation for the reaction.
(b) Suggest a method of testing the gas liberated in the reaction.
```

### Q23 · Section B · 2 marks · Ch 2 — Acids, Bases and Salts
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) 1 gram of solid sodium chloride was taken in a clean and dry test
tube and concentrated sulphuric acid was added to it.
(i) Name the gas evolved in the reaction.
(ii) What will be observed when this gas is tested with (I) dry,
and (II) wet blue litmus paper ? Write your conclusion about
the nature (acidic/basic) of this gas.
OR
(b) Some metals react with acids to produce salt and hydrogen gas.
Illustrate it with an example. How will you test the presence of
this gas ?
```

### Q24 · Section B · 2 marks · Ch 8 — Heredity
> ⚠ minor: subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")


```
Mendel crossed pea plants with two pairs of contrasting characters.
RRYY rryy
Round, Yellow Wrinkled, Green
He observed 4 types of combinations in F generation. Which of the
combinations were new ? Write the conclusion drawn by this experiment.
```

### Q25 · Section B · 2 marks · Ch 10 — The Human Eye and the Colourful World

```
Name the phenomenon of light responsible for Tyndall effect. Write an
event where this phenomenon can be observed.
```

### Q26 · Section B · 2 marks · Ch 11 — Electricity
> ℹ note: the question stem is truncated at the source scan — only the fragment '...eful in electric circuits where fuse is used as a safety device ?' survived (almost certainly asking why a fuse wire is useful in electric circuits)


```
eful in electric circuits
where fuse is used as a safety device ?
14-31/4/2 13 P.T.O.
```

### Q27 · Section C · 3 marks · Ch 1 — Chemical Reactions and Equations

```
A small amount of copper oxide was taken in a beaker and dilute
hydrochloric acid was added with continuous stirring of the solution.
Name the compound formed and state the colour of its solution. Write
balanced chemical equation for the reaction that occurs. Based on the
reaction, state the nature (acidic/basic) of copper oxide.
```

### Q28 · Section C · 3 marks · Ch 10 — The Human Eye and the Colourful World

```
Define the term power of accommodation of human eye. What happens to
the image distance in the eye when we increase the distance of an object
from the eye ? Name and explain the role of the part of human eye
responsible for it in this case.
```

### Q29 · Section C · 3 marks · Ch 13 — Our Environment
> ✖ figure: the picture (three food chains) is an image and is lost in the indexed text; the sub-parts reference it


```
Study the picture given below showing three food chains (a), (b) and (c)
and answer the following questions :
14-31/4/2 15 P.T.O.
(i) Name the type of ecosystems that exist in food chains (b) and (c).
(ii) The first trophic level in all food chains are producers. Why ?
What percentage of solar energy do these producers capture for
their use ?
(iii) Why are the arrows shown in the diagram in one direction only
and not vice versa ? Justify.
```

### Q30 · Section C · 3 marks · Ch 8 — Heredity

```
How is the sex of a newborn individual determined in different species of
animals ? Give three examples to support your answer.
```

### Q31 · Section C · 3 marks · Ch 4 — Carbon and its Compounds

```
Why is the conversion of ethanol to ethanoic acid an oxidation reaction ?
Name the oxidising agent used in this conversion. Write chemical
equation for this oxidation reaction. How is this reaction different from
the reaction in which ethanol burns in the presence of oxygen ?
```

### Q32 · Section C · 3 marks · Ch 12 — Magnetic Effects of Electric Current

```
(a) How is a solenoid prepared ? Differentiate between a circular coil
and a solenoid.
(b) Draw the pattern of the magnetic field lines inside a current
carrying solenoid. What does this pattern indicate ?
```

### Q33 · Section C · 3 marks · Ch 7 — How do Organisms Reproduce?
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) Explain with the help of a labelled diagram, the process of
reproduction in Hydra by budding. Name the cells used for
reproduction in this process.
OR
(b) List two roles of each of the following in human reproductive
system :
(i) Seminal vesicles and prostate gland
(ii) Oviduct
(iii) Testis
14-31/4/2 17 P.T.O.
```

### Q34 · Section D · 5 marks · Ch 1 — Chemical Reactions and Equations
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) When lead nitrate is heated strongly in a boiling tube, two gases
are liberated and a solid residue is left behind in the test tube.
(i) Name the type of chemical reaction and define it.
(ii) Write the name and formula of the coloured gas liberated.
(iii) Write the balanced chemical equation for the reaction.
(iv) Name the residue left in the test tube and state the method
of testing its nature (acidic/basic).
OR
(b) (i) Write balanced chemical equation for the following word
equation.
Lead nitrate + Potassium iodide Lead iodide + Potassium
nitrate
Is this a double displacement reaction ? Justify your answer.
Name the compound precipitated and write the ions present
in it.
(ii) Write the method of preparation of Ca(OH) . What happens
when CO is passed through it ? Write balanced chemical
equation for the reaction involved.
```

### Q35 · Section D · 5 marks · Ch 9 — Light – Reflection and Refraction
> ✖ figure: the u-v observation table is an image and its values are lost in the indexed text; the sub-parts analyse it


```
(a) The variation of image distance (v) with object distance (u) for a
convex lens is given in the following observation table. Analyse it
and answer the questions that follow :
S. No. Object distance (u) cm Image distance (v) cm
14-31/4/2 19 P.T.O.
(i) Without calculation, find the focal length of the convex lens.
Justify your answer.
(ii) Which observation is not correct ? Why ? Draw ray diagram
to find the position of the image formed for this position of
the object.
(iii) Find the approximate value of magnification for u = 30 cm.
OR
(b) (i) Define principal axis of a lens. Draw a ray diagram to show
what happens when a ray of light parallel to the principal
axis of a concave lens passes through it.
(ii) The focal length of a concave lens is 20 cm. At what distance
from the lens should a 5 cm tall object be placed so that its
image is formed at a distance of 15 cm from the lens ? Also
calculate the size of the image formed.
```

### Q36 · Section D · 5 marks · Ch 6 — Control and Coordination
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) (i) Define a reflex arc. Why have reflex arcs evolved in
animals ? Trace the sequence of events which occur, when
you suddenly touch a hot object.
(ii) Name the part of nervous system which helps in
communication between the central nervous system and
other parts of the body. What are the two components of this
system ?
OR
(b) (i) Leaves of chhui-mui plant begin to fold up and droop in
response to a stimulus. Name the stimulus and write the
cause for such a rapid movement. Is there any growth
involved in the movement ?
(ii) Define geotropism in plants. What is meant by positive and
negative geotropism ? Give one example of each type.
14-31/4/2 21 P.T.O.
The following questions are source-based/case-based questions. Read the case
```

### Q37 · Section E · 4 marks · Ch 11 — Electricity
> ✖ figure: the circuit diagram is an image and is lost in the indexed text; the sub-parts require its resistor values


```
Study the following circuit :
On the basis of this circuit, answer the following questions :
(a) Find the value of total resistance between the points A and B.
(b) Find the resistance between the points B and C.
(c) (i) Calculate the current drawn from the battery, when the key
is closed.
OR
(c) (ii) In the above circuit, the 16 resistor or the parallel
combination of two resistors of 8 , which one of the two will
have more potential difference across its two ends ? Justify
your answer.
14-31/4/2 23 P.T.O.
```

### Q38 · Section E · 4 marks · Ch 2 — Acids, Bases and Salts
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
Three metal samples of magnesium, aluminium and iron were taken and
rubbed with sand paper. These samples were then put separately in test
tubes containing dilute hydrochloric acid. Thermometers were also
suspended in each test tube so that their bulbs dipped in the acid. The
rate of formation of bubbles was observed. The above activity was
repeated with dilute nitric acid and the observations were recorded.
Answer the following questions :
(a) When activity was done with dilute hydrochloric acid, then in
which one of the test tubes was the rate of formation of bubbles the
fastest and the thermometer showed the highest temperature ?
(b) Which metal did not react with dilute hydrochloric acid ? Give
reason.
(c) (i) Why is hydrogen gas not evolved when a metal reacts with
dilute nitric acid ? Name the ultimate products formed in the
reaction.
OR
(c) (ii) Name the type of reaction on the basis of which reactivity of
metals is decided. You have two metals X and Y. How would
you decide which is more reactive than the other ?
14-31/4/2 25 P.T.O.
```

### Q39 · Section E · 4 marks · Ch 5 — Life Processes
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
Kidneys are vital organs for survival. Several factors like infections,
injury or restricted blood flow to kidneys reduce the activity of kidneys.
This leads to accumulation of poisonous wastes in the body, which can
even lead to death. In case of kidney failure, an artificial kidney can be
used. An artificial kidney is a device to remove waste products from the
blood through dialysis.
(a) (i) Name the artery that brings oxygenated blood to the
kidney.
(ii) Name the cluster the thin-walled blood capillaries present in
the Bowman s capsule.
(b) In human excretory system name the organ which stores urine. Is
this organ under hormonal control or nervous control ?
(c) (i) List two major steps involved in the formation of urine and
state in brief their functions.
OR
(c) (ii) In which part of the nephron does selective reabsorption
take place ? List the factors which the amount of water
reabsorbed depends on.
14-31/4/2 27 P.T.O.
```
