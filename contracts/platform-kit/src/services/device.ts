// `platform.device` (0389): the device's power and network, as its system says them. A file for each point since 0792 R7; the kit's entry gives them all.

/**
 * What the device says of its power and its network (0389), each fact only where it tells it (a browser tells little),
 * never guessed.
 */
export interface DeviceFacts {
  /** The system asked every app to save battery: Low Power Mode, battery saver, a power-saver profile. */
  lowPower?: boolean;
  /** Running on its battery. Said, never counted: a laptop on battery is how a laptop is used (0389, *Decided* 2). */
  onBattery?: boolean;
  /** The network costs: cellular, a phone's hotspot, a metered connection. */
  expensive?: boolean;
  /** The person asked every app to save data: Low Data Mode, Data Saver. */
  constrained?: boolean;
  /** A network at all. */
  online?: boolean;
}

/**
 * The device's power and network as its system says them (0389): the facts the core makes its budget from (save
 * battery, save data). What is paced reads the budget, not these; a component that shows them may read them.
 */
export interface DeviceService {
  /** The facts as last told: none yet where the device has not said (just started). */
  facts(): DeviceFacts;
  /** Told each time they change. Returns how to stop. */
  onChange(fn: (facts: DeviceFacts) => void): () => void;
}
