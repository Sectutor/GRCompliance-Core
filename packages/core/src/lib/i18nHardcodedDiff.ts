/**
 * Diff ratchet for new hardcoded UI copy.
 * Existing debt stays green. A new or changed user-facing string in the
 * scanned trees must be a t() call or carry an i18n-ignore comment with a reason.
 * A static landing HTML file can opt out of that commit with an
 * i18n-ignore-file comment when the page has no t() runtime. Later edits
 * are still scanned, because the marker has to be part of the added diff.
 */

export const HARDCODED_SCOPES = [
    "packages/core/src/pages/",
    "packages/core/src/components/",
    "packages/premium/src/",
    "packages/landing/",
];

const COPY_PROPS = "label|title|placeholder|description|subtitle|heading|aria-label|alt|helperText|emptyTitle|emptyDescription";

export type HardcodedViolation = {
    file: string;
    value: string;
    line: string;
};

function inScope(file: string): boolean {
    if (!HARDCODED_SCOPES.some((scope) => file.startsWith(scope))) return false;
    if (/\.(test|spec)\.[tj]sx?$/.test(file)) return false;
    if (file.includes("/__tests__/")) return false;
    // Self-contained English course player. The published HTML is copied verbatim.
    if (file === "packages/landing/course/index.html") return false;
    return true;
}

function isUserFacing(value: string): boolean {
    const trimmed = value.trim();
    if (trimmed.length < 2) return false;
    if (!/[A-Za-z]/.test(trimmed)) return false;
    if (/^https?:\/\//.test(trimmed)) return false;
    if (/^[/#@]/.test(trimmed)) return false;
    if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) return false;
    if (/^\{\{.*\}\}$/.test(trimmed)) return false;
    // Paths, ids, icon names, and single camelCase or snake tokens.
    if (!/\s/.test(trimmed) && /^[\w./:-]+$/.test(trimmed) && /[/_.:-]/.test(trimmed)) return false;
    if (/^[a-z][a-zA-Z0-9]*$/.test(trimmed)) return false;
    if (/^[a-z0-9_]+$/.test(trimmed)) return false;
    return true;
}

function hasIgnore(line: string, previous: string): boolean {
    return /i18n-ignore\s*:\s*[A-Za-z0-9][^*/\n]{2,}/.test(line)
        || /i18n-ignore\s*:\s*[A-Za-z0-9][^*/\n]{2,}/.test(previous);
}

const LANDING_FILE_IGNORE = /<!--\s*i18n-ignore-file:\s*[A-Za-z0-9][^>\n]{2,}?\s*-->/;

function landingFilesIgnoredInDiff(diff: string): Set<string> {
    const ignored = new Set<string>();
    let file = "";
    for (const rawLine of diff.split("\n")) {
        const header = rawLine.match(/^diff --git a\/(.+?) b\//);
        if (header) {
            file = header[1];
            continue;
        }
        if (!rawLine.startsWith("+") || rawLine.startsWith("+++")) continue;
        if (!file.startsWith("packages/landing/") || !file.endsWith(".html")) continue;
        if (LANDING_FILE_IGNORE.test(rawLine.slice(1))) ignored.add(file);
    }
    return ignored;
}

export function scanDiff(diff: string): HardcodedViolation[] {
    const violations: HardcodedViolation[] = [];
    const ignoredLandingFiles = landingFilesIgnoredInDiff(diff);
    let file = "";
    let scoped = false;
    let previous = "";
    const propPattern = new RegExp(String.raw`\b(?:${COPY_PROPS})\s*[:=]\s*(['"\`])([^'"\`\n]+)\1`, "g");
    const jsxPattern = />([^<>{}]*[A-Za-z][^<>{}]*)</g;

    for (const rawLine of diff.split("\n")) {
        const header = rawLine.match(/^diff --git a\/(.+?) b\//);
        if (header) {
            file = header[1];
            scoped = inScope(file) && !ignoredLandingFiles.has(file);
            previous = "";
            continue;
        }
        if (!scoped) continue;
        if (!rawLine.startsWith("+") || rawLine.startsWith("+++")) {
            if (!rawLine.startsWith("-") && !rawLine.startsWith("\\")) previous = rawLine;
            continue;
        }
        const text = rawLine.slice(1);
        if (hasIgnore(text, previous)) {
            previous = text;
            continue;
        }
        if (/^\s*(\/\/|\*|\/\*)/.test(text)) {
            previous = text;
            continue;
        }

        const seen = new Set<string>();
        const report = (value: string) => {
            const trimmed = value.trim();
            if (!isUserFacing(trimmed) || seen.has(trimmed)) return;
            seen.add(trimmed);
            violations.push({ file, value: trimmed, line: text.trim() });
        };

        for (const match of text.matchAll(jsxPattern)) {
            const before = text.slice(0, match.index ?? 0);
            if (/[tT]\s*\(\s*$/.test(before)) continue;
            report(match[1]);
        }

        for (const match of text.matchAll(propPattern)) {
            const before = text.slice(0, match.index ?? 0);
            if (/(?:\bt|\bi18n\.t)\s*\(\s*$/.test(before)) continue;
            report(match[2]);
        }

        const trimmedLine = text.trim();
        if (
            /^[A-Z][^`{}<>;=()]*\s+\S+[^`{}<>;=()]*$/.test(trimmedLine)
            && !/^(import|export|const|let|return|function|type|interface)\b/.test(trimmedLine)
        ) {
            report(trimmedLine);
        }

        previous = text;
    }

    return violations;
}

export function formatViolations(violations: HardcodedViolation[]): string {
    return violations
        .map((item) => `${item.file}: "${item.value}"\n  ${item.line}`)
        .join("\n");
}
