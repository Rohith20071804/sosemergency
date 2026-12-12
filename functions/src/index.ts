/**
 * Firebase Cloud Functions entry point for PS04 Emergency SOS & Responder Coordination.
 * Modules will be added incrementally across upcoming phases:
 * - Phase 7: Multi-user SOS incident detection & grouping (Firestore trigger + transactions)
 * - Phase 10: Scheduled escalation checks & duplicate-safe notifications
 */

export const FUNCTIONS_MODULE_INFO = {
  service: 'sosemergency-functions',
  simulationMode: true,
} as const;
