# VisuaLGVL

VisuaLGVL is a local-first SVG editor for designing LVGL display interfaces. It uses a versioned Zod project model, Zustand editor state, IndexedDB storage, a browser SVG renderer, and a deterministic LVGL 9.6.0 C exporter. It is an actively developed editor foundation, not a claim of full Figma feature parity or pixel-identical LVGL simulation.

## Run it

```sh
npm install
npm run dev
```

Next.js can be deployed to Vercel. Projects remain in the browser unless exported as portable JSON.

## Implemented workflows

- Create displays with configurable pixel dimensions and circular, rounded, or rectangular shape.
- Add rectangles, ellipses, endpoint-based lines, text, Pen-created Bézier paths, polygons, arcs, buttons, sliders, switches, and groups.
- Select one or multiple layers; drag, resize, rotate, align, group, ungroup, reorder, hide, lock, rename, duplicate, and delete. Keyboard shortcuts are displayed below toolbar icons and include undo/redo, duplicate, copy/paste, delete/backspace, group/ungroup, and tool switching. Right-click the workspace for a canvas context menu.
- Place Pen anchors with clicks, pull tangent handles by dragging, close paths by clicking the first anchor, and finish by tapping the last anchor, pressing Enter/Escape, or double-clicking. Double-click an existing line/path/polygon to edit its nodes directly. Edit Bézier handles and polygon vertices on canvas, double-click a segment to insert a point, select a point and press Delete or Backspace to remove it, switch selected anchors between corner, aligned, and mirrored modes with 1, 2, and 3, and edit SVG path data.
- Zoom and pan the canvas, snap to artboard and peer edges, and use transform handles or drag/scroll number scrubbing in the inspector. Union, subtract, intersect, and exclude work on simple filled sharp rectangles and polygons; hole results are decomposed into editable fill and outline layers; linked behaviors are rejected.
- Style fills, strokes, line angle/curve/weight/dash/caps, opacity, typography size, corner radius, switch states, and button pressed state. Color fields include a color picker and editable hex value.
- Mark a frame as a device screen in its inspector, set a starting frame, and connect layers to destination frames in the Prototype graph or Behavior inspector. Preview supported frame navigation and keep simulation variable/visibility state separate from saved design state. Legacy page navigation is migrated when its destination is unambiguous.
- Define, rename, type, bound, and delete variables; bind them to supported previews and adjust values in simulation mode. A numeric binding can rotate a line around its start point to make a needle, with optional range mapping.
- Keep multiple local projects in IndexedDB; open, rename, duplicate, and delete them from the project library. Existing single-project data is migrated without deleting the original record. Import/export versioned JSON or clear the local database from the toolbar.
- Create a radial gauge scale with a configured range, angles, major and minor ticks, colors, unit, and an optional warning zone. It is a static group of editable layers that can be saved as a component.
- Save selected layers as reusable component definitions, create multi-layer instances, update definitions from instances, and import/export component JSON.
- Export readable LVGL 9.6.0 C, integration hooks, and build notes. Export diagnostics report unsupported behavior and visual properties.

## LVGL export verification

Run `npm test` for the unit and IndexedDB integration suites, `npm run lint` for ESLint, `npm run format:check` for Prettier, and `npm run typecheck` for TypeScript. To run the browser scenarios locally, install Chromium with `npx playwright install chromium`, then run `npm run test:e2e`; the Playwright server starts automatically. CI runs these checks and browser scenarios separately.

`npm install` or `npm ci` installs the local Git hooks for a development checkout. The pre-commit hook checks formatting and lint for staged files without rewriting them; it handles partially staged files. The pre-push hook runs formatting, lint, typecheck, unit tests, integration tests, end-to-end tests, and the production build. Install Playwright Chromium before the first push as described above. Generated-C checks against both pinned LVGL versions run in GitHub Actions; they can also be run locally using the fixture instructions below. CI and production installs do not install Git hooks.

Pull requests run formatting, lint, typecheck, unit, integration, end-to-end, build, and each LVGL version as separate checks. After a pull request is merged into `dev` or `main`, one post-merge job runs the same checks on the resulting commit. Direct pushes do not trigger that job. Configure repository branch protection or rulesets separately if these checks should be required before merging.

With a pinned LVGL 9.6.0 checkout available, run:

```sh
LVGL_ROOT=/path/to/lvgl npm run test:lvgl
```

The fixture syntax-checks generated C using Clang `-std=c99 -Wall -Wextra -Werror`, links it with LVGL 9.6.0 sources, and runs a headless host application. It checks frame navigation, nested-group visibility, mapped arc and slider updates, typed variables, interaction callbacks, directional gesture input, and selected primitive pixels. This does not test the ESP32-P4, display driver, or visual parity. CI runs the same fixture against pinned LVGL 9.6.0 and the 9.2.2 compatibility baseline.

## Known gaps

- Pen paths support editable click anchors and drag-created tangent handles. Arbitrary SVG path text that has no editable nodes is preview-only and omitted by C export with a diagnostic.
- LVGL path export draws cubic outlines as adaptively sampled line segments. Polygon and line strokes use LVGL line widgets. Simple polygon fills, non-circular ellipses, and sampled closed-path fills use triangulated LVGL draw calls; self-intersecting, degenerate, or overly complex fills are omitted with warnings, and triangle edges can produce visible antialiasing seams. Two-stop opaque horizontal and vertical gradients are exported for rectangles and circular shapes; other gradients, shadows, blend modes, and some alpha/compositing behavior are not exported. Export emits diagnostics where it can identify a loss; it is not a complete SVG-to-LVGL compiler.
- Several registered widgets render in the editor but export as a basic LVGL object with a warning. Export diagnostics and coverage still need to expand for all visual properties, data bindings, and triggers. The fixture covers representative paths, events, navigation, variables, and hardware hooks rather than every schema combination.
- Components support reusable multi-layer definitions, selected exposed properties, and design-time variants. Nested single-layer instances retain their links and overrides; nested multi-layer instances, runtime variant switching, and editable internal layers for all widgets remain incomplete.
- Prototype wires create tap-to-frame navigation between device frames; there is not yet a general-purpose visual node graph for arbitrary trigger/action chains. The interaction editor and simulator cover a subset of the complete trigger/action model. Directional and any-direction swipe, pointer focus, screen-loaded, screen-scoped timer and named hardware-input interactions run in preview and compile to LVGL. Timers repeat at their configured interval and pause outside their screen. Preview uses a distance threshold while LVGL uses the input device gesture configuration, so detection can differ. Timelines, scripted scenarios, and live runtime widget references in generated C remain incomplete.
- The simulator is SVG-based and is not pixel-parity verified against an LVGL renderer.

## Architecture

Next.js routes live in `src/app`; the editor UI is organized under `src/ui/components` by canvas, controls, dialogs, and panels. The `src/application` tree contains hooks, shared types, project schema and layers, feature logic, LVGL compilation, persistence, and editor state. Tests are kept separately under `tests`.

Device-frame export currently requires unrotated frames matching the project display dimensions. Frame borders and opacity are not exported; differing frame/display shapes receive a warning. Generated frame code is linked and exercised in a headless LVGL fixture, but it has not been verified against a physical device or a pixel-identical LVGL simulator.

Display profiles can declare audio output, GPIO output and external hardware input as available, unavailable or unspecified. Export blocks interactions that require explicitly unavailable capabilities and reports the target hooks that must be implemented. Existing projects default to unspecified capabilities.

Numeric-bound arcs, lines and labels can use an inclusive color threshold. The threshold compares the raw runtime input before any display mapping; generated LVGL setters update the color alongside the bound value.

The gauge-scale preset can optionally add an editable needle bound to a numeric variable. Its range maps to the configured scale angles, and it can change color at the warning-zone threshold.

Component instances can expose text, solid fill, stroke, opacity, and visibility from their root or linked child layers. Add properties in the selected instance inspector; edits affect that instance, while unmodified values continue to follow definition updates. Exposed solid fills require the target gradient to be removed.

Component instances can save and apply named design variants containing their exposed property values. These are design-time snapshots; interaction-driven variant switching is not implemented.

The wheel selector supports discrete touch selection, integer-variable binding, value-change interactions, independent selected/other text colors, and stepped scale and opacity falloff in preview and generated LVGL. A bound selection variable can be used in tap interaction conditions to give choices different actions. Its internal layers are not yet individually editable; eased scrolling and custom item content remain incomplete. LVGL scale falloff uses object transforms and should be verified for target memory and rendering support.
