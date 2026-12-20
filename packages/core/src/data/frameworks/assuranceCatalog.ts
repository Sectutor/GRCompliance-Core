import { eq, and, notInArray } from "drizzle-orm";
import * as schema from "../../schema";
import owaspAsvs5Domains from "./owaspAsvs5Catalog.json";

export interface AssuranceDomain {
    name: string;
    description: string;
    controls: Array<{ id: string; title: string; description: string }>;
}

export interface AssuranceFrameworkSeed {
    shortCode: string;
    name: string;
    version: string;
    type: string;
    description: string;
    domains: AssuranceDomain[];
}

export const ASSURANCE_CATALOGS: Record<string, AssuranceFrameworkSeed> = {
    scvs: {
        shortCode: "SCVS",
        name: "OWASP Software Component Verification Standard (SCVS)",
        version: "1.0",
        type: "Security / Supply Chain",
        description: "A framework for identifying activities, controls, and best practices to reduce risk in a software supply chain.",
        domains: [
            {
                name: "V1: Inventory Requirements",
                description: "An accurate inventory of all components used in the creation of software is a foundational requirement for further analysis.",
                controls: [
                    { id: "SCVS-1.1", title: "Build Component Inventory", description: "Verify that all direct and transitive components and their versions are known at completion of a build." },
                    { id: "SCVS-1.2", title: "Package Manager Usage", description: "Verify that package managers are used to manage all third-party binary components." },
                    { id: "SCVS-1.3", title: "Machine-Readable Inventory", description: "Verify that an accurate inventory of all third-party components is available in a machine-readable format." },
                    { id: "SCVS-1.4", title: "SBOM Generation", description: "Verify that software bill of materials are generated for publicly or commercially available applications." },
                    { id: "SCVS-1.5", title: "SBOM Requirement", description: "Verify that software bill of materials are required for new procurements." },
                    { id: "SCVS-1.6", title: "SBOM Maintenance", description: "Verify that software bill of materials are continuously maintained and current for all systems." },
                    { id: "SCVS-1.7", title: "Component Identification", description: "Verify that components are uniquely identified in a consistent, machine-readable format." },
                    { id: "SCVS-1.8", title: "Component Type", description: "Verify that the component type is known throughout inventory." },
                    { id: "SCVS-1.9", title: "Component Function", description: "Verify that the component function is known throughout inventory." },
                    { id: "SCVS-1.10", title: "Point of Origin", description: "Verify that point of origin is known for all components." }
                ]
            },
            {
                name: "V2: Software Bill of Materials (SBOM) Requirements",
                description: "Automatically creating accurate Software Bill of Materials (SBOM) in the build pipeline is one indicator of mature development processes.",
                controls: [
                    { id: "SCVS-2.1", title: "SBOM Format", description: "Verify that a structured, machine readable software bill of materials (SBOM) format is present." },
                    { id: "SCVS-2.2", title: "Automated Creation", description: "Verify that SBOM creation is automated and reproducible." },
                    { id: "SCVS-2.3", title: "Unique Identifier", description: "Verify that each SBOM has a unique identifier." },
                    { id: "SCVS-2.4", title: "SBOM Signing", description: "Verify that SBOM has been signed by publisher, supplier, or certifying authority." },
                    { id: "SCVS-2.5", title: "Signature Verification", description: "Verify that SBOM signature verification exists." },
                    { id: "SCVS-2.6", title: "Signature Verification Performance", description: "Verify that SBOM signature verification is performed." },
                    { id: "SCVS-2.7", title: "Timestamping", description: "Verify that SBOM is timestamped." },
                    { id: "SCVS-2.8", title: "Risk Analysis", description: "Verify that SBOM is analyzed for risk." },
                    { id: "SCVS-2.9", title: "Complete Inventory", description: "Verify that SBOM contains a complete and accurate inventory of all components the SBOM describes." },
                    { id: "SCVS-2.10", title: "Test Components", description: "Verify that SBOM contains an accurate inventory of all test components for the asset or application it describes." },
                    { id: "SCVS-2.11", title: "Asset Metadata", description: "Verify that SBOM contains metadata about the asset or software the SBOM describes." },
                    { id: "SCVS-2.12", title: "Native Identifiers", description: "Verify that component identifiers are derived from their native ecosystems (if applicable)." },
                    { id: "SCVS-2.13", title: "Origin Format", description: "Verify that component point of origin is identified in a consistent, machine readable format (e.g. PURL)." },
                    { id: "SCVS-2.14", title: "License Information", description: "Verify that components defined in SBOM have accurate license information." },
                    { id: "SCVS-2.15", title: "SPDX Licenses", description: "Verify that components defined in SBOM have valid SPDX license ID's or expressions (if applicable)." },
                    { id: "SCVS-2.16", title: "Copyright Statements", description: "Verify that components defined in SBOM have valid copyright statements." },
                    { id: "SCVS-2.17", title: "Modification Provenance", description: "Verify that components defined in SBOM which have been modified from the original have detailed provenance and pedigree information." },
                    { id: "SCVS-2.18", title: "File Hashes", description: "Verify that components defined in SBOM have one or more file hashes (SHA-256, SHA-512, etc)." }
                ]
            },
            {
                name: "V3: Build Environment Requirements",
                description: "Hardening the systems involved in the build pipeline and implementing best practices reduces the likelihood of compromise.",
                controls: [
                    { id: "SCVS-3.1", title: "Repeatable Build", description: "Verify that application uses a repeatable build." },
                    { id: "SCVS-3.2", title: "Build Documentation", description: "Verify that documentation exists on how the application is built and instructions for repeating the build." },
                    { id: "SCVS-3.3", title: "CI Pipeline", description: "Verify that application uses a continuous integration build pipeline." },
                    { id: "SCVS-3.4", title: "Build Integrity", description: "Verify that application build pipeline prohibits alteration of build outside of the job performing the build." },
                    { id: "SCVS-3.5", title: "Package Settings Integrity", description: "Verify that application build pipeline prohibits alteration of package management settings." },
                    { id: "SCVS-3.6", title: "Code Execution Limits", description: "Verify that application build pipeline prohibits the execution of arbitrary code outside of the context of a jobs build script." },
                    { id: "SCVS-3.7", title: "Version Control Source", description: "Verify that application build pipeline may only perform builds of source code maintained in version control systems." },
                    { id: "SCVS-3.8", title: "Network Settings Integrity", description: "Verify that application build pipeline prohibits alteration of DNS and network settings during build." },
                    { id: "SCVS-3.9", title: "Trust Store Integrity", description: "Verify that application build pipeline prohibits alteration of certificate trust stores." },
                    { id: "SCVS-3.10", title: "Authentication Enforcement", description: "Verify that application build pipeline enforces authentication and defaults to deny." },
                    { id: "SCVS-3.11", title: "Authorization Enforcement", description: "Verify that application build pipeline enforces authorization and defaults to deny." },
                    { id: "SCVS-3.12", title: "Separation of Concerns", description: "Verify that application build pipeline requires separation of concerns for the modification of system settings." },
                    { id: "SCVS-3.13", title: "System Audit Log", description: "Verify that application build pipeline maintains a verifiable audit log of all system changes." },
                    { id: "SCVS-3.14", title: "Job Audit Log", description: "Verify that application build pipeline maintains a verifiable audit log of all build job changes." },
                    { id: "SCVS-3.15", title: "Maintenance Cadence", description: "Verify that application build pipeline has required maintenance cadence where the entire stack is updated, patched, and re-certified for use." },
                    { id: "SCVS-3.16", title: "Tool Analysis", description: "Verify that compilers, version control clients, development utilities, and software development kits are analyzed and monitored for tampering, trojans, or malicious code." },
                    { id: "SCVS-3.17", title: "Manipulation Awareness", description: "Verify that all build-time manipulations to source or binaries are known and well defined." },
                    { id: "SCVS-3.18", title: "Component Checksums", description: "Verify that checksums of all first-party and third-party components are documented for every build." },
                    { id: "SCVS-3.19", title: "Checksum Delivery", description: "Verify that checksums of all components are accessible and delivered out-of-band whenever those components are packaged or distributed." },
                    { id: "SCVS-3.20", title: "Unused Component ID", description: "Verify that unused direct and transitive components have been identified." },
                    { id: "SCVS-3.21", title: "Unused Component Removal", description: "Verify that unused direct and transitive components have been removed from the application." }
                ]
            },
            {
                name: "V4: Package Management Requirements",
                description: "Implementing best practices for package managers and repositories can dramatically reduce risk of compromise in the software supply chain.",
                controls: [
                    { id: "SCVS-4.1", title: "Repository Retrieval", description: "Verify that binary components are retrieved from a package repository." },
                    { id: "SCVS-4.2", title: "Repository Congruence", description: "Verify that package repository contents are congruent to an authoritative point of origin for open source components." },
                    { id: "SCVS-4.3", title: "Strong Authentication", description: "Verify that package repository requires strong authentication." },
                    { id: "SCVS-4.4", title: "MFA Publishing Support", description: "Verify that package repository supports multi-factor authentication component publishing." },
                    { id: "SCVS-4.5", title: "MFA Publishing Usage", description: "Verify that package repository components have been published with multi-factor authentication." },
                    { id: "SCVS-4.6", title: "Incident Reporting Support", description: "Verify that package repository supports security incident reporting." },
                    { id: "SCVS-4.7", title: "Automated Incident Reporting", description: "Verify that package repository automates security incident reporting." },
                    { id: "SCVS-4.8", title: "Publisher Notification", description: "Verify that package repository notifies publishers of security issues." },
                    { id: "SCVS-4.9", title: "User Notification", description: "Verify that package repository notifies users of security issues." },
                    { id: "SCVS-4.10", title: "Version Correlation", description: "Verify that package repository provides a verifiable way of correlating component versions to specific source codes in version control." },
                    { id: "SCVS-4.11", title: "Update Auditability", description: "Verify that package repository provides auditability when components are updated." },
                    { id: "SCVS-4.12", title: "Code Signing", description: "Verify that package repository requires code signing to publish packages to production repositories." },
                    { id: "SCVS-4.13", title: "Remote Integrity Verification", description: "Verify that package manager verifies the integrity of packages when they are retrieved from remote repository." },
                    { id: "SCVS-4.14", title: "Local Integrity Verification", description: "Verify that package manager verifies the integrity of packages when they are retrieved from file system." },
                    { id: "SCVS-4.15", title: "TLS Enforcement", description: "Verify that package repository enforces use of TLS for all interactions." },
                    { id: "SCVS-4.16", title: "TLS Validation", description: "Verify that package manager validates TLS certificate chain to repository and fails securely when validation fails." },
                    { id: "SCVS-4.17", title: "Static Analysis", description: "Verify that package repository requires and/or performs static code analysis prior to publishing a component and makes results available for others to consume." },
                    { id: "SCVS-4.18", title: "No Execution", description: "Verify that package manager does not execute component code." },
                    { id: "SCVS-4.19", title: "Installation Documentation", description: "Verify that package manager documents package installation in machine-readable form." }
                ]
            },
            {
                name: "V5: Component Analysis Requirements",
                description: "Component Analysis is the process of identifying potential areas of risk from the use of third-party and open-source software components.",
                controls: [
                    { id: "SCVS-5.1", title: "Analysis Tools", description: "Verify that component can be analyzed with linters and/or static analysis tools." },
                    { id: "SCVS-5.2", title: "Pre-use Analysis", description: "Verify that component is analyzed using linters and/or static analysis tools prior to use." },
                    { id: "SCVS-5.3", title: "Upgrade Analysis", description: "Verify that linting and/or static analysis is performed with every upgrade of a component." },
                    { id: "SCVS-5.4", title: "Vulnerability Identification", description: "Verify that an automated process of identifying all publicly disclosed vulnerabilities in third-party and open source components is used." },
                    { id: "SCVS-5.5", title: "Exploitability Identification", description: "Verify that an automated process of identifying confirmed dataflow exploitability is used." },
                    { id: "SCVS-5.6", title: "Version Identification", description: "Verify that an automated process of identifying non-specified component versions is used." },
                    { id: "SCVS-5.7", title: "Outdated Component Identification", description: "Verify that an automated process of identifying out-of-date components is used." },
                    { id: "SCVS-5.8", title: "EOL Identification", description: "Verify that an automated process of identifying end-of-life / end-of-support components is used." },
                    { id: "SCVS-5.9", title: "Type Identification", description: "Verify that an automated process of identifying component type is used." },
                    { id: "SCVS-5.10", title: "Function Identification", description: "Verify that an automated process of identifying component function is used." },
                    { id: "SCVS-5.11", title: "Quantity Identification", description: "Verify that an automated process of identifying component quantity is used." },
                    { id: "SCVS-5.12", title: "License Identification", description: "Verify that an automated process of identifying component license is used." }
                ]
            },
            {
                name: "V6: Pedigree and Provenance Requirements",
                description: "Identify point of origin and chain of custody in order to manage system risk if either point of origin or chain of custody is compromised.",
                controls: [
                    { id: "SCVS-6.1", title: "Verifiable Origin", description: "Verify that point of origin is verifiable for source code and binary components." },
                    { id: "SCVS-6.2", title: "Auditable Chain of Custody", description: "Verify that chain of custody is auditable for source code and binary components." },
                    { id: "SCVS-6.3", title: "Provenance Documentation", description: "Verify that provenance of modified components is known and documented." },
                    { id: "SCVS-6.4", title: "Pedigree Documentation", description: "Verify that pedigree of component modification is documented and verifiable." },
                    { id: "SCVS-6.5", title: "Unique Modification ID", description: "Verify that modified components are uniquely identified and distinct from origin component." },
                    { id: "SCVS-6.6", title: "Modification Analysis", description: "Verify that modified components are analyzed with the same level of precision as unmodified components." },
                    { id: "SCVS-6.7", title: "Unique Risk Analysis", description: "Verify that risk unique to modified components can be analyzed and associated specifically to modified variant." }
                ]
            }
        ]
    },
    openssf: {
        shortCode: "OPENSSF",
        name: "OpenSSF Best Practices Badge (CII)",
        version: "1.0",
        type: "Security / Supply Chain",
        description: "The OpenSSF Best Practices Badge is a set of best practices for Free/Libre and Open Source Software (FLOSS) projects to demonstrate security and quality standards.",
        domains: [
            {
                name: "V1: Basics",
                description: "Fundamental requirements for project transparency, licensing, and documentation.",
                controls: [
                    { id: "OSPS-BAS-01", title: "Project Website", description: "Verify that the project has a website that describes what the software does and how to get it." },
                    { id: "OSPS-BAS-02", title: "Contribution Information", description: "Verify that the project provides clear information on how to contribute and the contribution process." },
                    { id: "OSPS-BAS-03", title: "FLOSS License", description: "Verify that the software is released as FLOSS with an OSI-approved license." },
                    { id: "OSPS-BAS-04", title: "Documentation", description: "Verify that the project provides basic documentation on how to install and use the software." },
                    { id: "OSPS-BAS-05", title: "Secure Sites (HTTPS)", description: "Verify that the project sites (website, repository, download URLs) support HTTPS using TLS." },
                    { id: "OSPS-BAS-06", title: "Discussion Mechanisms", description: "Verify that the project has a mechanism for discussion (mailing list, forum, issue tracker) that is searchable and accessible." }
                ]
            },
            {
                name: "V2: Change Control",
                description: "Requirements for version control, release management, and change tracking.",
                controls: [
                    { id: "OSPS-CC-01", title: "Public Version Control", description: "Verify that the project uses a publicly readable version-controlled source repository (e.g., git)." },
                    { id: "OSPS-CC-02", title: "Unique Versioning", description: "Verify that project results have a unique version identifier for each release." },
                    { id: "OSPS-CC-03", title: "Semantic Versioning", description: "Verify that the project uses a standard version numbering format (e.g., Semantic Versioning or CalVer)." },
                    { id: "OSPS-CC-04", title: "Release Tags", description: "Verify that each release is identified within the version control system (e.g., using git tags)." },
                    { id: "OSPS-CC-05", title: "Release Notes", description: "Verify that release notes are provided for each release, summarizing major changes." },
                    { id: "OSPS-CC-06", title: "Vulnerability Identification", description: "Verify that release notes identify any fixed vulnerabilities." }
                ]
            },
            {
                name: "V3: Reporting",
                description: "Processes for handling bug reports and security vulnerabilities.",
                controls: [
                    { id: "OSPS-REP-01", title: "Bug Reporting Process", description: "Verify that the project provides a process for users to submit bug reports." },
                    { id: "OSPS-REP-02", title: "Issue Tracker", description: "Verify that the project uses an issue tracker to track individual issues." },
                    { id: "OSPS-REP-03", title: "Bug Response", description: "Verify that the project acknowledges a majority of bug reports submitted in the last 2-12 months." },
                    { id: "OSPS-REP-04", title: "Vulnerability Reporting", description: "Verify that the project has a documented process for reporting security vulnerabilities." },
                    { id: "OSPS-REP-05", title: "Private Vulnerability Reporting", description: "Verify that the vulnerability reporting process supports private reports (e.g., via email or encrypted channel)." },
                    { id: "OSPS-REP-06", title: "Vulnerability Response SLA", description: "Verify that the project responds to vulnerability reports within 14 days." }
                ]
            },
            {
                name: "V4: Quality",
                description: "Requirements for build quality, testing, and code health.",
                controls: [
                    { id: "OSPS-QUAL-01", title: "Working Build", description: "Verify that the project can be built using standard tools." },
                    { id: "OSPS-QUAL-02", title: "Automated Test Suite", description: "Verify that the project has an automated test suite." },
                    { id: "OSPS-QUAL-03", title: "New Test Policy", description: "Verify that new features or bug fixes typically include new tests." },
                    { id: "OSPS-QUAL-04", title: "Warning Flags", description: "Verify that compiler/linter warning flags are enabled and addressed." },
                    { id: "OSPS-QUAL-05", title: "Test Invocation", description: "Verify that there is a standard way to run the tests (e.g., 'npm test', 'make test')." }
                ]
            },
            {
                name: "V5: Security",
                description: "Specific security practices including cryptography and memory safety.",
                controls: [
                    { id: "OSPS-SEC-01", title: "Secure Development Knowledge", description: "Verify that at least one primary developer knows how to design secure software." },
                    { id: "OSPS-SEC-02", title: "Good Cryptography", description: "Verify that if the project uses cryptography, it uses standard, publicly vetted algorithms and protocols." },
                    { id: "OSPS-SEC-03", title: "No Leaked Secrets", description: "Verify that the repository does not contain leaked private credentials or secrets." },
                    { id: "OSPS-SEC-04", title: "No Broken Algorithms", description: "Verify that the project avoids using known broken or weak cryptographic algorithms (e.g., MD5, SHA1 for security)." },
                    { id: "OSPS-SEC-05", title: "Secure Delivery", description: "Verify that the software is distributed using secure channels (HTTPS)." }
                ]
            },
            {
                name: "V6: Analysis",
                description: "Use of automated tools to analyze code quality and security.",
                controls: [
                    { id: "OSPS-ANA-01", title: "Static Code Analysis", description: "Verify that the project uses at least one static code analysis tool (linter, SAST) to detect common errors." },
                    { id: "OSPS-ANA-02", title: "Dynamic Analysis", description: "Verify that the project uses dynamic analysis tools (e.g., fuzzing) if appropriate for the language/type." }
                ]
            }
        ]
    },
    masvs: {
        shortCode: "MASVS",
        name: "OWASP MASVS (Mobile Security)",
        version: "2.0",
        type: "Security / Mobile",
        description: "The industry standard for mobile application security requirements.",
        domains: [
            {
                name: "V2: Data Storage and Privacy",
                description: "Requirements for secure handling and storage of data on mobile devices.",
                controls: [
                    { id: "MASVS-STORAGE-1", title: "Sensitive Data Storage", description: "Verify that sensitive data is not stored insecurely on the device." },
                    { id: "MASVS-STORAGE-2", title: "Log Sanitization", description: "Verify that sensitive data is not leaked through system logs." }
                ]
            },
            {
                name: "V3: Cryptography",
                description: "Requirements for secure use of cryptographic functions in mobile apps.",
                controls: [
                    { id: "MASVS-CRYPTO-1", title: "Key Management", description: "Verify that cryptographic keys are managed securely using platform features (Keystore/Keychain)." },
                    { id: "MASVS-CRYPTO-2", title: "Strong Algorithms", description: "Verify that only industry-standard, strong cryptographic algorithms are used." }
                ]
            },
            {
                name: "V4: Authentication and Session Management",
                description: "Requirements for secure authentication and session handling.",
                controls: [
                    { id: "MASVS-AUTH-1", title: "Secure Authentication", description: "Verify that authentication is performed securely and follows best practices." },
                    { id: "MASVS-AUTH-2", title: "Biometric Authentication", description: "Verify that biometric authentication is implemented using platform-recommended APIs." }
                ]
            },
            {
                name: "V5: Network Communication",
                description: "Requirements for securing data in transit.",
                controls: [
                    { id: "MASVS-NETWORK-1", title: "TLS Configuration", description: "Verify that all network communication is performed over a secure, up-to-date TLS connection." },
                    { id: "MASVS-NETWORK-2", title: "Certificate Pinning", description: "Verify that certificate pinning is implemented for high-security applications." }
                ]
            }
        ]
    },
    asvs5: {
        shortCode: "ASVS5",
        name: "OWASP ASVS 5.0.0 (Application Security Verification Standard)",
        version: "5.0.0",
        type: "Security / AppSec",
        description: "Complete official OWASP Application Security Verification Standard v5.0.0 (17 chapters V1–V17, 345 requirements: 70 L1, 253 L2, 345 L3).",
        domains: owaspAsvs5Domains as AssuranceDomain[],
    }
};

/**
 * Idempotently seeds `compliance_frameworks` and `controls` for built-in
 * AppSec / Assurance frameworks (SCVS, OpenSSF, MASVS) when first accessed.
 * Returns the canonical framework name if seeded/matched, else null.
 */
export async function ensureAssuranceFrameworkSeeded(dbConn: any, frameworkId: string): Promise<string | null> {
    const key = frameworkId.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    const seed = ASSURANCE_CATALOGS[key];
    if (!seed) return null;

    // 1. Ensure compliance_frameworks row exists
    const existingFw = await dbConn
        .select({ id: schema.complianceFrameworks.id })
        .from(schema.complianceFrameworks)
        .where(eq(schema.complianceFrameworks.shortCode, seed.shortCode))
        .limit(1);
    if (existingFw.length === 0) {
        await dbConn.insert(schema.complianceFrameworks).values({
            name: seed.name,
            shortCode: seed.shortCode,
            version: seed.version,
            description: seed.description,
            type: seed.type,
        });
    }

    // 2. Ensure all catalog controls exist in `controls` (and refresh level-tagged descriptions)
    const existingControls = await dbConn
        .select({ id: schema.controls.id, controlId: schema.controls.controlId, description: schema.controls.description })
        .from(schema.controls)
        .where(eq(schema.controls.framework, seed.name));
    const existingByCode = new Map<string, { id: number; description: string | null }>(
        existingControls.map((c: { id: number; controlId: string; description: string | null }) => [c.controlId, { id: c.id, description: c.description }])
    );

    const toInsert = seed.domains.flatMap((domain) =>
        domain.controls
            .filter((c) => !existingByCode.has(c.id))
            .map((c) => ({
                controlId: c.id,
                name: c.title,
                description: c.description,
                framework: seed.name,
                category: domain.name,
                implementationGuidance: `Verify and document implementation of ${c.title} (${seed.shortCode} v${seed.version}).`,
                status: "active" as const,
                version: 1,
            }))
    );

    if (toInsert.length > 0) {
        for (let i = 0; i < toInsert.length; i += 40) {
            await dbConn.insert(schema.controls).values(toInsert.slice(i, i + 40));
        }
    }

    // For ASVS 5.0.0 full dataset, prune any old 2-segment preview placeholder IDs (e.g., ASVS5-V1.1) so only the 345 official 3-segment IDs remain
    if (key === "asvs5") {
        const canonicalIds = seed.domains.flatMap((d) => d.controls.map((c) => c.id));
        if (canonicalIds.length > 0) {
            const obsolete = await dbConn
                .select({ id: schema.controls.id })
                .from(schema.controls)
                .where(and(eq(schema.controls.framework, seed.name), notInArray(schema.controls.controlId, canonicalIds)));
            for (const row of obsolete) {
                await dbConn.delete(schema.clientControls).where(eq(schema.clientControls.controlId, row.id));
                await dbConn.delete(schema.controls).where(eq(schema.controls.id, row.id));
            }
        }
    }

    for (const domain of seed.domains) {
        for (const c of domain.controls) {
            const prev = existingByCode.get(c.id);
            if (prev && prev.description !== c.description && /^\[L[123]\]/.test(c.description)) {
                await dbConn
                    .update(schema.controls)
                    .set({ description: c.description })
                    .where(eq(schema.controls.id, prev.id));
            }
        }
    }

    return seed.name;
}
