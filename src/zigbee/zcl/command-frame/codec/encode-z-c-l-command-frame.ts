import type { ZCLCommandFrame } from '@thingmate/zigbee';
import type { Encoder } from '@xstd/codec';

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
