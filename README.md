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
