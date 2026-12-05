// Mechanical gates — deterministic structural checks (Stage 0 of the funnel)
export { runMechanicalGates } from './mechanical-gates';
export type {
  MechanicalGateInput,
  MechanicalGateResult,
  MechanicalGateFailure,
  MechanicalGateFailureCode,
} from './mechanical-gates';

// Option label normalization
export { stripOptionLabel } from './option-label';

// Qualification decision — Stages 0–2 combined into one outcome per question
export { decideQualification, isSameOutcome, PUBLICATION_STATUSES } from './qualification-decision';
export type {
  PublicationStatus,
  FactCheckStatus,
  RejectionReason,
  ReviewSignals,
  QualificationOutcome,
  QualificationDecision,
} from './qualification-decision';
