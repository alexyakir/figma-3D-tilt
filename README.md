![A Figma design tilted in 3D, with every layer standing at its own height](https://alexyakir.com/images/figma-3d-tilt-poster.webp)

# Figma 3D Tilt

A Figma plugin that shows your layer structure in 3D. Select a frame and every layer stands at its own height, so you can see what sits on top of what.

**[Get it on Figma Community](https://www.figma.com/community/plugin/1592501914078287014/figma-3d-tilt)**

## When to use it

- You opened a messy Figma file and want to understand how it is built.
- You are looking for hidden, misplaced or stray layers.
- You want to find wrappers that do nothing, and remove them.
- You want a 3D picture or model of a design, for a presentation or a portfolio.

## What it does

- Shows a selected design as stacked 3D surfaces you can rotate and zoom.
- Selects the layer in Figma when you click it in 3D.
- Finds redundant layers and lets you step through them.
- Exports the 3D view as a PNG image or a GLB model.

It works on files inside Figma. It is not a website or an API.

## For developers

```bash
pnpm install
pnpm dev      # rebuilds the plugin and its UI on every change
pnpm build    # production build
```

In Figma Desktop, choose **Plugins > Development > Import plugin from manifest** and pick `manifest.json`. The architecture is described in [CLAUDE.md](CLAUDE.md).

## More

Made by [Alex Yakir](https://alexyakir.com/), who also makes [Shadow Stack](https://shadowstack.alexyakir.com/), smooth shadows for Figma and CSS.
