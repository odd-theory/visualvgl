# VisuaLVGL and NODA face schema

[NODA Core shared architecture](https://github.com/odd-theory/noda-core/blob/dev/docs/architecture/2026-12-shared-foundations.md) establishes `noda-schema` as the authoritative, independently versioned **declarative face format**, separate from `noda-protocol` (Protobuf device communication) and `noda-runtime` (Rust execution engine).

VisuaLVGL remains a general LVGL editor. NODA-specific export/validation should be an optional target/plugin, not a requirement imposed on all LVGL projects. Map editor variables, responsive display profiles, exposed personalization properties, widget capabilities and bindings to the schema where compatible. Preserve ordinary LVGL code generation. Do not couple the editor's authoring model to BLE, WebSocket, or device session semantics. Public NODA face tooling is a later product milestone; this document records the compatibility direction only.
