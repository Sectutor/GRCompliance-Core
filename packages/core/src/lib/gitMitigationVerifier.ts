import { generateCycloneDxFromRepoFiles, type GeneratedCycloneDxResult } from "./interchange/sbomFromRepo";

export type VerificationVerdict = "verified" | "partial" | "not_found" | "not_applicable";
export type AsvsTargetLevel = "L1" | "L2" | "L3";
export type VerificationMode = "asvs" | "ai";
export type ControlRequirementSource = "risk_assessment" | "mapped_control" | "app_scope_baseline" | "not_applicable";

export interface EvidenceLocation {
    path: string;
    line?: number;
}

export interface GitScanSnapshot {
    commitSha: string;
    branch: string;
    repoUrl: string;
    asvsLevel: AsvsTargetLevel;
    verificationMode: VerificationMode;
    controlsInScope: number;
    controlsVerified: number;
    controlsGaps: number;
    risksVerified: number;
    totalRisks: number;
    sbomComponents: number;
    criticalHighCves: number;
    scannedAt: string;
}

export interface GitScanDrift {
    previousCommitSha: string;
    previousScannedAt: string;
    deltaControlsVerified: number;
    deltaControlsGaps: number;
    deltaRisksVerified: number;
    deltaCriticalHighCves: number;
}

export const ASVS5_LEVEL_TOTALS: Record<AsvsTargetLevel, number> = {
    L1: 70,
    L2: 253,
    L3: 345,
};

const LEVEL_RANK: Record<AsvsTargetLevel, number> = {
    L1: 1,
    L2: 2,
    L3: 3,
};

export interface GitControlCheckResult {
    controlId: string;
    framework: "OWASP ASVS 5.0.0" | "OWASP SCVS" | "OpenSSF" | "AI Security (MAESTRO / AISVS)";
    chapter: string;
    asvsLevel?: AsvsTargetLevel;
    title: string;
    verdict: VerificationVerdict;
    inScope: boolean;
    requirementSource: ControlRequirementSource;
    requirementReasons: string[];
    linkedRiskIds: number[];
    linkedRiskTitles: string[];
    confidence: "high" | "medium" | "low";
    evidenceFiles: string[];
    evidenceLocations: EvidenceLocation[];
    summary: string;
    matchedPatterns: string[];
}

export interface GitRiskVerificationResult {
    riskScenarioId: number;
    title: string;
    currentStatus: string;
    inherentRisk: string;
    verdict: VerificationVerdict;
    matchedControlIds: string[];
    evidenceFiles: string[];
    rationale: string;
}

export interface AsvsCoverageSummary {
    targetLevel: AsvsTargetLevel;
    totalStandardControls: number;
    automatedStaticChecks: number;
    inScopeStaticChecks: number;
    notApplicableChecks: number;
    verifiedInCode: number;
    needsWorkInCode: number;
    manualOrRuntimeReview: number;
}

export interface GitRepoVerificationReport {
    repoUrl: string;
    owner: string;
    repo: string;
    branch: string;
    commitSha: string;
    asvsLevel: AsvsTargetLevel;
    verificationMode: VerificationMode;
    scannedTreeCount: number;
    inspectedFilesCount: number;
    inspectedFiles: string[];
    scannedAt: string;
    controls: GitControlCheckResult[];
    risks: GitRiskVerificationResult[];
    sbom: GeneratedCycloneDxResult | null;
    asvsCoverage: AsvsCoverageSummary;
    drift?: GitScanDrift | null;
    scanHistory?: GitScanSnapshot[];
    summary: {
        controlsInScope: number;
        controlsRequiredByRisks: number;
        controlsNotApplicable: number;
        controlsVerified: number;
        controlsPartial: number;
        controlsNotFound: number;
        risksVerified: number;
        risksPartial: number;
        risksNotFound: number;
    };
}

export interface ParsedGitHubRepo {
    owner: string;
    repo: string;
}

export function parseGitHubRepoUrl(rawUrl: string): ParsedGitHubRepo | null {
    const trimmed = String(rawUrl || "").trim();
    if (!trimmed) return null;

    const httpsMatch = trimmed.match(/github\.com\/([^/\s]+)\/([^/\s#?]+)/i);
    if (httpsMatch) {
        return {
            owner: httpsMatch[1],
            repo: httpsMatch[2].replace(/\.git$/i, ""),
        };
    }

    const sshMatch = trimmed.match(/github\.com:([^/\s]+)\/([^/\s#?]+)/i);
    if (sshMatch) {
        return {
            owner: sshMatch[1],
            repo: sshMatch[2].replace(/\.git$/i, ""),
        };
    }

    const shortMatch = trimmed.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
    if (shortMatch) {
        return {
            owner: shortMatch[1],
            repo: shortMatch[2].replace(/\.git$/i, ""),
        };
    }

    return null;
}

interface ControlCheckSpec {
    controlId: string;
    framework: GitControlCheckResult["framework"];
    chapter: string;
    asvsLevel?: AsvsTargetLevel;
    title: string;
    /** Conditional checks are only required when triggered by a Risk, explicit App Mapping, or App Stack/Scope. */
    conditional?: boolean;
    /** Optional keywords in the application's description/techStack that bring a conditional check into scope. */
    stackKeywords?: RegExp;
    pathPatterns?: RegExp[];
    contentPatterns: Array<{ label: string; regex: RegExp }>;
    riskKeywords: RegExp;
    passMinMatches?: number;
}

export const CONTROL_CHECK_SPECS: ControlCheckSpec[] = [
    // =========================================================================
    // V1: Encoding and Sanitization
    // =========================================================================
    {
        controlId: "ASVS5-V1.2.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V1",
        asvsLevel: "L1",
        title: "Context-Aware HTML / XML Output Encoding",
        contentPatterns: [
            { label: "HTML sanitizer / encoder (DOMPurify/sanitize-html/he/React JSX)", regex: /(\b(dompurify|sanitize-html|isomorphic-dompurify|escapeHtml|encodeHTML)\b|"(react|react-dom)"\s*:)/i },
        ],
        riskKeywords: /xss|cross-site scripting|html inject|output encod|sanitiz/i,
    },
    {
        controlId: "ASVS5-V1.2.2",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V1",
        asvsLevel: "L1",
        title: "Safe URL Encoding & Protocol Allowlist",
        contentPatterns: [
            { label: "URL encoding / protocol validation", regex: /\b(encodeURIComponent|new URL\(|URLSearchParams|https?:\/\/)\b/ },
        ],
        riskKeywords: /open redirect|url inject|javascript:|ssrf|xss/i,
    },
    {
        controlId: "ASVS5-V1.2.4",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V1",
        asvsLevel: "L1",
        title: "Parameterized Queries & ORM SQL Injection Prevention",
        contentPatterns: [
            { label: "ORM / parameterized query builder (Drizzle/Prisma/Knex/SQLAlchemy)", regex: /\b(drizzle-orm|@prisma\/client|prisma|knex|typeorm|sequelize|sqlalchemy)\b/i },
            { label: "Parameterized query helpers", regex: /\b(eq\(|and\(|inArray\(|sql`|prepare\(|execute\()\b/ },
        ],
        riskKeywords: /sql|inject|tamper|database|query|nosql|llm05/i,
    },
    {
        controlId: "ASVS5-V1.2.5",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V1",
        asvsLevel: "L1",
        title: "OS Command Injection Protection (Parameterized Exec)",
        conditional: true,
        stackKeywords: /\b(cli|shell|exec|subprocess|command|worker|script)\b/i,
        contentPatterns: [
            { label: "Argument-array process execution (execFile/spawn)", regex: /\b(execFile|execFileSync|spawn\(|spawnSync\(|subprocess\.run)\b/ },
        ],
        riskKeywords: /command inject|os command|rce|shell|exec/i,
    },

    // =========================================================================
    // V2: Validation and Business Logic
    // =========================================================================
    {
        controlId: "ASVS5-V2.2.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V2",
        asvsLevel: "L1",
        title: "Server-Side Schema Input Validation",
        contentPatterns: [
            { label: "Schema validation library (Zod/Joi/Valibot/Pydantic)", regex: /\b(zod|joi|valibot|yup|ajv|pydantic|class-validator)\b/i },
            { label: "Strict schema parsing", regex: /\b(z\.object|\.safeParse\(|\.parse\(|Joi\.object|BaseModel)\b/ },
        ],
        riskKeywords: /input|validation|schema|deserializ|business logic|tamper|llm01|llm05/i,
    },
    {
        controlId: "ASVS5-V2.2.2",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V2",
        asvsLevel: "L1",
        title: "Trusted Service-Layer Input Validation",
        contentPatterns: [
            { label: "API / tRPC / Express route-level schema input validation", regex: /\b(\.input\(\s*z\.|validateRequest|express-validator|class-validator)\b/ },
        ],
        riskKeywords: /input|validation|api|bypass|client-side|tamper/i,
    },
    {
        controlId: "ASVS5-V2.3.3",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V2",
        asvsLevel: "L2",
        title: "Atomic Database Transactions for Business Logic",
        conditional: true,
        stackKeywords: /\b(billing|payment|ledger|finance|checkout|transaction|banking|order)\b/i,
        contentPatterns: [
            { label: "Transactional DB boundary (db.transaction / $transaction)", regex: /\b(\.transaction\(|BEGIN TRANSACTION|\$transaction|withTransaction)\b/i },
        ],
        riskKeywords: /race condition|business logic|integrity|double spend|atomic|transaction/i,
    },
    {
        controlId: "ASVS5-V2.4.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V2",
        asvsLevel: "L2",
        title: "Anti-Automation & API Rate Limiting Controls",
        contentPatterns: [
            { label: "Rate limiter / throttling middleware", regex: /\b(express-rate-limit|rateLimit|rate-limiter-flexible|throttle|@nestjs\/throttler|slowDown)\b/i },
        ],
        riskKeywords: /dos|denial of service|rate limit|flood|brute|exhaust|automation|bot|llm10/i,
    },

    // =========================================================================
    // V3: Web Frontend Security
    // =========================================================================
    {
        controlId: "ASVS5-V3.2.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V3",
        asvsLevel: "L1",
        title: "Safe Frontend Rendering & XSS Prevention",
        contentPatterns: [
            { label: "Modern auto-escaping frontend framework (React/Vue/Angular/DOMPurify)", regex: /(\b(dompurify|@angular\/core)\b|"(react|vue)"\s*:)/i },
        ],
        riskKeywords: /xss|dom|frontend|browser|script inject/i,
    },
    {
        controlId: "ASVS5-V3.3.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V3",
        asvsLevel: "L1",
        title: "Secure Cookie Flag Enforcement",
        contentPatterns: [
            { label: "Cookie Secure attribute configured", regex: /\b(secure\s*:\s*(true|process\.env\.NODE_ENV|isProd)|__Host-)\b/i },
        ],
        riskKeywords: /cookie|session|hijack|mitm|cleartext/i,
    },
    {
        controlId: "ASVS5-V3.3.2",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V3",
        asvsLevel: "L2",
        title: "SameSite Cookie CSRF Protection",
        contentPatterns: [
            { label: "SameSite cookie attribute or CSRF middleware", regex: /\b(sameSite\s*:\s*['"](strict|lax|none)['"]|csurf|csrf-csrf|doubleCsrf)\b/i },
        ],
        riskKeywords: /csrf|cross-site request|cookie|session/i,
    },
    {
        controlId: "ASVS5-V3.3.4",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V3",
        asvsLevel: "L2",
        title: "HttpOnly Session Cookie Protection",
        contentPatterns: [
            { label: "HttpOnly cookie flag enabled", regex: /\b(httpOnly\s*:\s*true)\b/i },
        ],
        riskKeywords: /cookie|session|xss|hijack|token theft/i,
    },
    {
        controlId: "ASVS5-V3.4.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V3",
        asvsLevel: "L1",
        title: "Strict-Transport-Security (HSTS) Response Header",
        contentPatterns: [
            { label: "HSTS header or Helmet security headers", regex: /\b(Strict-Transport-Security|hsts\s*:|helmet\()\b/i },
        ],
        riskKeywords: /hsts|downgrade|tls|http|mitm|header/i,
    },
    {
        controlId: "ASVS5-V3.4.2",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V3",
        asvsLevel: "L1",
        title: "Explicit CORS Origin Allowlist",
        contentPatterns: [
            { label: "Explicit CORS middleware / origin policy", regex: /\b(cors\(|Access-Control-Allow-Origin|allowedOrigins|corsOptions)\b/i },
        ],
        riskKeywords: /cors|cross-origin|header|frontend|api/i,
    },
    {
        controlId: "ASVS5-V3.4.3",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V3",
        asvsLevel: "L2",
        title: "Content-Security-Policy (CSP) Header",
        contentPatterns: [
            { label: "Content-Security-Policy directive / Helmet CSP", regex: /\b(Content-Security-Policy|contentSecurityPolicy|helmet\()\b/i },
        ],
        riskKeywords: /csp|xss|clickjack|frame|header|frontend/i,
    },

    // =========================================================================
    // V4: API and Web Service
    // =========================================================================
    {
        controlId: "ASVS5-V4.1.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V4",
        asvsLevel: "L1",
        title: "Explicit API Content-Type & JSON Body Parsing",
        contentPatterns: [
            { label: "Structured JSON / Content-Type API parser", regex: /\b(express\.json\(|application\/json|trpcExpress|createExpressMiddleware|Content-Type)\b/i },
        ],
        riskKeywords: /api|content-type|mime|sniff|parser/i,
    },
    {
        controlId: "ASVS5-V4.1.4",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V4",
        asvsLevel: "L3",
        title: "Explicit HTTP Method Allowlisting",
        contentPatterns: [
            { label: "Explicit CORS/router HTTP methods list", regex: /\b(methods\s*:\s*\[|Access-Control-Allow-Methods|app\.(get|post|put|delete)\()\b/i },
        ],
        riskKeywords: /http method|verb tamper|api|endpoint/i,
    },
    {
        controlId: "ASVS5-V4.3.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V4",
        asvsLevel: "L2",
        title: "API Payload Size & Query Cost Limiting",
        conditional: true,
        stackKeywords: /\b(graphql|apollo|hasura|upload|public api)\b/i,
        contentPatterns: [
            { label: "Body size limit / query depth or cost limit", regex: /\b(limit\s*:\s*['"]\d+(kb|mb)['"]|depthLimit|queryComplexity|maxBodySize)\b/i },
        ],
        riskKeywords: /dos|payload|exhaust|graphql|api|limit/i,
    },

    // =========================================================================
    // V5: File Handling
    // =========================================================================
    {
        controlId: "ASVS5-V5.2.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V5",
        asvsLevel: "L1",
        title: "File Upload Size Limits",
        conditional: true,
        stackKeywords: /\b(upload|file|attachment|document|s3|blob|storage|multer|pdf|receipt)\b/i,
        contentPatterns: [
            { label: "Upload file size limit (multer/busboy/maxFileSize)", regex: /\b(fileSize\s*:|maxFileSize|multer|busboy|formidable|MAX_UPLOAD_SIZE)\b/i },
        ],
        riskKeywords: /upload|file|dos|storage|exhaust/i,
    },
    {
        controlId: "ASVS5-V5.2.2",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V5",
        asvsLevel: "L1",
        title: "File Type & MIME Allowlist Validation",
        conditional: true,
        stackKeywords: /\b(upload|file|attachment|document|s3|blob|storage|multer|pdf|receipt)\b/i,
        contentPatterns: [
            { label: "MIME / extension allowlist validation", regex: /\b(fileFilter|allowedMime|allowedExtensions|mimetype|file-type)\b/i },
        ],
        riskKeywords: /upload|malicious file|mime|extension|rce|file/i,
    },
    {
        controlId: "ASVS5-V5.3.2",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V5",
        asvsLevel: "L1",
        title: "Path Traversal Prevention & Safe Path Resolution",
        conditional: true,
        stackKeywords: /\b(upload|file|attachment|document|s3|blob|storage|filesystem|pdf|export)\b/i,
        contentPatterns: [
            { label: "Path normalization / basename / traversal guard", regex: /\b(path\.basename|path\.resolve|path\.normalize|startsWith\(.*Dir|sanitizeFilename)\b/ },
        ],
        riskKeywords: /path traversal|lfi|directory traversal|file/i,
    },

    // =========================================================================
    // V6: Authentication
    // =========================================================================
    {
        controlId: "ASVS5-V6.1.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V6",
        asvsLevel: "L1",
        title: "Authentication Brute-Force & Lockout Protection",
        contentPatterns: [
            { label: "Auth rate limiting / account lockout", regex: /\b(authRateLimit|loginLimiter|rateLimit|failedAttempts|lockout|brute)\b/i },
        ],
        riskKeywords: /brute|credential stuff|spoof|login|auth|account takeover/i,
    },
    {
        controlId: "ASVS5-V6.1.3",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V6",
        asvsLevel: "L2",
        title: "MFA / TOTP / WebAuthn / Federated OIDC Pathways",
        contentPatterns: [
            { label: "MFA / TOTP / WebAuthn / OIDC / SAML integration", regex: /\b(totp|webauthn|otplib|speakeasy|requiresMFA|oidc|saml|okta|keycloak|@supabase\/supabase-js)\b/i },
        ],
        riskKeywords: /mfa|multi-factor|spoof|identity|sso|oidc|account takeover/i,
    },
    {
        controlId: "ASVS5-V6.2.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V6",
        asvsLevel: "L1",
        title: "Password Length & Credential Policy Enforcement",
        contentPatterns: [
            { label: "Password minimum length / policy validation", regex: /\b(password.*\.min\(\s*(8|10|12|14|15)|minPasswordLength|passwordPolicy)\b/i },
        ],
        riskKeywords: /weak password|credential|auth|spoof/i,
    },
    {
        controlId: "ASVS5-V6.2.4",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V6",
        asvsLevel: "L1",
        title: "Strong Password Hashing (Argon2 / bcrypt / scrypt)",
        contentPatterns: [
            { label: "Memory-hard / salted password hashing", regex: /\b(argon2|bcrypt|bcryptjs|scrypt|pbkdf2)\b/i },
        ],
        riskKeywords: /password|hash|credential|plaintext|disclosure|auth/i,
    },

    // =========================================================================
    // V7: Session Management
    // =========================================================================
    {
        controlId: "ASVS5-V7.2.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V7",
        asvsLevel: "L1",
        title: "Trusted Backend Session Token Verification",
        contentPatterns: [
            { label: "Server-side session / auth context verification", regex: /\b(createContext|getSession|verifySession|authenticateRequest|req\.session|getUser\()\b/i },
        ],
        riskKeywords: /session|hijack|spoof|replay|token|auth/i,
    },
    {
        controlId: "ASVS5-V7.3.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V7",
        asvsLevel: "L2",
        title: "Session Inactivity Timeout & Expiration",
        contentPatterns: [
            { label: "Explicit session / token maxAge or expiresIn", regex: /\b(maxAge\s*:|expiresIn\s*:|sessionTimeout|inactivityTimeout|COOKIE_MAX_AGE)\b/i },
        ],
        riskKeywords: /session|timeout|expir|hijack|replay/i,
    },
    {
        controlId: "ASVS5-V7.4.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V7",
        asvsLevel: "L1",
        title: "Session Termination & Cookie Clearing on Logout",
        contentPatterns: [
            { label: "Session destroy / clearCookie / signOut handler", regex: /\b(clearCookie|session\.destroy|signOut|logout|revokeSession)\b/i },
        ],
        riskKeywords: /logout|session|hijack|replay|termination/i,
    },

    // =========================================================================
    // V8: Authorization
    // =========================================================================
    {
        controlId: "ASVS5-V8.2.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V8",
        asvsLevel: "L1",
        title: "Function-Level Role & Permission Authorization",
        contentPatterns: [
            { label: "Role / permission guard (RBAC / adminProcedure / requireRole)", regex: /\b(adminProcedure|protectedProcedure|requireRole|hasPermission|rbac|canEditWorkspace|checkClientEditor)\b/i },
        ],
        riskKeywords: /elevation|privilege|rbac|access control|authorization|bfla|admin/i,
    },
    {
        controlId: "ASVS5-V8.3.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V8",
        asvsLevel: "L1",
        title: "Trusted Service-Layer Authorization Middleware",
        contentPatterns: [
            { label: "Server-side authorization middleware (.use / authorizeWorkspace)", regex: /\b(authorizeWorkspace|requireWorkspaceRole|checkClientAccess|isAuthed|\.use\(checkClient)\b/i },
        ],
        riskKeywords: /authorization|access control|bypass|elevation|privilege|trike|confused deputy/i,
    },
    {
        controlId: "ASVS5-V8.4.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V8",
        asvsLevel: "L2",
        title: "Multi-Tenant Cross-Tenant Isolation Controls",
        contentPatterns: [
            { label: "Tenant / workspace scoping & ownership assertion", regex: /\b(assertSameWorkspace|bindRecordWorkspace|clientId|tenantId|organizationId)\b/ },
        ],
        riskKeywords: /idor|bola|tenant|cross-tenant|isolation|data leak|asi02|llm06/i,
    },

    // =========================================================================
    // V9: Self-Contained Tokens
    // =========================================================================
    {
        controlId: "ASVS5-V9.1.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V9",
        asvsLevel: "L1",
        title: "JWT / Self-Contained Token Signature Verification",
        contentPatterns: [
            { label: "Cryptographic JWT verification (jose / jsonwebtoken)", regex: /\b(jwtVerify|jwt\.verify|jsonwebtoken|jose|verifyToken)\b/i },
        ],
        riskKeywords: /jwt|token|forgery|tamper|spoof|replay/i,
    },
    {
        controlId: "ASVS5-V9.1.2",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V9",
        asvsLevel: "L1",
        title: "Token Signature Algorithm Allowlist",
        contentPatterns: [
            { label: "Explicit JWT algorithms allowlist (HS256/RS256/ES256)", regex: /\b(algorithms\s*:\s*\[|alg\s*:\s*['"](HS256|RS256|ES256|EdDSA)['"])\b/ },
        ],
        riskKeywords: /jwt|alg none|token|signature|tamper/i,
    },

    // =========================================================================
    // V10: OAuth and OIDC
    // =========================================================================
    {
        controlId: "ASVS5-V10.2.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V10",
        asvsLevel: "L2",
        title: "OAuth / OIDC PKCE & State CSRF Protection",
        conditional: true,
        stackKeywords: /\b(oauth|oidc|sso|saml|keycloak|okta|auth0|cognito)\b/i,
        contentPatterns: [
            { label: "PKCE code_challenge / OIDC state nonce validation", regex: /\b(code_challenge|code_verifier|openid-client|pkce|SSO_OIDC_ISSUER|state)\b/i },
        ],
        riskKeywords: /oauth|oidc|sso|csrf|redirect|token/i,
    },
    {
        controlId: "ASVS5-V10.4.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V10",
        asvsLevel: "L1",
        title: "OAuth Redirect URI Allowlist Configuration",
        conditional: true,
        stackKeywords: /\b(oauth|oidc|sso|saml|keycloak|okta|auth0|cognito)\b/i,
        contentPatterns: [
            { label: "Explicit OAuth/OIDC redirect URI allowlist", regex: /\b(SSO_OIDC_REDIRECT_URI|redirect_uri|redirectUri|allowedRedirects)\b/i },
        ],
        riskKeywords: /redirect|oauth|oidc|phish|token theft/i,
    },

    // =========================================================================
    // V11: Cryptography
    // =========================================================================
    {
        controlId: "ASVS5-V11.2.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V11",
        asvsLevel: "L2",
        title: "Industry-Validated Cryptographic Libraries",
        contentPatterns: [
            { label: "Node crypto / WebCrypto / KMS vetted module", regex: /\b(node:crypto|from ["']crypto["']|@aws-sdk\/client-kms|subtle\.|libsodium|tweetnacl)\b/i },
        ],
        riskKeywords: /crypto|encrypt|cipher|key|random|disclosure/i,
    },
    {
        controlId: "ASVS5-V11.2.4",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V11",
        asvsLevel: "L3",
        title: "Constant-Time Secret & Hash Comparison",
        conditional: true,
        stackKeywords: /\b(hmac|webhook|signature|payment|fintech|crypto)\b/i,
        contentPatterns: [
            { label: "timingSafeEqual / constant-time comparison", regex: /\b(timingSafeEqual|constantTimeEqual|hmac\.compare_digest)\b/ },
        ],
        riskKeywords: /timing|side-channel|crypto|hmac|signature/i,
    },
    {
        controlId: "ASVS5-V11.3.2",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V11",
        asvsLevel: "L1",
        title: "Approved Authenticated Encryption (AES-GCM / ChaCha20)",
        contentPatterns: [
            { label: "AEAD cipher (aes-256-gcm / chacha20-poly1305 / createCipheriv)", regex: /\b(aes-256-gcm|aes-128-gcm|chacha20-poly1305|createCipheriv|AES-GCM)\b/i },
        ],
        riskKeywords: /encrypt|plaintext|at rest|crypto|kms|disclosure/i,
    },

    // =========================================================================
    // V12: Secure Communication
    // =========================================================================
    {
        controlId: "ASVS5-V12.2.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V12",
        asvsLevel: "L1",
        title: "TLS / HTTPS Transport Encryption Enforcement",
        contentPatterns: [
            { label: "TLS / HTTPS / sslmode=require / HSTS", regex: /\b(Strict-Transport-Security|sslmode=require|https\.createServer|tls|mtls)\b/i },
        ],
        riskKeywords: /unencrypted|http|tls|mtls|transit|boundary crossing|mitm|network/i,
    },
    {
        controlId: "ASVS5-V12.3.2",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V12",
        asvsLevel: "L2",
        title: "Backend TLS Certificate Validation",
        conditional: true,
        stackKeywords: /\b(mtls|microservice|grpc|mesh|internal api|vpc)\b/i,
        contentPatterns: [
            { label: "Strict TLS certificate validation (rejectUnauthorized: true / CA bundle)", regex: /\b(rejectUnauthorized\s*:\s*true|NODE_EXTRA_CA_CERTS|sslmode=verify-full|minVersion\s*:\s*['"]TLSv1\.[23]['"])\b/ },
        ],
        riskKeywords: /certificate|tls|mitm|backend|transit|spoof/i,
    },

    // =========================================================================
    // V13: Configuration
    // =========================================================================
    {
        controlId: "ASVS5-V13.2.4",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V13",
        asvsLevel: "L2",
        title: "External Service & Outbound Resource Allowlist",
        conditional: true,
        stackKeywords: /\b(webhook|ssrf|proxy|crawler|external api|integration)\b/i,
        contentPatterns: [
            { label: "Explicit allowed hosts / URL allowlist / SSRF guard", regex: /\b(allowedHosts|ALLOWED_ORIGINS|allowedOrigins|ssrf|isSafeUrl|whitelist)\b/i },
        ],
        riskKeywords: /ssrf|egress|allowlist|external|webhook|metadata/i,
    },
    {
        controlId: "ASVS5-V13.3.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V13",
        asvsLevel: "L2",
        title: "Externalized Secrets & Environment / Vault Loading",
        contentPatterns: [
            { label: "Environment-based secrets / vault loader", regex: /\b(process\.env\.[A-Z0-9_]*(SECRET|KEY|TOKEN|PASSWORD)|dotenv|vault|@aws-sdk\/client-secrets-manager)\b/ },
        ],
        riskKeywords: /secret|hardcoded|credential|key management|disclosure|t1552/i,
    },

    // =========================================================================
    // V14: Data Protection
    // =========================================================================
    {
        controlId: "ASVS5-V14.3.2",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V14",
        asvsLevel: "L2",
        title: "Sensitive Response Anti-Caching Headers",
        contentPatterns: [
            { label: "Cache-Control: no-store / no-cache header", regex: /\b(no-store|Cache-Control|Pragma:\s*no-cache)\b/i },
        ],
        riskKeywords: /cache|sensitive data|pii|information disclosure|privacy/i,
    },

    // =========================================================================
    // V15: Secure Coding and Architecture
    // =========================================================================
    {
        controlId: "ASVS5-V15.1.2",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V15",
        asvsLevel: "L2",
        title: "Software Bill of Materials (SBOM) & Dependency Catalog",
        pathPatterns: [/(^|\/)(sbom|bom|cyclonedx|spdx)[^/]*\.json$/i, /^package\.json$/i, /(^|\/)(requirements\.txt|go\.mod|Cargo\.toml)$/i],
        contentPatterns: [
            { label: "SBOM / CycloneDX / SPDX tooling or manifest", regex: /\b(cyclonedx|spdx|sbom|"dependencies"\s*:)\b/i },
        ],
        riskKeywords: /sbom|inventory|third-party|supply chain|dependency|scvs|llm03/i,
    },
    {
        controlId: "ASVS5-V15.2.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V15",
        asvsLevel: "L1",
        title: "Dependency Pinning & Lockfile Integrity",
        pathPatterns: [/(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|poetry\.lock|Cargo\.lock|go\.sum)$/i],
        contentPatterns: [
            { label: "Frozen lockfile CI install (npm ci / --frozen-lockfile)", regex: /\b(npm ci|--frozen-lockfile|pip install -r)\b/i },
        ],
        riskKeywords: /dependency|package|supply chain|sbom|deserializ|third-party|llm03/i,
    },
    {
        controlId: "ASVS5-V15.2.3",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V15",
        asvsLevel: "L2",
        title: "Production Build Hardening & Environment Gating",
        pathPatterns: [/(^|\/)Dockerfile(\..+)?$/i],
        contentPatterns: [
            { label: "Production mode gating (NODE_ENV=production / multi-stage build)", regex: /\b(NODE_ENV\s*=\s*['"]?production|AS builder|USER node|nonroot)\b/i },
        ],
        riskKeywords: /debug|dev mode|container|misconfig|hardening|exposure/i,
    },
    {
        controlId: "ASVS5-V15.3.2",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V15",
        asvsLevel: "L2",
        title: "Safe Outbound Redirect & SSRF Controls",
        conditional: true,
        stackKeywords: /\b(webhook|ssrf|proxy|crawler|external api|fetch)\b/i,
        contentPatterns: [
            { label: "Redirect disabled or validated on backend fetch", regex: /\b(redirect\s*:\s*['"](error|manual)['"]|maxRedirects\s*:\s*0|validateUrl)\b/i },
        ],
        riskKeywords: /ssrf|redirect|outbound|webhook|internal network/i,
    },

    // =========================================================================
    // V16: Security Logging and Error Handling
    // =========================================================================
    {
        controlId: "ASVS5-V16.2.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V16",
        asvsLevel: "L2",
        title: "Centralized Structured Security Audit Logging",
        contentPatterns: [
            { label: "Structured audit logger (logActivity / auditLog / pino / winston)", regex: /\b(logActivity|auditLog|audit_logs|pino|winston|bunyan|structuredLog)\b/i },
        ],
        riskKeywords: /repudiation|audit|log|monitor|trace|siem|non-repudiation/i,
    },
    {
        controlId: "ASVS5-V16.3.1",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V16",
        asvsLevel: "L2",
        title: "Authentication & Security Event Logging",
        contentPatterns: [
            { label: "Auth / access failure logging", regex: /\b(logActivity|auditLog|logger\.(warn|error|info)|console\.error\(\s*['"]\[?(Auth|Security|RBAC))/i },
        ],
        riskKeywords: /repudiation|auth|login|audit|detection|monitor/i,
    },
    {
        controlId: "ASVS5-V16.3.4",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V16",
        asvsLevel: "L2",
        title: "Safe Error Handling & Stack Trace Suppression",
        contentPatterns: [
            { label: "Structured TRPCError / Express error boundary without stack leaks", regex: /\b(new TRPCError|errorHandler|ErrorBoundary|onError)\b/ },
        ],
        riskKeywords: /error|stack trace|information disclosure|crash|exception/i,
    },

    // =========================================================================
    // V17: WebRTC
    // =========================================================================
    {
        controlId: "ASVS5-V17.2.2",
        framework: "OWASP ASVS 5.0.0",
        chapter: "V17",
        asvsLevel: "L2",
        title: "WebRTC DTLS / SRTP Secure Media Configuration",
        conditional: true,
        stackKeywords: /\b(webrtc|video|voice|rtc|turn|stun|streaming|call)\b/i,
        contentPatterns: [
            { label: "WebRTC DTLS / SRTP / TURN TLS configuration", regex: /\b(RTCPeerConnection|turns:|dtls|srtp|iceServers)\b/i },
        ],
        riskKeywords: /webrtc|media|dtls|srtp|turn|signaling/i,
    },

    // =========================================================================
    // Cross-Framework: OWASP SCVS, OpenSSF, AI Security (MAESTRO / AISVS)
    // =========================================================================
    {
        controlId: "SCVS-1.4",
        framework: "OWASP SCVS",
        chapter: "SCVS",
        title: "CI/CD Build Integrity & Supply Chain Workflows",
        pathPatterns: [/^\.github\/workflows\/.+\.(yml|yaml)$/i, /(^|\/)Dockerfile(\..+)?$/i],
        contentPatterns: [
            { label: "Container / CI build pipeline & provenance", regex: /\b(docker\/build-push-action|sbom|cyclonedx|spdx|cosign|slsa|actions\/checkout)\b/i },
        ],
        riskKeywords: /supply chain|sbom|scvs|container|build|pipeline|artifact|registry|ci\/cd|llm03|aml\.t0018/i,
    },
    {
        controlId: "SCVS-2.1",
        framework: "OWASP SCVS",
        chapter: "SCVS",
        title: "Component Inventory & Lockfile Governance",
        pathPatterns: [/(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|poetry\.lock|Cargo\.lock|go\.sum)$/i, /(^|\/)(sbom|bom|cyclonedx|spdx)[^/]*\.json$/i],
        contentPatterns: [
            { label: "Dependency manifest / SBOM automation", regex: /\b(cyclonedx|spdx|npm ci|pnpm-lock|package-lock)\b/i },
        ],
        riskKeywords: /sbom|scvs|dependency|supply chain|third-party|component/i,
    },
    {
        controlId: "OSPS-SEC-01",
        framework: "OpenSSF",
        chapter: "OpenSSF",
        title: "OpenSSF Security Policy, Secret Scanning & SAST",
        pathPatterns: [/(^|\/)SECURITY\.md$/i, /(^|\/)\.gitleaksignore$/i, /gitleaks|secrets|codeql/i],
        contentPatterns: [
            { label: "Automated secret scanning or SAST", regex: /\b(gitleaks|codeql|semgrep|trivy|snyk|eslint|tsc\b)\b/i },
        ],
        riskKeywords: /openssf|osps|secret|leaked|sast|static analysis|vulnerability|disclosure|t1552/i,
    },
    {
        controlId: "OSPS-QA-01",
        framework: "OpenSSF",
        chapter: "OpenSSF",
        title: "Automated Security / Unit Test Suite & Typechecking",
        pathPatterns: [/(^|\/)__tests__\//i, /\.(test|spec)\.(ts|tsx|js|py|go)$/i],
        contentPatterns: [
            { label: "Automated test runner / typecheck in CI or scripts", regex: /\b(vitest|jest|pytest|playwright|go test|tsc --noEmit)\b/i },
        ],
        riskKeywords: /testing|qa|regression|openssf|osps|verification|ci\/cd/i,
    },
    {
        controlId: "AI-GUARDRAIL",
        framework: "AI Security (MAESTRO / AISVS)",
        chapter: "AI",
        asvsLevel: "L1",
        title: "AI Prompt Guardrails & Injection Defenses",
        conditional: true,
        stackKeywords: /\b(ai_scope:true|aisvs:|ai_sys:|ai_type:|llm|openai|anthropic|gemini|langchain|langgraph|rag|agent|mcp|copilot)\b/i,
        contentPatterns: [
            { label: "Prompt sanitization / guardrail / injection filter", regex: /\b(guardrail|sanitizePrompt|promptInjection|systemPrompt|aiRmf|llmService)\b/i },
        ],
        riskKeywords: /prompt|jailbreak|injection|llm01|maestro|atlas|aisvs|saif/i,
    },
    {
        controlId: "AISVS-2.1",
        framework: "AI Security (MAESTRO / AISVS)",
        chapter: "AI",
        asvsLevel: "L1",
        title: "Structured LLM Output Validation & Schema Parsing",
        conditional: true,
        stackKeywords: /\b(ai_scope:true|aisvs:|ai_sys:|ai_type:|llm|openai|anthropic|gemini|langchain|langgraph|rag|agent|mcp|copilot)\b/i,
        contentPatterns: [
            { label: "Structured output schema (response_format / zod / json_schema)", regex: /\b(response_format|json_schema|structuredOutput|withStructuredOutput|z\.object|\.safeParse\()\b/i },
        ],
        riskKeywords: /llm05|output handling|hallucinat|xss|inject|schema|\bai\b|\bllm\b/i,
    },
    {
        controlId: "AISVS-3.1",
        framework: "AI Security (MAESTRO / AISVS)",
        chapter: "AI",
        asvsLevel: "L2",
        title: "Agent Tool-Call & MCP Permission Allowlist",
        conditional: true,
        stackKeywords: /\b(ai_scope:true|aisvs:|agent|mcp|tool|function_call|langgraph)\b/i,
        contentPatterns: [
            { label: "Tool allowlist / MCP permission / scope check", regex: /\b(allowedTools|toolPolicy|mcp|authorizeWorkspace|canExecuteTool|tool_choice)\b/i },
        ],
        riskKeywords: /excessive agency|llm06|asi02|tool|mcp|agent|confused deputy|privilege/i,
    },
    {
        controlId: "AISVS-4.1",
        framework: "AI Security (MAESTRO / AISVS)",
        chapter: "AI",
        asvsLevel: "L1",
        title: "Token, Step & Rate Budget Limits (Unbounded Consumption)",
        conditional: true,
        stackKeywords: /\b(ai_scope:true|aisvs:|llm|openai|anthropic|gemini|agent|rag|mcp)\b/i,
        contentPatterns: [
            { label: "Token / step / cost budget cap (max_tokens / maxSteps / rateLimit)", regex: /\b(max_tokens|maxTokens|maxSteps|maxIterations|tokenBudget|rateLimit)\b/i },
        ],
        riskKeywords: /llm10|unbounded|dos|cost|token|exhaust|loop|agent/i,
    },
    {
        controlId: "AISVS-5.1",
        framework: "AI Security (MAESTRO / AISVS)",
        chapter: "AI",
        asvsLevel: "L2",
        title: "PII Redaction & Sensitive Data Filtering Before LLM Calls",
        conditional: true,
        stackKeywords: /\b(ai_scope:true|aisvs:|llm|rag|agent|pii|confidential|restricted)\b/i,
        contentPatterns: [
            { label: "PII redaction / masking / DLP filter", regex: /\b(redact|maskPii|scrubPii|dlp|anonymize|sanitize)\b/i },
        ],
        riskKeywords: /llm02|sensitive information|pii|leak|disclosure|privacy|data exfiltration/i,
    },
    {
        controlId: "AISVS-6.1",
        framework: "AI Security (MAESTRO / AISVS)",
        chapter: "AI",
        asvsLevel: "L2",
        title: "Pinned Model Version & Provider Configuration",
        conditional: true,
        stackKeywords: /\b(ai_scope:true|aisvs:|llm|openai|anthropic|gemini|bedrock|vertex)\b/i,
        contentPatterns: [
            { label: "Explicit pinned model identifier", regex: /\b(gpt-4o|claude-3|gemini-2|gemini-1\.5|MODEL_ID|LLM_MODEL)\b/i },
        ],
        riskKeywords: /model|supply chain|llm03|poison|drift|version|aisvs/i,
    },
    {
        controlId: "AISVS-7.1",
        framework: "AI Security (MAESTRO / AISVS)",
        chapter: "AI",
        asvsLevel: "L2",
        title: "RAG Vector Store Tenant & ACL Isolation",
        conditional: true,
        stackKeywords: /\b(ai_scope:true|aisvs:|rag|vector|embedding|pinecone|pgvector|qdrant|weaviate)\b/i,
        contentPatterns: [
            { label: "Tenant-scoped vector / context query (clientId / tenantId / namespace)", regex: /\b(pgvector|pinecone|embedding|clientId|tenantId|namespace)\b/i },
        ],
        riskKeywords: /rag|vector|embedding|llm08|poison|tenant|cross-tenant|retrieval/i,
    },
    {
        controlId: "AISVS-8.1",
        framework: "AI Security (MAESTRO / AISVS)",
        chapter: "AI",
        asvsLevel: "L3",
        title: "Human-in-the-Loop (HITL) Approval for High-Impact Agent Actions",
        conditional: true,
        stackKeywords: /\b(ai_scope:true|aisvs:|agent|autonomous|mcp|hitl)\b/i,
        contentPatterns: [
            { label: "Approval gate / confirmation / human-in-the-loop workflow", regex: /\b(requireApproval|humanInTheLoop|hitl|confirmAction|approvalRequired)\b/i },
        ],
        riskKeywords: /autonomous|agent|human|approval|excessive agency|asi01|asi02|maestro/i,
    },
];

function findFirstMatchLine(content: string, regex: RegExp): number | undefined {
    const match = regex.exec(content);
    if (!match || typeof match.index !== "number") return undefined;
    let line = 1;
    for (let i = 0; i < match.index; i++) {
        if (content.charCodeAt(i) === 10) line++;
    }
    return line;
}

/**
 * Pure deterministic analyzer: evaluates a repo file tree + sampled file contents
 * against level-scoped OWASP ASVS 5.0.0 (V1–V17), SCVS, OpenSSF, and AI Security checks,
 * then maps results onto the project's Threat Model risks.
 */
export function evaluateGitEvidence(params: {
    repoUrl: string;
    owner: string;
    repo: string;
    branch: string;
    commitSha: string;
    asvsLevel?: AsvsTargetLevel;
    verificationMode?: VerificationMode;
    mappedControlIds?: string[];
    appContextText?: string;
    allPaths: string[];
    fileContents: Record<string, string>;
    projectRisks: Array<{ id: number; title: string; description?: string | null; status?: string | null; inherentRisk?: string | null; category?: string | null; owaspCategory?: string | null }>;
}): GitRepoVerificationReport {
    const targetLevel: AsvsTargetLevel = params.asvsLevel || "L2";
    const targetRank = LEVEL_RANK[targetLevel];
    const mappedSet = new Set((params.mappedControlIds || []).map((id) => String(id).trim().toUpperCase()));
    const appContext = String(params.appContextText || "");
    const verificationMode: VerificationMode =
        params.verificationMode ||
        (/\b(ai_scope:true|aisvs:)/i.test(appContext) ? "ai" : "asvs");

    const activeSpecs = CONTROL_CHECK_SPECS.filter(
        (spec) => !spec.asvsLevel || LEVEL_RANK[spec.asvsLevel] <= targetRank
    );

    const controls: GitControlCheckResult[] = [];
    const entries = Object.entries(params.fileContents);

    for (const spec of activeSpecs) {
        // 1. Determine WHY this control is (or is not) required for this application
        const linkedRisks = (params.projectRisks || []).filter((r) => {
            const blob = `${r.title || ""} ${r.description || ""} ${r.category || ""} ${r.owaspCategory || ""}`;
            return spec.riskKeywords.test(blob);
        });
        const isMapped = mappedSet.has(spec.controlId.toUpperCase());
        const isStackRelevant = Boolean(spec.stackKeywords && appContext && spec.stackKeywords.test(appContext));

        // In AI verification mode, AI Security (AISVS/MAESTRO) checks are the primary baseline,
        // while standard ASVS web controls become conditional (only required if triggered by a risk or mapping).
        const isEffectiveConditional =
            verificationMode === "ai"
                ? spec.framework === "OWASP ASVS 5.0.0"
                    ? true
                    : spec.framework === "AI Security (MAESTRO / AISVS)"
                      ? false
                      : Boolean(spec.conditional)
                : Boolean(spec.conditional);

        const requirementReasons: string[] = [];
        if (linkedRisks.length > 0) {
            requirementReasons.push(`Required by ${linkedRisks.length} Threat Risk${linkedRisks.length === 1 ? "" : "s"}`);
        }
        if (isMapped) {
            requirementReasons.push("Mapped in App Scope");
        }
        if (isEffectiveConditional && isStackRelevant) {
            requirementReasons.push("Triggered by App Architecture");
        }
        if (!isEffectiveConditional) {
            requirementReasons.push(
                spec.framework === "AI Security (MAESTRO / AISVS)"
                    ? `OWASP AISVS ${targetLevel} AI Baseline`
                    : spec.framework === "OWASP ASVS 5.0.0"
                      ? `ASVS 5.0.0 ${targetLevel} Core Baseline`
                      : `${spec.framework} Baseline`
            );
        }

        const inScope = !isEffectiveConditional || linkedRisks.length > 0 || isMapped || isStackRelevant;
        const requirementSource: ControlRequirementSource = !inScope
            ? "not_applicable"
            : linkedRisks.length > 0
              ? "risk_assessment"
              : isMapped
                ? "mapped_control"
                : "app_scope_baseline";

        // 2. Only evaluate static code evidence for in-scope controls (out-of-scope conditional checks are N/A, never "Not Found")
        if (!inScope) {
            controls.push({
                controlId: spec.controlId,
                framework: spec.framework,
                chapter: spec.chapter,
                asvsLevel: spec.asvsLevel,
                title: spec.title,
                verdict: "not_applicable",
                inScope: false,
                requirementSource: "not_applicable",
                requirementReasons: ["Not required by this application's Threat Model risks, mapped controls, or architecture"],
                linkedRiskIds: [],
                linkedRiskTitles: [],
                confidence: "low",
                evidenceFiles: [],
                evidenceLocations: [],
                matchedPatterns: [],
                summary: "Not applicable — not required by this application's risk assessment or declared architecture.",
            });
            continue;
        }

        const evidenceMap = new Map<string, number | undefined>();
        const matchedPatterns: string[] = [];

        if (spec.pathPatterns) {
            for (const p of params.allPaths) {
                if (spec.pathPatterns.some((rx) => rx.test(p))) {
                    if (!evidenceMap.has(p)) evidenceMap.set(p, undefined);
                    if (matchedPatterns.length < 4 && !matchedPatterns.includes(`File present: ${p}`)) {
                        matchedPatterns.push(`File present: ${p}`);
                    }
                }
            }
        }

        for (const cp of spec.contentPatterns) {
            let matchedInAny = false;
            for (const [filePath, content] of entries) {
                if (cp.regex.test(content)) {
                    const line = findFirstMatchLine(content, cp.regex);
                    if (!evidenceMap.has(filePath) || evidenceMap.get(filePath) === undefined) {
                        evidenceMap.set(filePath, line);
                    }
                    matchedInAny = true;
                }
            }
            if (matchedInAny) {
                matchedPatterns.push(cp.label);
            }
        }

        const totalSignals = matchedPatterns.length;
        const minReq = spec.passMinMatches ?? 1;
        const verdict: VerificationVerdict =
            totalSignals >= minReq && evidenceMap.size >= 1
                ? "verified"
                : totalSignals > 0
                  ? "partial"
                  : "not_found";

        const confidence: GitControlCheckResult["confidence"] =
            evidenceMap.size >= 2 || totalSignals >= 2
                ? "high"
                : evidenceMap.size === 1
                  ? "medium"
                  : "low";

        const evidenceLocations: EvidenceLocation[] = Array.from(evidenceMap.entries())
            .slice(0, 6)
            .map(([path, line]) => ({ path, line }));
        const fileList = evidenceLocations.map((loc) => loc.path);
        controls.push({
            controlId: spec.controlId,
            framework: spec.framework,
            chapter: spec.chapter,
            asvsLevel: spec.asvsLevel,
            title: spec.title,
            verdict,
            inScope: true,
            requirementSource,
            requirementReasons,
            linkedRiskIds: linkedRisks.map((r) => r.id),
            linkedRiskTitles: linkedRisks.map((r) => r.title).slice(0, 3),
            confidence,
            evidenceFiles: fileList,
            evidenceLocations,
            matchedPatterns: matchedPatterns.slice(0, 4),
            summary:
                verdict === "verified"
                    ? `Verified via ${matchedPatterns.slice(0, 2).join(" + ")} (${fileList.length} file${fileList.length === 1 ? "" : "s"}).`
                    : verdict === "partial"
                      ? `Partial signal detected; manual review recommended.`
                      : `Required (${requirementReasons[0]}), but no static code evidence detected in inspected files.`,
        });
    }

    // Sort so Risk-Driven & Mapped controls surface first, followed by Baseline, then Not Applicable
    const sourceOrder: Record<ControlRequirementSource, number> = {
        risk_assessment: 0,
        mapped_control: 1,
        app_scope_baseline: 2,
        not_applicable: 3,
    };
    controls.sort((a, b) => sourceOrder[a.requirementSource] - sourceOrder[b.requirementSource]);

    const controlById = new Map(controls.map((c) => [c.controlId, c]));

    const risks: GitRiskVerificationResult[] = (params.projectRisks || []).map((r) => {
        const blob = `${r.title || ""} ${r.description || ""} ${r.category || ""} ${r.owaspCategory || ""}`;
        const relevantSpecs = activeSpecs.filter((s) => s.riskKeywords.test(blob));
        const verifiedMatches = relevantSpecs
            .map((s) => controlById.get(s.controlId)!)
            .filter((c) => c && c.verdict === "verified");
        const partialMatches = relevantSpecs
            .map((s) => controlById.get(s.controlId)!)
            .filter((c) => c && c.verdict === "partial");

        let verdict: VerificationVerdict = "not_found";
        if (verifiedMatches.length >= 1) {
            verdict = "verified";
        } else if (partialMatches.length >= 1) {
            verdict = "partial";
        }

        const matchedControls = (verifiedMatches.length > 0 ? verifiedMatches : partialMatches)
            .map((c) => c.controlId)
            .slice(0, 6);
        const evidenceFiles = Array.from(
            new Set((verifiedMatches.length > 0 ? verifiedMatches : partialMatches).flatMap((c) => c.evidenceFiles))
        ).slice(0, 5);

        const rationale =
            verdict === "verified"
                ? `Codebase evidence found for ${matchedControls.join(", ")} across ${evidenceFiles.join(", ")}.`
                : verdict === "partial"
                  ? `Partial signals for ${matchedControls.join(", ")}; confirm before marking mitigated.`
                  : relevantSpecs.length > 0
                    ? `Expected controls (${relevantSpecs.map((s) => s.controlId).slice(0, 3).join(", ")}) were not detected in inspected files.`
                    : `Manual verification required (no automated code rule matched this risk category).`;

        return {
            riskScenarioId: r.id,
            title: r.title,
            currentStatus: String(r.status || "open"),
            inherentRisk: String(r.inherentRisk || "Medium"),
            verdict,
            matchedControlIds: matchedControls,
            evidenceFiles,
            rationale,
        };
    });

    const sbom = generateCycloneDxFromRepoFiles({
        appName: `${params.owner}/${params.repo}`,
        repoUrl: params.repoUrl,
        commitSha: params.commitSha,
        fileContents: params.fileContents,
    });

    const asvsOnlyControls = controls.filter((c) => c.framework === "OWASP ASVS 5.0.0");
    const asvsInScopeControls = asvsOnlyControls.filter((c) => c.inScope);
    const totalStandardControls = ASVS5_LEVEL_TOTALS[targetLevel];
    const automatedStaticChecks = asvsOnlyControls.length;
    const inScopeStaticChecks = asvsInScopeControls.length;
    const notApplicableChecks = asvsOnlyControls.length - inScopeStaticChecks;
    const verifiedInCode = asvsInScopeControls.filter((c) => c.verdict === "verified").length;
    const needsWorkInCode = inScopeStaticChecks - verifiedInCode;
    const manualOrRuntimeReview = Math.max(0, totalStandardControls - automatedStaticChecks);

    const inScopeControls = controls.filter((c) => c.inScope);

    return {
        repoUrl: params.repoUrl,
        owner: params.owner,
        repo: params.repo,
        branch: params.branch,
        commitSha: params.commitSha,
        asvsLevel: targetLevel,
        verificationMode,
        scannedTreeCount: params.allPaths.length,
        inspectedFilesCount: entries.length,
        inspectedFiles: entries.map(([p]) => p),
        scannedAt: new Date().toISOString(),
        controls,
        risks,
        sbom,
        asvsCoverage: {
            targetLevel,
            totalStandardControls,
            automatedStaticChecks,
            inScopeStaticChecks,
            notApplicableChecks,
            verifiedInCode,
            needsWorkInCode,
            manualOrRuntimeReview,
        },
        summary: {
            controlsInScope: inScopeControls.length,
            controlsRequiredByRisks: inScopeControls.filter((c) => c.requirementSource === "risk_assessment").length,
            controlsNotApplicable: controls.filter((c) => !c.inScope).length,
            controlsVerified: inScopeControls.filter((c) => c.verdict === "verified").length,
            controlsPartial: inScopeControls.filter((c) => c.verdict === "partial").length,
            controlsNotFound: inScopeControls.filter((c) => c.verdict === "not_found").length,
            risksVerified: risks.filter((r) => r.verdict === "verified").length,
            risksPartial: risks.filter((r) => r.verdict === "partial").length,
            risksNotFound: risks.filter((r) => r.verdict === "not_found").length,
        },
    };
}

/**
 * Selects the highest-signal security/architecture files from a repo tree
 * so verification stays fast (<3s) and within GitHub API limits.
 */
export function selectHighSignalRepoFiles(allPaths: string[], maxFiles = 24): string[] {
    const priorityMatchers: RegExp[] = [
        /(^|\/)(sbom|bom|cyclonedx|spdx)[^/]*\.json$/i,
        /^package\.json$/i,
        /^packages\/[^/]+\/package\.json$/i,
        /(^|\/)(requirements[^/]*\.txt|go\.mod|Cargo\.toml)$/i,
        /^SECURITY\.md$/i,
        /^Dockerfile(\..+)?$/i,
        /^\.github\/workflows\/.+\.(yml|yaml)$/i,
        /(^|\/)(server_entry|server|app)\.(ts|js|py|go)$/i,
        /(^|\/)(trpc|auth|sso|oidc|session|cookie|crypto|encrypt|security|middleware|workspaceAccess|recordAccess|helmet|cors|rateLimit|upload|audit|guardrail)[^/]*\.(ts|js|py|go)$/i,
        /(^|\/)routers\/(threatModels|devProjects|auth|users|risks|evidence)\.(ts|js)$/i,
        /^(src\/)?(index|main)\.(ts|js|py|go)$/i,
    ];

    const picked: string[] = [];
    const seen = new Set<string>();

    for (const rx of priorityMatchers) {
        for (const p of allPaths) {
            if (picked.length >= maxFiles) break;
            if (seen.has(p)) continue;
            if (/node_modules|dist\/|build\/|\.min\.|\.map$|\.(png|jpg|jpeg|svg|pdf|ico|woff2?)$/i.test(p)) continue;
            if (rx.test(p)) {
                seen.add(p);
                picked.push(p);
            }
        }
        if (picked.length >= maxFiles) break;
    }

    return picked;
}

/**
 * Fetches live repository tree & high-signal files from GitHub REST API.
 */
export async function fetchGitHubRepoSnapshot(params: {
    repoUrl: string;
    branch?: string;
    githubToken?: string;
}): Promise<{
    owner: string;
    repo: string;
    branch: string;
    commitSha: string;
    allPaths: string[];
    fileContents: Record<string, string>;
}> {
    const parsed = parseGitHubRepoUrl(params.repoUrl);
    if (!parsed) {
        throw new Error("Invalid GitHub repository URL. Use https://github.com/owner/repo or owner/repo.");
    }

    const headers: Record<string, string> = {
        Accept: "application/vnd.github+json",
        "User-Agent": "GRCompliance-GitVerifier/1.0",
    };
    const token = params.githubToken?.trim() || process.env.GITHUB_TOKEN?.trim();
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const repoResp = await fetch(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}`, { headers });
    if (!repoResp.ok) {
        const msg = repoResp.status === 404
            ? "Repository not found or private (provide a GitHub Personal Access Token for private repos)."
            : repoResp.status === 403
              ? "GitHub API rate limit reached or token lacks repo read scope."
              : `GitHub API error (${repoResp.status})`;
        throw new Error(msg);
    }
    const repoJson: any = await repoResp.json();
    const branch = params.branch?.trim() || repoJson.default_branch || "main";

    const branchResp = await fetch(
        `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/branches/${encodeURIComponent(branch)}`,
        { headers }
    );
    if (!branchResp.ok) {
        throw new Error(`Branch "${branch}" not found in ${parsed.owner}/${parsed.repo}.`);
    }
    const branchJson: any = await branchResp.json();
    const commitSha = String(branchJson?.commit?.sha || "HEAD");
    const treeSha = String(branchJson?.commit?.commit?.tree?.sha || commitSha);

    const treeResp = await fetch(
        `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/git/trees/${encodeURIComponent(treeSha)}?recursive=1`,
        { headers }
    );
    if (!treeResp.ok) {
        throw new Error(`Unable to read repository file tree (${treeResp.status}).`);
    }
    const treeJson: any = await treeResp.json();
    const allPaths: string[] = Array.isArray(treeJson?.tree)
        ? treeJson.tree.filter((n: any) => n.type === "blob" && typeof n.path === "string").map((n: any) => n.path)
        : [];

    const targetFiles = selectHighSignalRepoFiles(allPaths, 24);
    const fileContents: Record<string, string> = {};

    await Promise.all(
        targetFiles.map(async (filePath) => {
            try {
                const rawResp = await fetch(
                    `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/contents/${filePath
                        .split("/")
                        .map(encodeURIComponent)
                        .join("/")}?ref=${encodeURIComponent(commitSha)}`,
                    {
                        headers: {
                            ...headers,
                            Accept: "application/vnd.github.raw+json",
                        },
                    }
                );
                if (rawResp.ok) {
                    const text = await rawResp.text();
                    fileContents[filePath] = text.slice(0, 60000);
                }
            } catch {
                // Skip unreadable individual files cleanly
            }
        })
    );

    return {
        owner: parsed.owner,
        repo: parsed.repo,
        branch,
        commitSha,
        allPaths,
        fileContents,
    };
}
