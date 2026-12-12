# Tree Studio

[Open Tree Studio](https://eric-schecter.github.io/tree-studio/) · Requires WebGPU.

Generate 31 tree species from a seed, adjust growth and wind, then export a static or animated GLB.

## Local preview

Run `node serve-web.mjs` with Node.js 22.12+ and open [localhost](http://127.0.0.1:8738/). Run `node test-web.mjs` for tests.

For local online editing, clone the [Nova Editor](https://github.com/Eric-Schecter/nova-editor) `gh-pages` branch into `web/nova-editor`. The Pages workflow includes it automatically.

## Dependencies and credits

- [Nova Render](https://github.com/Eric-Schecter/nova-render) — bundled WebGPU SDK with tree buffer reuse. [Shader notices](web/licenses/).
- [Nova Editor](https://github.com/Eric-Schecter/nova-editor) — optional GLB editor.
- [Kloppenheim 06](https://polyhaven.com/a/kloppenheim_06) — environment lighting by Greg Zaal, Poly Haven (CC0).
- [tree-gen](https://github.com/friggog/tree-gen) — algorithm inspiration.
