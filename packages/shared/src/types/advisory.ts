/** Severity level for advisories. */
export type AdvisorySeverity = "critical" | "high" | "medium" | "low";

/** Type classification for advisories. */
export type AdvisoryType =
  | "vulnerable_skill"
  | "prompt_injection"
  | "tampering_attempt"
  | "cve";

/** Source of the advisory data. */
export type AdvisorySource = "nvd" | "community" | "clawsec";

/** An advisory record as stored/returned by the API. */
export interface Advisory {
  id: string;
  severity: AdvisorySeverity;
  type: AdvisoryType;
  title: string;
  description: string;
  cvssScore: number | null;
  nvdUrl: string | null;
  affectedSkills: string[];
  action: string;
  source: AdvisorySource;
  createdAt: string;
  updatedAt: string;
}

/** Public JSON feed entry format. */
export interface AdvisoryFeedEntry {
  id: string;
  severity: AdvisorySeverity;
  type: AdvisoryType;
  title: string;
  cvss_score: number | null;
  nvd_url: string | null;
  action: string;
}

/** NVD CVE API response item (simplified). */
export interface NvdCveItem {
  cve: {
    id: string;
    descriptions: Array<{ lang: string; value: string }>;
    metrics?: {
      cvssMetricV31?: Array<{
        cvssData: { baseScore: number; baseSeverity: string };
      }>;
    };
  };
}

/** NVD API response wrapper. */
export interface NvdApiResponse {
  vulnerabilities: NvdCveItem[];
  totalResults: number;
}
