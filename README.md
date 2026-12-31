# Tree Studio

[Open Tree Studio](https://eric-schecter.github.io/tree-studio/) · Requires WebGPU.

Generate 31 tree species with textured leaves and blossoms, adjust growth and wind, then export a static or animated GLB.

[![Oak, flowering cherry and ginkgo growing and swaying in the wind, with close-ups of leaves and blossoms](docs/tree-studio.gif)](https://eric-schecter.github.io/tree-studio/)

## Oak growth

<p align="center">
  <img src="docs/oak-growth.gif" alt="An oak grows from a shoot, branches out and fills its canopy with leaves."><br>
  <sub>Seed 38 · 4× growth speed</sub>
</p>

## Local preview

With Node.js 22.12+ installed, run `npm start` from the project root and open [localhost](http://127.0.0.1:8738/). Run `npm test` for tests.

Leaf and petal textures are included. Run `node tools/leaf-textures.mjs` to rebuild them or `npm test -- --all-exports` to check all three GLB modes for every species.

For local online editing, clone the [Nova Editor](https://github.com/Eric-Schecter/nova-editor) `gh-pages` branch into `web/nova-editor`. The Pages workflow includes it automatically.

## Dependencies and credits

- [Nova Render](https://github.com/Eric-Schecter/nova-render) — bundled WebGPU SDK with tree buffer reuse. [Shader notices](web/licenses/).
- [Nova Editor](https://github.com/Eric-Schecter/nova-editor) — optional GLB editor.
- [Kloppenheim 06](https://polyhaven.com/a/kloppenheim_06) — environment lighting by Greg Zaal, Poly Haven (CC0).
- [tree-gen](https://github.com/friggog/tree-gen) — algorithm inspiration.

## Tree generation resources

- [PyHelios parameter guide](https://plantsimulationlab.github.io/PyHelios/WeberPennTreeDoc.html) — see how branch lengths and angles shape the crown.
- [Creation and Rendering of Realistic Trees](https://doi.org/10.1145/218380.218427) — Weber and Penn’s original SIGGRAPH 1995 paper. See Section 4 and the [illustrations hosted by Stanford](https://graphics.stanford.edu/courses/cs348c-95-fall/reader/creation/).
- [Charlie Hewitt’s tree-gen dissertation](https://chewitt.me/Papers/CTH-Dissertation-2017.pdf#page=28) — Section 3.2 covers branches (p. 28) and leaves (p. 36).

Compare [tree-gen’s crown shape function](https://github.com/friggog/tree-gen/blob/master/parametric/gen.py#L965) with Tree Studio’s simplified [branching rules](web/generator.js#L233-L289) and [species parameters](web/profiles.js).
