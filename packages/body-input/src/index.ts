// @bodyarcade/body-input — public surface. Consumers pin the package
// version and check BodySignal.v at runtime; see README for the schema.

export type {
  AxisName, AxisShapingConfig, BodyAxes, BodyEvent, BodyFlap, BodyGait, BodyInputConfig, BodyInputFrame,
  BodyLegs, BodySignal, BodyStroke, BodySwim, BodyTracking, DeepPartial, EventConfig, ExtractionConfig,
  GaitConfig, GaitSource, GaitSourceConfig, LandmarkPoint, StrokeConfig, TrackingState,
} from './types';

export { createBodyInputCore } from './pipeline';
export type { AxisDebug, BodyInputCore } from './pipeline';

export { defaultConfig, mergeConfig, AXIS_NAMES } from './defaults';

export {
  SCHEMA_V, AXIS_KEYS, EVENT_NAMES, FLAP_KEYS, GAIT_KEYS, GAIT_SOURCES, LEGS_KEYS, STROKE_KEYS,
  STROKE_OPTIONAL_KEYS, SWIM_KEYS, SWIM_OPTIONAL_KEYS, TOP_KEYS,
  assertSignalShape, canonicalSignalJSON, canonicalStreamJSON, quantize,
} from './schema';

export {
  DEFAULT_CHANNEL, createBroadcastSink, createBroadcastSource, createInPageChannel,
} from './transport';
export type { BodySignalSink, BodySignalSource, TransportOptions } from './transport';

export {
  createInputRecorder, createSignalRecorder, replayInto, runTape, signalTapeJSON,
} from './tape';
export type { InputTape, SignalTape } from './tape';

export { mountTuner } from './tuner';
export type { TunerDeps } from './tuner';

export { AxisShaper, deadZone, expo } from './stages';
export { HoldToFire, ImpulseDetector } from './events';
export { StrokeDetector } from './stroke';
export { SwimV2, defaultSwimV2, resolveSwimV2 } from './swim';
export type { SwimV2Config, SwimSource } from './swim';
export { LegsDetector, defaultLegs, resolveLegs, foldTuck, FOLD_FULL_DEG } from './legs';
export type { LegsConfig, LegsInput, LegsOutput } from './legs';
export { GaitDetector } from './gait';
export { OneEuro } from './oneEuro';
export type { NeutralState } from './extract';
