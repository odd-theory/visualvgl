# Editor and LVGL export audit

Snapshot: 2026-11-25. Based on source inspection and the linked documentation. Browser interaction and target hardware were not tested. Statements about behavior describe what the code implements, not a guarantee of visual parity.

## Implementation update: local project library

IndexedDB now stores multiple local projects with open, rename, duplicate, and delete actions. The former active record is preserved during migration, and autosave identifies the project explicitly. Storage tests use an in-memory IndexedDB mock; browser persistence and multi-tab concurrency have not been verified.

## Implementation update: linked LVGL fixture

The fixture now verifies the LVGL version, syntax-checks generated code, links against LVGL 9.2.2 sources, and runs a headless host test of frame navigation, bindings, visibility, and callbacks. Device drivers, hardware behavior, rendering parity, and broad fixture coverage remain unverified.

## Implementation update: typed runtime variables

The exporter now emits bool, int32_t, double, and bounded string/enum accessors. String and enum labels update through their setters; invalid defaults and unsupported conditions are blocked before export. Design tokens no longer generate runtime numeric accessors. The simulator evaluates each flow's conditions after earlier flows have run. The fixture syntax-compiles string, enum, numeric and boolean integration against LVGL 9.2.2; linking and hardware behavior remain unverified. Numeric mapping, formatting beyond integer display, and runtime enforcement of variable minimum/maximum values remain open.

## Implementation update: component root resolution

Preview, inspector, export validation, and C generation now resolve component root definitions and instance overrides consistently. Instances can be detached; removing a definition detaches its screen instances first. This does not implement shared propagation of copied child layers, nested instances, variants, or editable component behaviors.

## Implementation update: visibility and controls

Visibility actions now generate LVGL show/hide calls for standalone layers, including layers hidden at startup. Grouped targets remain blocked. Sliders now generate native LVGL sliders, and user changes to bound arcs, sliders, and switches update the generated variable setter. The updated fixture syntax-compiles against the local LVGL 9.2.2 headers with strict warnings; linking, on-device behavior, styling parity, and full simulator parity remain unverified.

## Implementation update: 2026-11-26

The original findings below remain as the historical audit. Since then, unsupported conditions and several unsupported triggers/actions or dangling bindings block export through a structured preflight; the export dialog identifies affected layers. Invalid saved data is preserved with a recovery download. Reordering pages preserves the initial screen, renaming updates legacy navigation, and prototype screen positions can be dragged and saved. Generated numeric arc/label and boolean switch bindings have refresh functions, but the generated C still requires compilation and runtime verification against LVGL. These changes do not complete the audit: composite components, comprehensive visual export diagnostics, full vector editing/export, project management, animation, simulation parity and hardware validation remain open.

## Product boundary

VisuaLGVL should be a local-first design document with editable objects, reusable compositions, explicit behavior, and a compiler that produces an integrable LVGL application. SVG is currently a preview renderer; it is not a faithful LVGL runtime. Unsupported output must be a blocking error or an explicit, deliberate degradation, never a silent change in behavior.

## Findings, ordered by consequence

### P0: Generated behavior can differ from authored behavior

- `src/lib/exporter.ts:102` skips unsupported conditions and continues compiling their actions. A conditional hardware action may therefore become unconditional. Block the entire flow/export when a condition cannot be represented; do not just warn.
- Screen symbols derive from sanitized screen names (`exporter.ts:15`). Names such as `A-B` and `A B` collide in C. Variable names have the same risk. Give every generated symbol a stable unique ID and validate names.
- Legacy button navigation stores a screen name, while newer interactions use screen IDs. Renaming a target can break legacy navigation (`store.ts:32`, `exporter.ts:64`). Migrate legacy references to IDs and make rename independent of links.
- Moving a page changes the first screen, which `visualvgl_init` loads (`exporter.ts:93`). Page order should not silently change the entry point. Store an explicit start-screen ID.
- The generated variable setters update backing values only; they do not refresh widgets. Arc/switch exports explicitly warn that bindings only initialize. Text binding is not emitted as a live label. A preview that updates is not proof of a working exported gauge. Generate object references, typed update functions, and defined initialization/update lifecycles.
- Generated interaction hooks are declared but not implemented in the integration C file. An application must implement used hooks; the compile fixture only syntax-checks and cannot detect unresolved link symbols.

### P0: Storage and correctness

- `persistence.ts` stores only one active project. On validation failure it deletes the saved record. Preserve unreadable data for recovery and provide a visible recovery/export path. Guard against autosave races during initial asynchronous load and reset.
- Schema validation checks IDs and parent cycles but not many semantic constraints: cross references, C symbol collisions, element dimensions, ranges, and behavior compatibility. Validate before mutating and before export; show errors at the affected layer/property.
- The export warning list is assembled piecemeal and is not a complete capability inventory. Establish structured diagnostics with severity, object ID, property, explanation, and remedy. Block semantic loss by default.

### P1: Components and primitives

- The wheel is a monolithic `carousel` element (`SvgArtboard.tsx`, `exporter.ts`); its content is generated during rendering. Its gesture preview is a discrete index update, while export is an initial static layout. The recent conversion creates editable background and text layers but intentionally removes behavior and binding. It is not a composable interactive component.
- Buttons, switches, and sliders likewise render their parts internally. Component instances copy child elements, and their editing/propagation model does not yet support nested instances, variants, state-specific styles, slots, exposed properties, or behavior inheritance. Source changes cannot reliably propagate to all descendants.
- Introduce a document tree with stable node IDs, component definitions and instances, explicit overrides, state machines/behaviors, clipping and layout. Make presets compositions of the same primitives users can edit. Keep native LVGL widgets as optional compiler lowering strategies, not the document model. Define component update, detach, nested override, undo, copy, and migration semantics before replacing existing documents.
- The current group representation uses flat elements with parent IDs and recomputed world-space bounds. Group transforms, nested component children, clipping, hit testing, and stacking need consistent semantics across renderer and compiler before composition can be reliable.

### P1: Vector design and export fidelity

- Pen anchors and handles exist, but insertion/deletion of points, segment selection, independent tangent modes, robust closed fills, boolean operations, vector networks, stroke alignment and a complete keyboard editing model are absent. Path export samples cubic outlines into line segments; closed path and polygon fills are omitted with warnings. Arbitrary SVG path text without nodes is omitted.
- Rectangles, circles, rotation, typography, gradients, opacity, arc state and clipping must be checked property by property: the generator currently warns about several losses, falls back to generic objects for some widgets, and does not have a general intermediate representation. Preview output should not expose a property as exportable unless the selected target and rendering strategy support it.
- Figma documents editing points and paths in a dedicated vector-edit mode; Illustrator describes explicit anchor and tangent editing. Use these as interaction benchmarks, not as a requirement to copy their implementation.

### P1: Prototype and runtime

- The interaction schema lists more triggers than the preview and exporter execute. Prototype graph wires create tap navigation only. Conditions, multiple actions, effects, transitions, gestures, timers, external events, and screen lifecycle need an explicit compatibility matrix. Preview effects returned by the interaction engine are not a device implementation.
- There is no animation document model or timeline, scripted scenarios, hardware event panel, or LVGL runtime renderer. Build one deterministic runtime specification shared by preview and compiler; define timing, state, cancellation and ordering.
- Screen cards are laid out by index in `PrototypeCanvas.tsx`; their positions are not persisted or draggable. The previous turn described this as planned but did not implement it. Page reorder is not spatial frame positioning.

### P1: Workflow and reliability

- The editor has selection, transform gestures, snapping, screen list, inspector and context menus, but those interactions have not been browser-verified in this audit. Test capture/cancel, hit testing, zoom, nested selections, clipping, keyboard focus, undo granularity, repeated input, and save/reopen on actual browsers.
- Name edits, lists, project lifecycle, multiple saved projects, duplication, deletion and recovery need explicit workflows. An active-project-only database is not a project manager.
- `page.tsx` and `SvgArtboard.tsx` combine many responsibilities into large components. Extract commands, document mutations, hit testing, rendering, and inspector sections with tests around user-visible behavior.

### P2: Gauge-specific capabilities

- Provide reusable editable scales, ticks, labels, needles, warning zones, units, value mapping, sweep direction, thresholds, stale-data states, and explicit animation response. These should use general composition and data-binding systems, not hardcoded automotive logic.
- Add display-aware safe areas and checks for text legibility, contrast, minimum touch targets and day/night variants. ISO 15008 addresses legibility and image quality for dynamic in-vehicle visual information; a design tool cannot claim conformance from a visual check alone.
- Provide documented target profiles and resource estimates for fonts, images, buffers and rendering features; measure on the actual display and firmware.

## LVGL capabilities and design implications

- LVGL 9.2's arc has background and indicator parts and an optional touch-adjustable indicator. Its geometry and styling should be modeled separately from a gauge's labels, ticks and behavior. [LVGL arc](https://lvgl.io/docs/open/9.2/widgets/arc)
- LVGL 9.2 includes `lv_scale`, including configurable tick/label sections and needle-oriented examples; investigate it as one lowering option for a composed gauge, subject to supported customization and target configuration. [LVGL scale](https://lvgl.io/docs/open/9.2/widgets/scale)
- LVGL styles specify separate properties and selectors for parts and states. An editor can expose those capabilities without requiring the design document to mirror LVGL's object tree. [LVGL styles](https://lvgl.io/docs/open/9.2/overview/style)
- Do not infer that all LVGL gradients apply to arcs. Validate each property against the pinned LVGL version and selected renderer. Supporting a visual through a custom renderer or raster asset is a separate, explicit export strategy with resource costs.
- [Figma vector editing](https://help.figma.com/hc/en-us/articles/360039957634-Edit-vector-layers), [Figma interactive components](https://help.figma.com/hc/en-us/articles/360061175334-Create-interactive-components-with-variants), and [Illustrator anchor editing](https://helpx.adobe.com/nz/illustrator/desktop/draw-shapes-and-paths/modify-paths/add-or-remove-anchor-points.html) illustrate the depth of node editing, reusable state and interaction inheritance expected in a mature editor.
- [ISO 15008 scope](https://committee.iso.org/standard/62784.html) covers image quality and legibility for dynamic in-vehicle displays; use actual evaluation and the applicable full standard for compliance work.

## Delivery sequence

1. Stop semantic loss: validate cross references and symbols, block unsupported conditions, preserve projects on failed load, separate explicit start screen from order, and build a structured diagnostics panel.
2. Build a typed intermediate representation and runtime binding interface. Compile and link representative exports against pinned LVGL with strict warnings, including negative cases and live updates. Test deterministic output and project round trips.
3. Establish a proper document tree, commands and transaction semantics, editable component definitions/instances/overrides, state and behavior. Migrate existing widgets without losing documents. Implement a composed button and wheel end to end as acceptance slices.
4. Complete vector and canvas operations, then expand gauge primitives and supported LVGL lowering strategies. Show compatibility at the point of editing.
5. Add runtime scenarios, animations, interaction graph, target profiles and measured resource budgets. Validate on the actual ESP32-P4 display.

## Verification status

Existing repository tests exercise selected model, interaction, geometry, store and exporter cases. `scripts/compile-lvgl-fixture.mjs` runs a syntax-only Clang check against a locally supplied LVGL tree; it does not link, run, or establish visual parity. This audit did not run that fixture or inspect the user’s device. A full workflow and browser verification pass remains necessary.
