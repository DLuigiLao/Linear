# Shape Kitchen — Shape Transformer

This offline lab lets you compose affine transformations of a polygon, follow a single vertex through the calculation, and compare the measured area change with the determinant. The canvas and math inspector show the same animation frame.

## Open the lab

Try the live demo at [didila123.github.io/Linear](https://didila123.github.io/Linear/), or open `index.html` locally in a modern desktop browser. Keep `styles.css`, `LOGO.png`, and the `js` folder beside it. The page loads ordinary local scripts and runs without a server, installation, or build step. Node.js is needed only to run the tests.

## Use the workspace

The first visit opens a welcome card with four places to start. The **?** button opens it again. Click an underlined term, such as **Determinant**, for a plain definition.

1. Start with the asymmetric house. The initial preview translates it 3 units right and 2 units up. In **Transform**, select an operation and adjust its sliders or enter exact values. The dashed outline shows the original boundary and amber shows the result.
2. Choose **Add to pipeline** to keep the preview as a step. Opening **Pipeline** also keeps the current preview. Add another transformation, edit a saved step, move it up or down, switch it off, or delete it. Edits update the canvas and inspector together.
3. In **Shape**, select a polygon, drag its round corners on the plane, edit exact coordinates, or add and remove vertices. **Click canvas to draw** lets you enter vertices on the plane. Enter them in boundary order. Three vertices are the minimum for a polygon with positive area, and collinear points still enclose zero area.
4. In **Solve**, drag P1′, P2′, and P3′ to where three points should land, or type exact values, and the app finds the matrix that moves them there. It starts from the shape's current V1–V3. Use **Next** and **Back** under the plane to follow the Gauss–Jordan elimination one row operation at a time, or open **All row steps** for the full list. Each operation is shown as `R2 → R2 − 2R1` and in class notation as `E₂₁(−2)`. Dragged points snap to 0.1 units, or 0.01 when zoomed in. The result is only a preview until you choose **Add to pipeline**, where it runs after the existing steps.
5. In **Play**, fill eight orders by moving a shape onto the green outline. Each card under the plane is one transformation, and pressing it adds that move. The fewest possible moves earn 3 stars, one or two extra earn 2, and more earn 1. A hint names a useful next card and costs 1 star. After each order the app writes your moves as a matrix product, with the first move on the right. A game has its own shape and moves, so it does not change your pipeline. **Reset all** keeps your stars.
6. Press the play button under the plane or move the `t` scrubber from `0` to `1` to travel through the enabled steps in order. Rotation sweeps through its angle. Scrub to `1` to inspect the completed composite. For an invertible composite, **Apply inverse (M⁻¹)** appends its inverse and animates the shape back to its original position.
7. Drag to pan, scroll or use **+/−** to zoom, and choose **Recenter view** to return to the starting view. **Layers** controls the warped grid, basis vectors, original outline, vertex labels, and real eigendirections. Use the theme button for a dark presentation view.
8. Select a vertex in **Math inspector** for its substituted arithmetic and coordinates. **Copy math summary** records the current calculation. **Export canvas PNG** saves the current plot for a report. Both capture the frame at the selected `t`.

The **Educational presets** menu includes non-commutativity, horizontal shear, reflection across `y = x`, and singular projection. A note above the plane says what to look for in each one. **Reset all** restores the opening example.

## Math conventions

The plane uses Cartesian coordinates with positive `y` upward. Vectors are columns. A point has homogeneous weight `1`, giving

```text
⎡a  b  tx⎤ ⎡x⎤   ⎡a·x + b·y + tx⎤
⎢c  d  ty⎥ ⎢y⎥ = ⎢c·x + d·y + ty⎥ .
⎣0  0   1⎦ ⎣1⎦   ⎣       1       ⎦
```

Positive rotation angles turn counterclockwise and are entered in degrees. A custom reflection angle specifies a line through the origin measured from the positive `x`-axis. With two shear parameters, both new coordinates use the original point, giving `x′ = x + kx·y` and `y′ = ky·x + y`.

| Concept | How to read the result |
| --- | --- |
| Composition | For steps `M₁`, `M₂`, …, `Mₙ` from top to bottom, the composite is `Mₙ ⋯ M₂ M₁`. The rightmost factor acts first. |
| Basis vectors | Directions have weight `0`. The transformed unit vectors are the columns `(a,c)` and `(b,d)` of the linear block `A`. Translation only changes point positions. |
| Determinant | `det(M) = det(A) = ad − bc`. A positive sign preserves orientation, a negative sign reverses it, and a zero determinant collapses the plane onto a line or point. The app uses the requested numerical singularity guard `abs(det) < 10⁻⁹`. |
| Area | The shoelace formula sums `xᵢyᵢ₊₁ − yᵢxᵢ₊₁` around the closed boundary. Half the absolute sum gives the area of a simple polygon. The inspector computes both polygon areas from their vertices. The transformed area should equal `abs(det) × original area`. Crossed edges can make signed contributions cancel. |
| Rank and nullity | The rank of `A` counts its independent output directions: `2` for the plane, `1` for a line, and `0` for a point. The nullity counts the independent directions sent to zero. They add up to `2`, the number of columns of `A`. The full 3 × 3 matrix has a rank one higher because of its bottom row. |
| Inverse | Writing the forward map as `p′ = A·p + t⃗` gives `p = A⁻¹(p′ − t⃗)`. Composing the inverse after the forward map gives the identity. The singularity guard disables inversion when the determinant is too small. |
| Linear system | Each point pair gives `a·x + b·y + tx = x′` and `c·x + d·y + ty = y′`. Both systems share the coefficient rows `[x y 1]`, so reducing `[x y 1 \| x′ y′]` to `[I \| solution]` finds all six entries together. The solution is unique when the three starting points are not on one line. Otherwise the app reports whether no matrix or infinitely many matrices fit. |
| Eigenvalues | The roots of `λ² − (a+d)λ + (ad−bc) = 0` belong to `A`. A real eigenvector satisfies `A·v = λv`, so its line through the origin is invariant under the linear part. A negative `λ` reverses direction and `λ = 0` sends the vector to zero. |

A shear can have a repeated eigenvalue with one independent eigenvector. A scalar matrix has every nonzero direction as an eigenvector, so two independent vectors can represent its eigenspace. A nonreal conjugate pair has no real eigendirection to plot.

## Three worked examples

### Compare transformation order

Choose **Non-Commutativity Demo**. The preset opens the pipeline with the unit square, a 90° rotation, and a translation by `(3, 1)`. Inspect `V2 = (1, 0)` at `t = 1`.

```text
Rotate, then translate      (1, 0) → (0, 1) → (3, 2)
Translate, then rotate      (1, 0) → (4, 1) → (−1, 4)
```

Move the translation above the rotation in **Pipeline** to see the second result. The first composite `T·R` sends the origin to `(3, 1)`. The second composite `R·T` rotates the translation vector and sends the origin to `(−1, 3)`. Both determinants are `1`.

### Project a triangle onto the x-axis

Choose **Singular Projection onto Line**, select **Right Triangle**, and set `t = 1`. The projection has `a = 1` with the other five editable matrix entries equal to `0`. It sends each point `(x, y)` to `(x, 0)`.

| Vertex | Original | Image |
| --- | --- | --- |
| V1 | (0, 0) | (0, 0) |
| V2 | (3, 0) | (3, 0) |
| V3 | (0, 2) | (0, 0) |

The original area is `½ × 3 × 2 = 3` square units. The measured image area is `0`, matching `abs(det) × 3 = 0`. V1 and V3 share an image, so the inverse cannot recover both original points. The horizontal eigendirection has `λ = 1` and the vertical eigendirection has `λ = 0`.

### Find a matrix from three points

Open **Solve** and enter `P1 (0, 0) → (1, 2)`, `P2 (1, 0) → (3, 2)`, and `P3 (0, 1) → (1, 5)`. Each pair becomes one row of the augmented matrix.

```text
⎡0  0  1 │ 1  2⎤  R1 ↔ R2       ⎡1  0  1 │ 3  2⎤  R2 ↔ R3       ⎡1  0  1 │ 3  2⎤  R1 → R1 − R3  ⎡1  0  0 │ 2  0⎤
⎢1  0  1 │ 3  2⎥  ───────────→  ⎢0  0  1 │ 1  2⎥  ───────────→  ⎢0  1  1 │ 1  5⎥  ───────────→  ⎢0  1  0 │ 0  3⎥
⎣0  1  1 │ 1  5⎦                ⎣0  1  1 │ 1  5⎦                ⎣0  0  1 │ 1  2⎦  R2 → R2 − R3  ⎣0  0  1 │ 1  2⎦
```

In class notation the four operations are `E₁₂`, `E₂₃`, `E₁₃(−1)`, and `E₂₃(−1)`. The fourth column gives `a = 2`, `b = 0`, `tx = 1` and the fifth gives `c = 0`, `d = 3`, `ty = 2`, so `x′ = 2x + 1` and `y′ = 3y + 2`. The app uses the largest available entry as each pivot, which limits rounding error and can swap rows even when the current pivot is not zero.

## Run the tests

Open a terminal in the folder containing `index.html` and run

```sh
node tests/linearAlgebra.test.js
node tests/game.test.js
```

The first suite checks each elementary transformation, matrix and vector products, application order, determinant, rank, inverse recovery, singularity thresholds, shoelace area and its scaling ratio, eigenvalues and eigendirections, interpolation, row reduction, solving for a matrix from three points, and invalid inputs. The second plays every order, tries all shorter sequences of cards to confirm that the stated fewest moves is right, and checks hints, stars, and the numbers in the explanations. A failed assertion exits with a nonzero status.

## Source files

| File | Responsibility |
| --- | --- |
| `index.html` | Semantic lab layout, accessible controls, and local script loading. |
| `styles.css` | Warm light and dark themes, numeric typography, and responsive panels. |
| `js/linearAlgebra.js` | Matrix operations, shoelace area, inverse, eigenanalysis, Gauss–Jordan elimination, and interpolation from scratch. |
| `js/shapes.js` | Ordered preset vertices and custom polygon editing helpers. |
| `js/renderer.js` | High-DPI canvas, coordinate conversion, grid and polygon layers, draggable points, and label placement. |
| `js/solver.js` | Solve tab inputs, the row reduction stepper, and the explanation of each row operation. |
| `js/game.js` | Play tab cards and orders, the search for the fewest moves, stars, and the matrix product. |
| `js/guide.js` | Welcome card, definitions of terms, and the note for each example. |
| `js/app.js` | Control state, pipeline, animation, inspector, and export actions. |
| `tests/` | Node assertions for the math and the game rules, using the same files as the browser. |
| `docs/` | Project documentation as a PDF, the HTML page it is printed from, and its screenshots. |

The browser scripts share the `ShapeLab` namespace. Codex assisted with implementing the application and writing its tests and this guide. Claude Code assisted with the Solve and Play tabs, draggable points, the row reduction stepper, the beginner help, the layout and label updates, the project documentation, and the related tests and guide sections.
