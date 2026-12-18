/**
 * Centralized dropdown option lists for structured compliance fields.
 * Keeps categories, sectors, criticalities, cadences, and frameworks consistent
 * across all forms and reporting modules.
 */

export const VENDOR_CATEGORY_OPTIONS = [
  "Cloud Infrastructure / IaaS",
  "SaaS / Business Application",
  "Managed Security / MSSP",
  "Identity & Access (IAM)",
  "Payments & Financial Services",
  "Data, Analytics & AI",
  "Telecom & Network Provider",
  "Software Development / DevOps",
  "HR, Payroll & Recruiting",
  "Legal, Audit & Advisory",
  "Hardware & Physical Security",
  "Logistics & Supply Chain",
  "Other",
] as const;

export const CRITICALITY_OPTIONS = [
  "Critical",
  "High",
  "Medium",
  "Low",
] as const;

export const ASSET_CLASSIFICATION_OPTIONS = [
  "Public",
  "Internal",
  "Confidential",
  "Restricted / Regulated (PII / PHI / PCI)",
  "Customer Data",
  "Production Infrastructure",
  "Source Code & IP",
  "AI Model & Training Data",
  "Identity & Secrets",
  "Other",
] as const;

export const THREAT_CATEGORY_OPTIONS = [
  "Cyber / Ransomware & Malware",
  "Data Breach / Exfiltration",
  "Unauthorized Access / Insider Threat",
  "Supply Chain / Third-Party Compromise",
  "Availability / DDoS / Service Outage",
  "Cloud & Infrastructure Misconfiguration",
  "Regulatory & Compliance Non-Conformance",
  "AI / Model Manipulation & Data Poisoning",
  "Social Engineering / Phishing",
  "Physical & Environmental",
  "Other",
] as const;

export const NIS2_SECTOR_OPTIONS = [
  "Energy",
  "Transport",
  "Banking",
  "Financial Market Infrastructures",
  "Health",
  "Drinking Water",
  "Waste Water",
  "Digital Infrastructure",
  "ICT Service Management (B2B)",
  "Public Administration",
  "Space",
  "Postal & Courier Services",
  "Waste Management",
  "Chemicals",
  "Food Production & Distribution",
  "Manufacturing",
  "Digital Providers",
  "Research",
  "Other",
] as const;

export const MONITORING_CADENCE_OPTIONS = [
  "Continuous / Real-time",
  "Weekly",
  "Monthly",
  "Quarterly",
  "Semi-Annual",
  "Annual",
] as const;

export const COMPLIANCE_FRAMEWORK_OPTIONS = [
  "ISO 27001",
  "SOC 2 Type II",
  "NIS2",
  "DORA",
  "GDPR",
  "EU AI Act",
  "ISO 42001",
  "HIPAA",
  "PCI DSS",
  "NIST SP 800-53",
  "NIST SP 800-171 / CMMC",
  "FedRAMP",
  "ISO 22301",
  "Other",
] as const;

export const NIST_CONTROL_FAMILY_OPTIONS = [
  "Access Control (AC)",
  "Awareness and Training (AT)",
  "Audit and Accountability (AU)",
  "Assessment, Authorization, and Monitoring (CA)",
  "Configuration Management (CM)",
  "Contingency Planning (CP)",
  "Identification and Authentication (IA)",
  "Incident Response (IR)",
  "Maintenance (MA)",
  "Media Protection (MP)",
  "Physical and Environmental Protection (PE)",
  "Planning (PL)",
  "Risk Assessment (RA)",
  "System and Services Acquisition (SA)",
  "System and Communications Protection (SC)",
  "System and Information Integrity (SI)",
  "Supply Chain Risk Management (SR)",
  "Custom",
] as const;

export const DEPARTMENT_OPTIONS = [
  "Information Security (CISO)",
  "Engineering",
  "IT Operations",
  "Legal & Compliance",
  "Privacy & Data Protection (DPO)",
  "Risk Management",
  "Finance & Accounting",
  "Human Resources",
  "Procurement & Vendor Management",
  "Product Management",
  "Operations",
  "Customer Support",
  "Sales & Marketing",
  "Executive / Management Board",
] as const;

export const ENVIRONMENT_LOCATION_OPTIONS = [
  "Production Cloud — AWS (EU)",
  "Production Cloud — AWS (US)",
  "Production Cloud — Azure (EU)",
  "Production Cloud — GCP (EU)",
  "EU Sovereign Cloud",
  "Hybrid / Multi-Cloud",
  "On-Premises Data Center",
  "Corporate HQ / Main Office",
  "Regional Branch Office",
  "Staging / Pre-Production",
  "Development / Sandbox",
  "Remote / Endpoint Fleet",
] as const;

export const COMMON_VENDOR_OPTIONS = [
  "Amazon Web Services (AWS)",
  "Microsoft",
  "Google Cloud",
  "Cloudflare",
  "Okta",
  "GitHub",
  "Atlassian",
  "Salesforce",
  "SAP",
  "Oracle",
  "Cisco",
  "Palo Alto Networks",
  "CrowdStrike",
  "Datadog",
  "Snowflake",
  "Stripe",
  "Slack",
  "Zoom",
  "PostgreSQL",
  "Apache",
  "Linux Foundation",
  "Other / Internal",
] as const;
