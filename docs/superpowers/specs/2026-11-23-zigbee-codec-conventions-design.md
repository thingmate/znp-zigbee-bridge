# Design: Align the zigbee bridge layer with @thingmate/zigbee conventions

Date: 2026-11-23
Status: approved

## Intent and why

The bridge layer (`src/zigbee/**`) predates the conventions now settled in
`@thingmate/zigbee` and `@thingmate/tasmota-zigbee-bridge`: its two ZCL
command-frame codecs sit in separate top-level folders, take raw `Uint8Array`
instead of `@xstd/codec`'s `Decoder`/`Encoder`, and spell the acronym as
`zcl`/`Zcl` where the references spell `z-c-l`/`ZCL`. The coordinator class
sits in a subfolder where the bridge reference (`tasmota-zigbee-bridge`) puts
it at its source root. This change aligns the layer with both references
without touching behavior.

## Goals

- Codec management identical to `@thingmate/zigbee`: one concept folder, the
  described type in its own file, a `codec/` subfolder with `decode-…`/`encode-…`
  files and colocated tests, `Decoder`/`Encoder` signatures.
- Naming identical to `@thingmate/zigbee`: `z-c-l-…` file names, `ZCL…` type
  names, `decodeZCL…`/`encodeZCL…` function names.
- Layout of `src/zigbee/` mirroring `tasmota-zigbee-bridge`'s `src/`: the
  coordinator class at the layer root, ability bridges under `abilities/`.
- The mirror path (`zcl/command-frame/`) makes a future upstream move of the
  codecs into `@thingmate/zigbee` (which has no §2.4.8 codec yet) a mechanical
  `git mv`.

## Non-goals

- No behavior change: same decoded fields, same tolerance of the
  manufacturer-specific bit, same wire bytes on encode.
- No change outside `src/zigbee/**` except mechanical import updates (README,
  probes) and the `@xstd/codec` dependency addition.
- `observable-from-listener-source` stays where it is (generic utility, out of
  scope; candidate for extraction into `@xstd` someday).
- No upstreaming of the codecs to `@thingmate/zigbee` yet.

## Approaches

- **Codec placement.** A (picked): mirror folder `src/zigbee/zcl/command-frame/`,
  byte-for-byte the path of `@thingmate/zigbee`'s concept folder. B (rejected):
  tasmota-style `abilities/frame/helpers/` colocation — closer to the only
  consumer, but it loses the portability property and mixes wire codecs with
  the bridge's conversion helpers.
- **Coordinator placement.** A (picked): `src/zigbee/znp-zigbee-coordinator.ts`,
  so the layer root mirrors tasmota's `src/` root and the published import path
  shortens. B (rejected): keep `znp-zigbee-coordinator/` (AGENTS.md's
  one-folder-per-file rule) — compliant, but the reference bridge demonstrably
  places its main class at the source root, and the owner chose to follow it.

## Layout

```
src/zigbee/
  znp-zigbee-coordinator.ts (+ .test.ts)          ← moved up from znp-zigbee-coordinator/
  zcl/command-frame/
    z-c-l-command-frame-fields.ts                 ← ZCLCommandFrameFields (extracted from the decode file)
    codec/
      decode-z-c-l-command-frame.ts (+ .test.ts)  ← decodeZCLCommandFrame(decoder): ZCLCommandFrameFields
      encode-z-c-l-command-frame.ts (+ .test.ts)  ← encodeZCLCommandFrame(encoder, frame, sequence): void
  abilities/
    config/znp-zigbee-coordinator-config-bridge.ts (+ .test.ts)   (untouched)
    frame/znp-zigbee-command-frame-bridge.ts (+ .test.ts)         (call sites follow the new signatures)
  observable-from-listener-source/                (untouched)
```

## Changes

1. Add `@xstd/codec` as a direct dependency (transitive today via
   `@thingmate/zigbee`).
2. Move and rename the codecs (tree above); retype them on `Decoder`/`Encoder`.
   `encode` keeps taking the full `ZCLCommandFrame` (routing fields ignored and
   documented as not part of the wire format): on send, the wire-format input is
   the frame itself, while `decode` returns `ZCLCommandFrameFields` — a
   pre-existing and honest asymmetry, since on receive the routing fields come
   from the AF incoming-message envelope, not from the wire format.
3. Move the coordinator to the layer root; update its internal imports and the
   four probes plus the README import path.
4. Adapt the frame bridge call sites: `Decoder.decode(bytes,
   decodeZCLCommandFrame)` on receive; `new Encoder()` +
   `encodeZCLCommandFrame(encoder, command, sequence)` + `encoder.toUint8Array()`
   on send.

## Constraints

- This repository's test style (`describe`/`it`, no trailing punctuation) is
  kept; only the codec invocation style follows `@thingmate/zigbee`'s tests
  (`Decoder.decode(bytes, fn)` / `new Encoder()` + `encoder.toUint8Array()`).
- The AGENTS.md one-folder-per-file rule is bent at the layer root on purpose
  (tasmota does the same at its `src/` root); everywhere else the tree keeps
  one file per folder.

## Left to the builder

- Exact error wording of the reworked decode: truncated headers now surface
  through `Decoder` underflow errors; the explicit manufacturer-code check and
  its message stay.
- Doc comment rewording during the moves.
- `yarn fb:check` and `yarn fb:test` green at every step.
