import type { ZCLCommandFrameDirection } from '@thingmate/zigbee';
import type { Decoder } from '@xstd/codec';

import type { ZCLCommandFrameFields } from '../z-c-l-command-frame-fields.ts';

/**
 * Decodes a ZCL command frame from its wire format (ZCL specification
 * §2.4.8): frame control, transaction sequence number, command identifier,
 * and payload. A manufacturer-specific frame control is tolerated: its 2-byte
 * manufacturer code is skipped, but it cannot be reported (the command frame
 * fields carry no manufacturer code).
 * @param decoder - The decoder to read from.
 * @returns The decoded fields.
 * @throws When the bytes are too short to contain a complete frame header, or
 * the manufacturer code of a manufacturer-specific frame is missing.
 */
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
