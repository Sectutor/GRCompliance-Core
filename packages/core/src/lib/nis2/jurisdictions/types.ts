/**
 * NIS2 reporting clocks for one legal regime.
 *
 * Country transpositions are data of this shape, passed into
 * `getReportingDeadlines` as `jurisdiction`. Member-state profiles live in
 * this folder and are resolved by `getProfile`. An unknown or not-yet-verified
 * country uses `EU_NIS2_BASELINE_CLOCKS`.
 */

/** Where the early-warning and notification clocks start. */
export type ClockAnchor = "awareness" | "establishment" | "detection";

/**
 * A duration used by a clock rule.
 * `hours` is an exact offset (a 30-day period is `{ hours: 720 }`).
 * `months` is calendar months in UTC, with the day clamped.
 */
export type Offset = { hours: number } | { months: number };

/**
 * One set of NIS2 incident-reporting clocks.
 * `finalAfterHandled` is null when the regime sets no limit after the
 * incident is handled. `intermediate` is null when the on-request report
 * has no fixed offset.
 */
export interface Nis2ClockRules {
  /** Stable id for this rules object. Not a country code. */
  id: string;
  /** Revision of this rules object. */
  version: string;
  /** Legal source. Not used in the arithmetic. */
  source: string;
  anchor: ClockAnchor;
  /** Early warning, measured from `anchor`. */
  earlyWarning: Offset;
  /** Incident notification, measured from `anchor`. */
  notification: Offset;
  /** Notification used when the entity is a trust service provider. */
  notificationTrustService: Offset;
  /** On-request intermediate report. Null means there is no fixed offset. */
  intermediate: Offset | null;
  /** Final report, measured after the notification instant. */
  final: Offset;
  /**
   * Progress report when the incident is still ongoing at the final-report
   * instant. Measured after the notification instant.
   */
  progress: Offset;
  /**
   * Final report after the incident is handled, when the progress branch
   * applies. Null means the regime sets no limit.
   */
  finalAfterHandled: Offset | null;
}

/**
 * Directive (EU) 2022/2555 Article 23(4).
 * These offsets are the clocks `getReportingDeadlines` used before a
 * jurisdiction could be passed: 24h early warning, 72h notification,
 * 24h notification for a trust service provider, no fixed intermediate
 * offset, and one calendar month for the final report, the progress
 * report, and the final report after handling. The anchor is awareness.
 */
export const EU_NIS2_BASELINE_CLOCKS: Nis2ClockRules = {
  id: "eu-nis2-art23",
  version: "2022/2555",
  source: "Directive (EU) 2022/2555 Article 23(4)",
  anchor: "awareness",
  earlyWarning: { hours: 24 },
  notification: { hours: 72 },
  notificationTrustService: { hours: 24 },
  intermediate: null,
  final: { months: 1 },
  progress: { months: 1 },
  finalAfterHandled: { months: 1 },
};
