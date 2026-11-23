# Zigbee codec conventions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Align `src/zigbee/**` with the codec, structure, and naming conventions of `@thingmate/zigbee` and `@thingmate/tasmota-zigbee-bridge`, with no behavior change.

**Architecture:** Rehome the two ZCL command-frame codecs into a mirrored `zcl/command-frame/` concept folder (type file + `codec/` subfolder), retype them on `@xstd/codec`'s `Decoder`/`Encoder`, rename everything to the `z-c-l`/`ZCL` convention, and move the coordinator class to the layer root so `src/zigbee/` mirrors `tasmota-zigbee-bridge`'s `src/`.

**Tech Stack:** TypeScript (ESM, relative `.ts` imports), vitest, `@xstd/codec` (new direct dependency), yarn 4.

**Spec:** `docs/superpowers/specs/2026-11-23-zigbee-codec-conventions-design.md`

## Global Constraints

- English content everywhere; dash-cased file/folder names; named exports only; no barrel files; tests colocated with their source.
- No behavior change: same decoded fields, same wire bytes, same tolerance of the manufacturer-specific bit.
- Test style of this repository: `describe`/`it`, no trailing punctuation, vitest.
- Every task ends with `yarn fb:format` then `yarn fb:check` (types + format) and `yarn fb:test` green.
- Scope: `src/zigbee/**` plus mechanical followers — `package.json` (dependency), `probes/*.ts` and `README.md` (import paths), `yarn.lock`.

## Review Focus

- Manufacturer-specific frame with a truncated 2-byte manufacturer code (e.g. `[0x14, 0xc1]`) must throw the explicit "ZCL command frame too short: missing manufacturer code" error, not a `Decoder` underflow — pinned by the decode test "throws when the manufacturer code is truncated" (Task 1).
- Transaction sequence wrapping: `0x1ff` must encode as `0xff` (single byte) — pinned by the encode test "wraps the transaction sequence number to a single byte" (Task 2).
- A full `ZCLCommandFrame` (routing fields included) must remain the accepted encode input — pinned by the encode test "encodes a cluster-specific client-to-server command" building a `ZCLCommandFrame`-typed variable (Task 2).
- Truncated frame headers (`[0x10, 0x5a]`) must still throw through `Decoder` underflow — pinned by the decode test "throws when the frame header is truncated" (Task 1).
- The README published import path must match the new coordinator location — pinned by the grep step in Task 3.

---

### Task 0: Commit the design and plan documents

**Files:**
- Commit: `docs/superpowers/specs/2026-11-23-zigbee-codec-conventions-design.md`, `docs/superpowers/plans/2026-11-23-zigbee-codec-conventions.md`

- [ ] **Step 1: Commit both documents**

```bash
git add docs/superpowers/specs/2026-11-23-zigbee-codec-conventions-design.md docs/superpowers/plans/2026-11-23-zigbee-codec-conventions.md
git commit -m "docs: add the zigbee codec conventions design and plan"
```

### Task 1: Decode codec on `Decoder`

**Files:**
- Create: `src/zigbee/zcl/command-frame/z-c-l-command-frame-fields.ts`
- Create: `src/zigbee/zcl/command-frame/codec/decode-z-c-l-command-frame.ts`
- Test: `src/zigbee/zcl/command-frame/codec/decode-z-c-l-command-frame.test.ts`
- Modify: `package.json` (dependencies) — add `"@xstd/codec": "^0.7.1"` between `@xstd/async-function` and `@xstd/listener-resource`, then `yarn install`
- Modify: `src/zigbee/abilities/frame/znp-zigbee-command-frame-bridge.ts` — decode call site
- Delete: `src/zigbee/decode-zcl-command-frame/decode-zcl-command-frame.ts` and `.test.ts`

**Interfaces:**
- Produces: `ZCLCommandFrameFields` — `{ readonly clusterSpecific: boolean; readonly direction: ZCLCommandFrameDirection; readonly sequence: number; readonly command: number; readonly payload: Uint8Array }` (`ZCLCommandFrameDirection` imported from `@thingmate/zigbee`).
- Produces: `decodeZCLCommandFrame(decoder: Decoder): ZCLCommandFrameFields` — later tasks and the frame bridge call this.
- Consumes: nothing new.

- [ ] **Step 1: Add the `@xstd/codec` dependency**

Edit `package.json` dependencies as above, run `yarn install`.

- [ ] **Step 2: Write the type file and the failing test**

`src/zigbee/zcl/command-frame/z-c-l-command-frame-fields.ts`: move the `ZclCommandFrameFields` interface from `src/zigbee/decode-zcl-command-frame/decode-zcl-command-frame.ts` unchanged, renamed `ZCLCommandFrameFields`.

`src/zigbee/zcl/command-frame/codec/decode-z-c-l-command-frame.test.ts` — same five cases and exact values as the old test, invocation through `Decoder.decode`:

```ts
import { Decoder } from '@xstd/codec';
import { describe, expect, it } from 'vitest';

import { decodeZCLCommandFrame } from './decode-z-c-l-command-frame.ts';

describe('decodeZCLCommandFrame', () => {
  it('decodes a cluster-specific server-to-client command with a payload', () => {
    // Report Attributes (0x0a) from the On/Off cluster: attribute 0x0000, boolean 0x01.
    expect(
      Decoder.decode(
        Uint8Array.from([0x19, 0x21, 0x0a, 0x00, 0x00, 0x10, 0x01]),
        decodeZCLCommandFrame,
      ),
    ).toEqual({
      clusterSpecific: true,
      direction: 'server-to-client',
      sequence: 0x21,
      command: 0x0a,
      payload: Uint8Array.from([0x00, 0x00, 0x10, 0x01]),
    });
  });

  it('decodes a profile-wide client-to-server command without a payload', () => {
    expect(
      Decoder.decode(Uint8Array.from([0x10, 0x5a, 0x00]), decodeZCLCommandFrame),
    ).toEqual({
      clusterSpecific: false,
      direction: 'client-to-server',
      sequence: 0x5a,
      command: 0x00,
      payload: new Uint8Array(0),
    });
  });

  it('skips a manufacturer code but keeps decoding', () => {
    expect(
      Decoder.decode(Uint8Array.from([0x15, 0xc1, 0xc2, 0x5a, 0x02]), decodeZCLCommandFrame),
    ).toEqual({
      clusterSpecific: true,
      direction: 'client-to-server',
      sequence: 0x5a,
      command: 0x02,
      payload: new Uint8Array(0),
    });
  });

  it('throws when the frame header is truncated', () => {
    expect(() => Decoder.decode(Uint8Array.from([0x10, 0x5a]), decodeZCLCommandFrame)).toThrow();
  });

  it('throws when the manufacturer code is truncated', () => {
    expect(() => Decoder.decode(Uint8Array.from([0x14, 0xc1]), decodeZCLCommandFrame)).toThrow(
      'ZCL command frame too short: missing manufacturer code',
    );
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `yarn vitest run src/zigbee/zcl/command-frame`
Expected: FAIL — cannot resolve `./decode-z-c-l-command-frame.ts`.

- [ ] **Step 4: Implement `decodeZCLCommandFrame`**

Same wire logic as the old function, expressed through sequential `Decoder` reads; the explicit manufacturer-code check keeps its message, the other truncations surface through `Decoder` underflow:

```ts
import type { Decoder } from '@xstd/codec';
import type { ZCLCommandFrameDirection } from '@thingmate/zigbee';

import type { ZCLCommandFrameFields } from '../z-c-l-command-frame-fields.ts';

export function decodeZCLCommandFrame(decoder: Decoder): ZCLCommandFrameFields {
  const frameControl: number = decoder.uint8();
  if ((frameControl & 0x04) !== 0) {
    if (decoder.remaining < 2) {
      throw new Error('ZCL command frame too short: missing manufacturer code');
    }
    decoder.bytes(2); // manufacturer code is skipped, not reported
  }
  const direction: ZCLCommandFrameDirection =
    (frameControl & 0x08) === 0 ? 'client-to-server' : 'server-to-client';
  return {
    clusterSpecific: (frameControl & 0x01) !== 0,
    direction,
    sequence: decoder.uint8(),
    command: decoder.uint8(),
    payload: decoder.bytes(decoder.remaining),
  };
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `yarn vitest run src/zigbee/zcl/command-frame`
Expected: PASS (5 tests).

- [ ] **Step 6: Rewire the frame bridge, delete the old codec**

In `src/zigbee/abilities/frame/znp-zigbee-command-frame-bridge.ts`:
- replace the `decodeZclCommandFrame` import with `import { Decoder } from '@xstd/codec';` and `import { decodeZCLCommandFrame } from '../../zcl/command-frame/codec/decode-z-c-l-command-frame.ts';` plus `import type { ZCLCommandFrameFields } from '../../zcl/command-frame/z-c-l-command-frame-fields.ts';`
- in the `observe` body, replace the decode block with:

```ts
const fields: ZCLCommandFrameFields = Decoder.decode(
  frame.payload.subarray(17, 17 + dataLength),
  decodeZCLCommandFrame,
);
```

Then `git rm -r src/zigbee/decode-zcl-command-frame`.

- [ ] **Step 7: Verify the whole project**

Run: `yarn fb:format && yarn fb:check && yarn fb:test`
Expected: format applied, typecheck + format check + full test suite PASS (the bridge test exercises the new decode through the `MockZnpDevice` wire).

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "refactor(zigbee): decode the ZCL command frame through @xstd/codec"
```

### Task 2: Encode codec on `Encoder`

**Files:**
- Create: `src/zigbee/zcl/command-frame/codec/encode-z-c-l-command-frame.ts`
- Test: `src/zigbee/zcl/command-frame/codec/encode-z-c-l-command-frame.test.ts`
- Modify: `src/zigbee/abilities/frame/znp-zigbee-command-frame-bridge.ts` — encode call site
- Delete: `src/zigbee/encode-zcl-command-frame/encode-zcl-command-frame.ts` and `.test.ts`

**Interfaces:**
- Consumes: nothing new (`ZCLCommandFrame` comes from `@thingmate/zigbee`; the bridge's `ZCLCommandFrameFields` import was settled in Task 1).
- Produces: `encodeZCLCommandFrame(encoder: Encoder, frame: ZCLCommandFrame, sequence: number): void` — `ZCLCommandFrame` imported from `@thingmate/zigbee`.

- [ ] **Step 1: Write the failing test**

`src/zigbee/zcl/command-frame/codec/encode-z-c-l-command-frame.test.ts` — same four cases, full-frame inputs, and exact expected bytes as the old test; only the invocation style changes:

```ts
import { Encoder } from '@xstd/codec';
import type { ZCLCommandFrame } from '@thingmate/zigbee';
import { describe, expect, it } from 'vitest';

import { encodeZCLCommandFrame } from './encode-z-c-l-command-frame.ts';

describe('encodeZCLCommandFrame', () => {
  it('encodes a cluster-specific client-to-server command', () => {
    // On/Off cluster (0x0006) `Toggle` (0x02) to endpoint 1.
    const command: ZCLCommandFrame = {
      device: 0x2916,
      endpoint: 1,
      cluster: 0x0006,
      clusterSpecific: true,
      direction: 'client-to-server',
      command: 0x02,
      payload: new Uint8Array(0),
    };
    const encoder: Encoder = new Encoder();
    encodeZCLCommandFrame(encoder, command, 0x5a);
    expect(encoder.toUint8Array()).toEqual(Uint8Array.from([0x11, 0x5a, 0x02]));
  });

  it('encodes a profile-wide client-to-server command with a payload', () => {
    // Read Attributes (0x00) on the On/Off cluster, attribute 0x0000.
    const command: ZCLCommandFrame = {
      device: 0x0001,
      endpoint: 1,
      cluster: 0x0006,
      clusterSpecific: false,
      direction: 'client-to-server',
      command: 0x00,
      payload: Uint8Array.from([0x00, 0x00]),
    };
    const encoder: Encoder = new Encoder();
    encodeZCLCommandFrame(encoder, command, 0x01);
    expect(encoder.toUint8Array()).toEqual(Uint8Array.from([0x10, 0x01, 0x00, 0x00, 0x00]));
  });

  it('encodes a server-to-client command', () => {
    const command: ZCLCommandFrame = {
      device: 0x0001,
      endpoint: 1,
      cluster: 0x0006,
      clusterSpecific: false,
      direction: 'server-to-client',
      command: 0x01,
      payload: Uint8Array.from([0x00]),
    };
    const encoder: Encoder = new Encoder();
    encodeZCLCommandFrame(encoder, command, 0x7f);
    expect(encoder.toUint8Array()).toEqual(Uint8Array.from([0x18, 0x7f, 0x01, 0x00]));
  });

  it('wraps the transaction sequence number to a single byte', () => {
    const command: ZCLCommandFrame = {
      device: 0,
      endpoint: 1,
      cluster: 0,
      clusterSpecific: false,
      direction: 'client-to-server',
      command: 0,
      payload: new Uint8Array(0),
    };
    const encoder: Encoder = new Encoder();
    encodeZCLCommandFrame(encoder, command, 0x1ff);
    expect(encoder.toUint8Array()).toEqual(Uint8Array.from([0x10, 0xff, 0x00]));
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `yarn vitest run src/zigbee/zcl/command-frame`
Expected: FAIL — cannot resolve `./encode-z-c-l-command-frame.ts`.

- [ ] **Step 3: Implement `encodeZCLCommandFrame`**

Same frame-control composition as the old function (manufacturer-specific bit never set, default response disabled); no sequence mask — `Encoder.uint8` truncates modulo 256, which the wrap test pins:

```ts
import type { Encoder } from '@xstd/codec';
import type { ZCLCommandFrame } from '@thingmate/zigbee';

/**
 * Encodes a {@link ZCLCommandFrame} into its wire format (ZCL specification
 * §2.4.8): frame control, transaction sequence number, command identifier, and
 * payload. The manufacturer-specific bit is never set: the frame structure
 * carries no manufacturer code. The routing fields (device, endpoint, cluster)
 * are not part of the wire format and are ignored.
 * @param encoder - The encoder to write into.
 * @param frame - The ZCL command frame to encode.
 * @param sequence - The transaction sequence number to embed (0..255).
 */
export function encodeZCLCommandFrame(
  encoder: Encoder,
  frame: ZCLCommandFrame,
  sequence: number,
): void {
  const frameControl: number =
    (frame.clusterSpecific ? 0x01 : 0x00) |
    (frame.direction === 'server-to-client' ? 0x08 : 0x00) |
    0x10; /* disable default response */
  encoder.uint8(frameControl).uint8(sequence).uint8(frame.command).bytes(frame.payload);
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `yarn vitest run src/zigbee/zcl/command-frame`
Expected: PASS (9 tests: 5 decode + 4 encode).

- [ ] **Step 5: Rewire the frame bridge, delete the old codec**

In `src/zigbee/abilities/frame/znp-zigbee-command-frame-bridge.ts`:
- replace the `encodeZclCommandFrame` import with `import { encodeZCLCommandFrame } from '../../zcl/command-frame/codec/encode-z-c-l-command-frame.ts';`
- in the `send` body, replace the single encode line with:

```ts
const encoder: Encoder = new Encoder();
encodeZCLCommandFrame(encoder, command, this.#nextSequence());
const encoded: Uint8Array = encoder.toUint8Array();
```

Then `git rm -r src/zigbee/encode-zcl-command-frame`.

- [ ] **Step 6: Verify the whole project**

Run: `yarn fb:format && yarn fb:check && yarn fb:test`
Expected: typecheck + format check + full test suite PASS (the bridge test exercises the new encode through the `MockZnpDevice` wire).

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "refactor(zigbee): encode the ZCL command frame through @xstd/codec"
```

### Task 3: Coordinator to the bridge layer root

**Files:**
- Move: `src/zigbee/znp-zigbee-coordinator/znp-zigbee-coordinator.ts` → `src/zigbee/znp-zigbee-coordinator.ts` (same for `.test.ts`)
- Modify: internal imports of both moved files; `probes/smoke.ts`, `probes/ping.ts`, `probes/config-write.ts`, `probes/monitor.ts`; `README.md:47`

**Interfaces:**
- Consumes: unchanged codec and ability modules.
- Produces: the published import path `@thingmate/znp-zigbee-bridge/src/zigbee/znp-zigbee-coordinator.ts` (documented in the README).

- [ ] **Step 1: Move the two files**

```bash
git mv src/zigbee/znp-zigbee-coordinator/znp-zigbee-coordinator.ts src/zigbee/znp-zigbee-coordinator.ts
git mv src/zigbee/znp-zigbee-coordinator/znp-zigbee-coordinator.test.ts src/zigbee/znp-zigbee-coordinator.test.ts
```

- [ ] **Step 2: Fix the imports**

In `src/zigbee/znp-zigbee-coordinator.ts`: `../../znp/…` → `../znp/…` (device, frame, network) and `../abilities/…` → `./abilities/…` (config, frame bridges).
In `src/zigbee/znp-zigbee-coordinator.test.ts`: `../../../fabrique/test/mock-znp-device.ts` → `../../fabrique/test/mock-znp-device.ts` and `../../znp/device/znp-device.ts` → `../znp/device/znp-device.ts`.

- [ ] **Step 3: Update the followers**

In the four probes (`probes/smoke.ts`, `probes/ping.ts`, `probes/config-write.ts`, `probes/monitor.ts`): `../src/zigbee/znp-zigbee-coordinator/znp-zigbee-coordinator.ts` → `../src/zigbee/znp-zigbee-coordinator.ts`.
In `README.md`: the usage import becomes `@thingmate/znp-zigbee-bridge/src/zigbee/znp-zigbee-coordinator.ts`.

- [ ] **Step 4: Verify**

Run: `yarn fb:format && yarn fb:check && yarn fb:test`
Expected: PASS.

Run: `grep -rn "znp-zigbee-coordinator" src probes README.md | grep -v "znp-zigbee-coordinator\.ts"`
Expected: no output — no stale reference to the old folder remains.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "refactor(zigbee): move the coordinator to the bridge layer root"
```
