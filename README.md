# 2D Linear Algebra Shape Transformer

This offline lab lets you compose affine transformations of a polygon, follow a single vertex through the calculation, and compare the measured area change with the determinant. The canvas and math inspector show the same animation frame.

## Open the lab

Try the live demo at [didila123.github.io/Linear](https://didila123.github.io/Linear/), or open `index.html` locally in a modern desktop browser. Keep `styles.css`, `LOGO.png`, and the `js` folder beside it. The page loads ordinary local scripts and runs without a server, installation, or build step. Node.js is needed only to run the tests.

## Use the workspace

1. Start with the asymmetric house. The initial preview translates it 3 units right and 2 units up. In **Transform**, select an operation and adjust its sliders or enter exact values. The dashed outline shows the original boundary and amber shows the result.
2. Choose **Add to pipeline** to keep the preview as a step. Opening **Pipeline** also keeps the current preview. Add another transformation, edit a saved step, move it up or down, switch it off, or delete it. Edits update the canvas and inspector together.
3. In **Shape**, select a polygon, edit its coordinates, or add and remove vertices. **Click canvas to draw** lets you enter vertices on the plane. Enter them in boundary order. Three vertices are the minimum for a polygon with positive area, and collinear points still enclose zero area.
4. Press **Play** or move the `t` scrubber from `0` to `1` to travel through the enabled steps in order. Rotation sweeps through its angle. Scrub to `1` to inspect the completed composite. For an invertible composite, **Apply inverse (M⁻¹)** appends its inverse and animates the shape back to its original position.
5. Drag to pan, scroll or use **+/−** to zoom, and choose **Recenter view** to return to the starting view. **Layers** controls the warped grid, basis vectors, original outline, vertex labels, and real eigendirections. Use the theme button for a dark presentation view.
6. Select a vertex in **Math inspector** for its substituted arithmetic and coordinates. **Copy math summary** records the current calculation. **Export canvas PNG** saves the current plot for a report. Both capture the frame at the selected `t`.

The **Educational presets** menu includes non-commutativity, horizontal shear, reflection across `y = x`, and singular projection. **Reset all** restores the opening example.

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
| Inverse | Writing the forward map as `p′ = A·p + t⃗` gives `p = A⁻¹(p′ − t⃗)`. Composing the inverse after the forward map gives the identity. The singularity guard disables inversion when the determinant is too small. |
| Eigenvalues | The roots of `λ² − (a+d)λ + (ad−bc) = 0` belong to `A`. A real eigenvector satisfies `A·v = λv`, so its line through the origin is invariant under the linear part. A negative `λ` reverses direction and `λ = 0` sends the vector to zero. |

A shear can have a repeated eigenvalue with one independent eigenvector. A scalar matrix has every nonzero direction as an eigenvector, so two independent vectors can represent its eigenspace. A nonreal conjugate pair has no real eigendirection to plot.

## Two worked examples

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

## Run the tests

Open a terminal in the folder containing `index.html` and run

```sh
node tests/linearAlgebra.test.js
```

The standalone suite checks each elementary transformation, matrix and vector products, application order, determinant, inverse recovery, singularity thresholds, shoelace area and its scaling ratio, eigenvalues and eigendirections, interpolation, and invalid inputs. A failed assertion exits with a nonzero status.

## Source files

| File | Responsibility |
| --- | --- |
| `index.html` | Semantic lab layout, accessible controls, and local script loading. |
| `styles.css` | Warm light and dark themes, numeric typography, and responsive panels. |
| `js/linearAlgebra.js` | Matrix operations, shoelace area, inverse, eigenanalysis, and interpolation from scratch. |
| `js/shapes.js` | Ordered preset vertices and custom polygon editing helpers. |
| `js/renderer.js` | High-DPI canvas, coordinate conversion, grid and polygon layers, and vector drawing. |
| `js/app.js` | Control state, pipeline, animation, inspector, and export actions. |
| `tests/linearAlgebra.test.js` | Node assertions using the same math implementation as the browser. |

The browser scripts share the `ShapeLab` namespace. Codex assisted with implementing the application and writing its tests and this guide.
