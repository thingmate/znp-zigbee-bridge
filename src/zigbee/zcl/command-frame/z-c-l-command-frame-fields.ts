import type { ZCLCommandFrameDirection } from '@thingmate/zigbee';

/**
 * The fields of a decoded ZCL command frame, before being bound to a device,
 * endpoint, and cluster by the transport that received it.
 */
export interface ZCLCommandFrameFields {
  /** Whether the command is cluster-specific (`true`) or profile-wide (`false`). */
  readonly clusterSpecific: boolean;
  /** Direction of the command. */
  readonly direction: ZCLCommandFrameDirection;
  /** Transaction sequence number of the frame. */
  readonly sequence: number;
  /** Command identifier. */
  readonly command: number;
  /** Command payload. */
  readonly payload: Uint8Array;
}
