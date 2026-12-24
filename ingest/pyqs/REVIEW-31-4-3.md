# PYQ extraction review — Science, set 31-4-3 (CBSE year 2024)

**Status: STAGED — nothing has been written to the database.** No `pyqs` rows exist yet for this set; insertion awaits explicit authorization.

## Provenance

- Source: indexed `document_pages` of document `c632949f-262c-436e-8087-e8b6fb3204ac` ("Science (set 31-4-3)", uploaded 2026-12-20).
- Paper identity: CBSE Class X Science (086), Q.P. Code 31/4/3, Series D4CBA/4 (exam 2 March 2024; externally verified). Exam label: **Board Exam**.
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
| Ch 11 — Electricity | 5 |
| Ch 2 — Acids, Bases and Salts | 4 |
| Ch 7 — How do Organisms Reproduce? | 4 |
| Ch 1 — Chemical Reactions and Equations | 3 |
| Ch 3 — Metals and Non-metals | 2 |
| Ch 5 — Life Processes | 4 |
| Ch 4 — Carbon and its Compounds | 3 |
| Ch 6 — Control and Coordination | 2 |
| Ch 13 — Our Environment | 3 |
| Ch 9 — Light – Reflection and Refraction | 2 |
| Ch 10 — The Human Eye and the Colourful World | 3 |
| Ch 12 — Magnetic Effects of Electric Current | 2 |
| Ch 8 — Heredity | 2 |

## Chapter mapping confidence

Keyword-scored against the 13 canonical chapters (`ingest/pyqs/chapter-map.json`); the winning chapter had to beat the runner-up by ≥15%. Borderline rows worth a human glance:

- **Q2** → Ch 2 — Acids, Bases and Salts (score 9 vs runner-up 6)
- **Q26** → Ch 11 — Electricity (score 6 vs runner-up 4)
- **Q28** → Ch 4 — Carbon and its Compounds (score 10 vs runner-up 7)
- **Q38** → Ch 2 — Acids, Bases and Salts (score 12 vs runner-up 9)

## Review notes

- **Q10** (⚠ minor): subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")
- **Q13** (✖ figure): the question depends on a printed figure that is not in the indexed text
- **Q14** (✖ figure): the refractive-index values/symbols are printed as images and are lost in the indexed text; the options are missing
- **Q16** (✖ figure): the resistor-combination diagrams are images and are lost in the indexed text; the options/sub-parts reference circuits I-IV
- **Q21** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q23** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q30** (⚠ minor): subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")
- **Q31** (⚠ minor): chemical formula subscripts lost by OCR in the options
- **Q32** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q34** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q35** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q36** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q37** (✖ figure): the circuit diagram is an image and is lost in the indexed text; the sub-parts require its resistor values
- **Q38** (ℹ note): internal choice: alternatives kept inline in one row, as printed
- **Q39** (ℹ note): internal choice: alternatives kept inline in one row, as printed


✖ **figure-flagged rows** (Q13, Q14, Q16, Q37) are unusable without their printed diagrams. Recommended: insert with status `archived`. **Decision needed per set.**


## Insert mapping (for authorization)

Each row would insert into `pyqs` via `scripts/insert-pyqs.mjs` (same effect as the master 'pyqs' action, including `syncPyqChunk`):

| pyqs column | value |
| --- | --- |
| subject_id | `070326cf-bcfe-4620-89ba-1cd1b63e0e5f` (Class 10 Science) |
| year | `2024` |
| exam | `Board Exam (set 31-4-3)` |
| question_no | `Q1` … `Q39` |
| marks | per section (1/2/3/5/4) |
| question_text | verbatim English text below |
| chapter_id | from `ingest/pyqs/chapter-map.json` (canonical chapter UUIDs; never invented) |
| answer_text | NULL (no printed answers in a question paper) |
| status | `active` (recommended `archived` for the ✖ figure rows above) |

## Full listing (verbatim)

### Q1 · Section A · 1 mark · Ch 11 — Electricity

```
An electric iron of resistance 20 draws a current of 5 A. The heat
developed in the iron in 30 seconds is :
(A) 15000 J (B) 6000 J
(C) 1500 J (D) 3000 J
```

### Q2 · Section A · 1 mark · Ch 2 — Acids, Bases and Salts

```
The acid produced in our stomach during digestion and the base used to
neutralise the excess acid during indigestion respectively are :
(A) HCl, Mg(OH)
(B) HCl, Ca(OH)
(C) Amino acids, Ca(OH)
(D) Lactic acid, Mg(OH)
14-31/4/3 3 P.T.O.
```

### Q3 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

```
A zygote is formed by the fusion of a male gamete and a female gamete.
The number of chromosomes in the zygote of a human is :
(A) 23 (B)
(C) 46 (D)
```

### Q4 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

```
The part of seed which is a source of food during germination of seed is :
(A) Cotyledon (B) Radicle
(C) Plumule (D) Embryo
```

### Q5 · Section A · 1 mark · Ch 1 — Chemical Reactions and Equations

```
Zn + 2CH COOH (CH COO) Zn + H
The above reaction is a :
(A) Decomposition reaction (B) Displacement reaction
(C) Double displacement reaction (D) Combination reaction
```

### Q6 · Section A · 1 mark · Ch 2 — Acids, Bases and Salts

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

### Q7 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
The metals which are found in both free state as well as combined state
are :
(A) Gold and platinum (B) Platinum and silver
(C) Copper and silver (D) Gold and silver
```

### Q8 · Section A · 1 mark · Ch 7 — How do Organisms Reproduce?

```
The part of the flower which attracts insects for pollination is/are :
(A) Stigma and style
(B) Sepals and petals
(C) Petals only
(D) Sepals only
14-31/4/3 5 P.T.O.
```

### Q9 · Section A · 1 mark · Ch 5 — Life Processes

```
In human beings, when the process of digestion is completed, the
(i) proteins, (ii) carbohydrates, and (iii) fats are respectively finally
converted into :
(A) (i) Amino acids, (ii) glucose and (iii) fatty acids
(B) (i) Amino acids, (ii) glucose, (iii) fatty acids and glycerol
(C) (i) Glucose, (ii) fatty acids and glycerol, (iii) amino acids
(D) (i) Sugars, (ii) amino acids, (iii) fatty acids and glycerol
```

### Q10 · Section A · 1 mark · Ch 4 — Carbon and its Compounds
> ⚠ minor: subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")


```
The number of single and double bonds present in a molecule of benzene
(C H ) respectively, are :
(A) 6 and 6 (B) 9 and
(C) 3 and 9 (D) 3 and
```

### Q11 · Section A · 1 mark · Ch 6 — Control and Coordination

```
A plant growth inhibitor hormone which causes wilting of leaves is
called :
(A) Auxin (B) Cytokinin
(C) Abscisic acid (D) Gibberellin
```

### Q12 · Section A · 1 mark · Ch 13 — Our Environment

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
14-31/4/3 7 P.T.O.
```

### Q13 · Section A · 1 mark · Ch 11 — Electricity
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
```

### Q14 · Section A · 1 mark · Ch 9 — Light – Reflection and Refraction
> ✖ figure: the refractive-index values/symbols are printed as images and are lost in the indexed text; the options are missing


```
Absolute refractive index of glass and water is and respectively. If
the speed of light in glass is 2 10 m/s, the speed of light in water is :
(A) 10 m/s (B) 10 m/s
(C) 10 m/s (D) 10 m/s
```

### Q15 · Section A · 1 mark · Ch 10 — The Human Eye and the Colourful World

```
When a beam of white light passes through a region having very fine
dust particles, the colour of light mainly scattered in that region is :
(A) Red (B) Orange
(C) Blue (D) Yellow
14-31/4/3 9 P.T.O.
```

### Q16 · Section A · 1 mark · Ch 11 — Electricity
> ✖ figure: the resistor-combination diagrams are images and are lost in the indexed text; the options/sub-parts reference circuits I-IV


```
Consider the following combinations of resistors :
The combinations having equivalent resistance 1 is/are :
(A) I and IV (B) Only IV
(C) I and II (D) I, II and III
```

### Q17 · Section A · 1 mark · Ch 13 — Our Environment

```
Assertion (A) : Oxygen is essential for all aerobic forms of life.
Reason (R) : Free oxygen atoms combine with molecular oxygen to
form ozone.
```

### Q18 · Section A · 1 mark · Ch 12 — Magnetic Effects of Electric Current

```
Assertion (A) : Magnetic field lines never intersect each other.
Reason (R) : If they intersect, then at the point of intersection, the
compass needle would point towards two directions, which
is not possible.
14-31/4/3 11 P.T.O.
```

### Q19 · Section A · 1 mark · Ch 3 — Metals and Non-metals

```
Assertion (A) : The extraction of metals from their sulphide ores cannot
take place without roasting of the ore.
Reason (R) : Roasting converts sulphide ores directly into metals.
```

### Q20 · Section A · 1 mark · Ch 5 — Life Processes

```
Assertion (A) : In the human heart ventricles have thicker muscular
walls than atria.
Reason (R) : Ventricles have to pump the blood into various organs.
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

### Q22 · Section B · 2 marks · Ch 4 — Carbon and its Compounds

```
When a soap is dissolved in water, the soap molecules form structures.
What are these structures called ? Draw a labelled diagram of these
structures.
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
14-31/4/3 13 P.T.O.
```

### Q24 · Section B · 2 marks · Ch 8 — Heredity

```
Explain how equal genetic contribution of male and female parents is
ensured in the progeny.
```

### Q25 · Section B · 2 marks · Ch 10 — The Human Eye and the Colourful World

```
What would have been the colour of the sky, if the Earth had no
atmosphere ? Give reason to justify your answer.
```

### Q26 · Section B · 2 marks · Ch 11 — Electricity

```
Calculate the resistance of a copper wire of length 1000 m and area of
cross-section 2 mm . Resistivity of copper is 1.6 10 m.
```

### Q27 · Section C · 3 marks · Ch 10 — The Human Eye and the Colourful World

```
Define the term power of accommodation of human eye. What happens to
the image distance in the eye when we increase the distance of an object
from the eye ? Name and explain the role of the part of human eye
responsible for it in this case.
```

### Q28 · Section C · 3 marks · Ch 4 — Carbon and its Compounds

```
Write chemical equations for the following reactions, giving the
conditions for the reaction in each case :
(a) Reaction of ethanol with ethanoic acid
(b) Reaction of an ester with a base (NaOH)
(c) Formation of ethene from ethanol
```

### Q29 · Section C · 3 marks · Ch 12 — Magnetic Effects of Electric Current

```
A student fixes a sheet of white paper on a drawing board. He places a
bar magnet in the centre of it. He sprinkles some iron filings uniformly
around the bar magnet. Then he taps the drawing board gently and
observes that the iron filings arrange themselves in a particular pattern.
(a) Why do iron filings arrange in a particular pattern ?
(b) What does the crowding of iron filings at the ends of the magnet
indicate ?
(c) What do the lines, along which the iron filings align, represent ?
(d) If the student places a cardboard horizontally in a current carrying
solenoid and repeats the above activity, in what pattern would the
iron filings arrange ? State the conclusion drawn about the
magnetic field based on the observed pattern of the lines.
14-31/4/3 15 P.T.O.
```

### Q30 · Section C · 3 marks · Ch 8 — Heredity
> ⚠ minor: subscripts lost by OCR (e.g. Al₂O₃ → "Al O ", H₂SO₄ → "H SO ", F₁ → "F generation")


```
(a) Name any two pairs of contrasting characters other than height
used by Mendel in his experiments.
(b) On crossing a tall and a short pea plant, Mendel obtained F
generation in which all pea plants were tall.
(i) Are these plants exactly the same as tall plants of the parent
generation ? Write their gene combination.
(ii) Give the percentage of short plants obtained in F
generation when F plants are self-pollinated.
(iii) In what ratio would you find TT and Tt in F generation ?
```

### Q31 · Section C · 3 marks · Ch 1 — Chemical Reactions and Equations
> ⚠ minor: chemical formula subscripts lost by OCR in the options


```
Write the common name and the chemical name of the compound
CaSO . H O. Write the method of its preparation. Give chemical
equation for the reaction, when water reacts with CaSO . H O.
```

### Q32 · Section C · 3 marks · Ch 7 — How do Organisms Reproduce?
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
```

### Q33 · Section C · 3 marks · Ch 13 — Our Environment

```
Differentiate between biodegradable and non-biodegradable wastes. We
generate a lot of non-biodegradable wastes in our daily life. Write any
two harmful effects caused by these wastes if not disposed off properly.
14-31/4/3 17 P.T.O.
```

### Q34 · Section D · 5 marks · Ch 6 — Control and Coordination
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
```

### Q35 · Section D · 5 marks · Ch 1 — Chemical Reactions and Equations
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) What is a chemical reaction ? Describe one activity each to show
that a chemical change has occurred in which (i) change of colour,
and (ii) change in temperature has taken place.
OR
14-31/4/3 19 P.T.O.
(b) (i) Define a decomposition reaction. How can we say that
(I) electrolysis of water, and (II) blackening of silver bromide
when exposed to sunlight, are decomposition reactions ?
Mention the type of energy involved in each case.
(ii) The type of reactions in which (I) calcium oxide is formed,
and (II) calcium hydroxide is formed are opposite reactions
of each other. Justify this statement with the help of
chemical equations.
```

### Q36 · Section D · 5 marks · Ch 9 — Light – Reflection and Refraction
> ℹ note: internal choice: alternatives kept inline in one row, as printed


```
(a) (i) State laws of reflection of light.
(ii) An object of height 5.0 cm is placed at 15 cm in front of a
concave mirror of focal length 10 cm. At what distance from
the mirror should a screen be placed, so that a focussed
image is obtained on it ? Find the height of the image.
OR
(b) (i) State laws of refraction of light.
(ii) Draw a ray diagram to show refraction of a ray of light
through a rectangular glass slab. How is the emergent ray
related to incident ray ? Mark lateral displacement in the
diagram.
14-31/4/3 21 P.T.O.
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
14-31/4/3 23 P.T.O.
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
14-31/4/3 25 P.T.O.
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
14-31/4/3 27 P.T.O.
```
