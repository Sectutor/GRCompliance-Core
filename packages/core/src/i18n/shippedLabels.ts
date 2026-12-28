import i18n from "./config";
import { showStoredProductText } from "./productCatalogStore";

type LocaleCode = "de" | "fr" | "nl" | "es" | "it" | "pl" | "sv";
type Pack = Record<LocaleCode, string>;

/**
 * System copy shipped with the product, keyed by a stable id.
 * A stored English title is the fallback key for rows that were seeded
 * before the id was available. Customer-typed text is not in this table.
 */
export const SHIPPED_LABEL_PACKS: Record<string, Pack> = {
    "control:21(2)(f)": {
        de: "Wirksamkeitsüberwachung",
        fr: "Suivi de l'efficacité",
        nl: "Effectiviteitsbewaking",
        es: "Seguimiento de la eficacia",
        it: "Monitoraggio dell'efficacia",
        pl: "Monitorowanie skuteczności",
        sv: "Uppföljning av effektivitet",
    },
    "control:21(2)(h)": {
        de: "Kryptographie und Verschlüsselung",
        fr: "Cryptographie et chiffrement",
        nl: "Cryptografie en versleuteling",
        es: "Criptografía y cifrado",
        it: "Crittografia e cifratura",
        pl: "Kryptografia i szyfrowanie",
        sv: "Kryptografi och kryptering",
    },
    "control:DE.CM-01": {
        de: "Kontinuierliche Überwachung",
        fr: "Surveillance continue",
        nl: "Continue bewaking",
        es: "Supervisión continua",
        it: "Monitoraggio continuo",
        pl: "Ciągłe monitorowanie",
        sv: "Kontinuerlig övervakning",
    },
    "control:NIS2-ART21-8": {
        de: "Einsatz von Kryptographie und Verschlüsselung",
        fr: "Usage de la cryptographie et du chiffrement",
        nl: "Gebruik van cryptografie en versleuteling",
        es: "Uso de criptografía y cifrado",
        it: "Uso di crittografia e cifratura",
        pl: "Stosowanie kryptografii i szyfrowania",
        sv: "Användning av kryptografi och kryptering",
    },
    "template:cryptography-and-encryption": {
        de: "Kryptographie und Verschlüsselung",
        fr: "Cryptographie et chiffrement",
        nl: "Cryptografie en versleuteling",
        es: "Criptografía y cifrado",
        it: "Crittografia e cifratura",
        pl: "Kryptografia i szyfrowanie",
        sv: "Kryptografi och kryptering",
    },
    "template:cryptography-policy": {
        de: "Kryptographierichtlinie",
        fr: "Politique de cryptographie",
        nl: "Cryptografiebeleid",
        es: "Política de criptografía",
        it: "Politica di crittografia",
        pl: "Polityka kryptografii",
        sv: "Kryptografipolicy",
    },
    "template:logging-monitoring-policy": {
        de: "Richtlinie zu Protokollierung und Überwachung",
        fr: "Politique de journalisation et de surveillance",
        nl: "Beleid voor logging en bewaking",
        es: "Política de registro y supervisión",
        it: "Politica di registrazione e monitoraggio",
        pl: "Polityka rejestrowania i monitorowania",
        sv: "Policy för loggning och övervakning",
    },
    "measure:access-control": {
        de: "Zugriffskontrolle und Identität",
        fr: "Contrôle d'accès et identité",
        nl: "Toegangsbeheer en identiteit",
        es: "Control de acceso e identidad",
        it: "Controllo degli accessi e identità",
        pl: "Kontrola dostępu i tożsamość",
        sv: "Åtkomstkontroll och identitet",
    },
    "evidence:hygiene-training": {
        de: "Abschluss der Sicherheitsschulung",
        fr: "Achèvement de la sensibilisation à la sécurité",
        nl: "Afronding van de beveiligingsbewustwording",
        es: "Finalización de la concienciación en seguridad",
        it: "Completamento della sensibilizzazione alla sicurezza",
        pl: "Ukończenie szkolenia z bezpieczeństwa",
        sv: "Genomförd säkerhetsmedvetenhet",
    },
    "doc:crypto-key-standard": {
        de: "Standard für Kryptographie und Schlüsselverwaltung",
        fr: "Norme de cryptographie et de gestion des clés",
        nl: "Norm voor cryptografie en sleutelbeheer",
        es: "Norma de criptografía y gestión de claves",
        it: "Standard di crittografia e gestione delle chiavi",
        pl: "Standard kryptografii i zarządzania kluczami",
        sv: "Standard för kryptografi och nyckelhantering",
    },
    "cmmc:AU-L2-3.3.9:0": {
        de: "Verwaltung der Protokollierung getrennt",
        fr: "Administration de la journalisation séparée",
        nl: "Beheer van logging gescheiden",
        es: "Administración del registro segregada",
        it: "Amministrazione della registrazione separata",
        pl: "Rozdzielone administrowanie rejestrowaniem",
        sv: "Separat administration av loggning",
    },
    "cmmc:CA-L2-3.12.1:0": {
        de: "Überwachungsabdeckung nachgewiesen",
        fr: "Couverture de surveillance démontrée",
        nl: "Bewakingsdekking aangetoond",
        es: "Cobertura de supervisión evidenciada",
        it: "Copertura del monitoraggio dimostrata",
        pl: "Wykazany zakres monitorowania",
        sv: "Övervakningstäckning belagd",
    },
    "article21:h": {
        de: "H – Kryptographie",
        fr: "H – Cryptographie",
        nl: "H – Cryptografie",
        es: "H – Criptografía",
        it: "H – Crittografia",
        pl: "H – Kryptografia",
        sv: "H – Kryptografi",
    },
};

export const SHIPPED_LABEL_ENGLISH: Record<string, string> = {
    "control:21(2)(f)": "Effectiveness Monitoring",
    "control:21(2)(h)": "Cryptography & Encryption",
    "control:DE.CM-01": "Continuous Monitoring",
    "control:NIS2-ART21-8": "Use of Cryptography and Encryption",
    "template:cryptography-and-encryption": "Cryptography & Encryption",
    "template:cryptography-policy": "Cryptography Policy",
    "template:logging-monitoring-policy": "Logging and Monitoring Policy",
    "measure:access-control": "Access control & identity",
    "evidence:hygiene-training": "Security awareness completion",
    "doc:crypto-key-standard": "Cryptography & Key Management Standard",
    "cmmc:AU-L2-3.3.9:0": "Logging administration segregated",
    "cmmc:CA-L2-3.12.1:0": "Monitoring coverage evidenced",
    "article21:h": "H - Cryptography",
};

const BY_ID = SHIPPED_LABEL_PACKS;
const BY_TEXT: Record<string, Pack> = {};
for (const [id, english] of Object.entries(SHIPPED_LABEL_ENGLISH)) {
    const pack = BY_ID[id];
    if (pack) BY_TEXT[english] = pack;
}

const EXTRA: Record<string, Pack> = {
    "Access control policy governing identity, authentication and authorisation across information systems and data, including privileged access and access reviews.": {
        de: "Richtlinie zur Zugriffskontrolle für Identität, Authentisierung und Autorisierung in Informationssystemen und Daten, einschließlich privilegierter Zugriffe und Zugriffsprüfungen.",
        fr: "Politique de contrôle d'accès régissant l'identité, l'authentification et l'autorisation dans les systèmes d'information et les données, y compris les accès privilégiés et les revues d'accès.",
        nl: "Beleid voor toegangsbeheer over identiteit, authenticatie en autorisatie in informatiesystemen en gegevens, inclusief geprivilegieerde toegang en toegangsbeoordelingen.",
        es: "Política de control de acceso que rige la identidad, la autenticación y la autorización en los sistemas de información y los datos, incluido el acceso privilegiado y las revisiones de acceso.",
        it: "Politica di controllo degli accessi che regola identità, autenticazione e autorizzazione nei sistemi informativi e nei dati, compresi gli accessi privilegiati e le revisioni degli accessi.",
        pl: "Polityka kontroli dostępu obejmująca tożsamość, uwierzytelnianie i autoryzację w systemach informacyjnych i danych, w tym dostęp uprzywilejowany i przeglądy dostępu.",
        sv: "Policy för åtkomstkontroll som styr identitet, autentisering och behörighet i informationssystem och data, inklusive privilegierad åtkomst och åtkomstgranskningar.",
    },
    Covered: {
        de: "Abgedeckt",
        fr: "Couvert",
        nl: "Gedekt",
        es: "Cubierto",
        it: "Coperto",
        pl: "Pokryty",
        sv: "Täckt",
    },
    Expiring: {
        de: "Läuft ab",
        fr: "Expire bientôt",
        nl: "Verloopt",
        es: "Por caducar",
        it: "In scadenza",
        pl: "Wygasa",
        sv: "Löper ut",
    },
    "Effectiveness KPI dashboard": {
        de: "Wirksamkeitskennzahlen",
        fr: "Tableau des indicateurs d'efficacité",
        nl: "Dashboard voor effectiviteitsindicatoren",
        es: "Panel de indicadores de eficacia",
        it: "Cruscotto degli indicatori di efficacia",
        pl: "Panel wskaźników skuteczności",
        sv: "Instrumentpanel för effektivitet",
    },
    "Supply chain security": {
        de: "Sicherheit der Lieferkette",
        fr: "Sécurité de la chaîne d'approvisionnement",
        nl: "Beveiliging van de toeleveringsketen",
        es: "Seguridad de la cadena de suministro",
        it: "Sicurezza della catena di fornitura",
        pl: "Bezpieczeństwo łańcucha dostaw",
        sv: "Säkerhet i leveranskedjan",
    },
    "Enterprise Customer": {
        de: "Unternehmenskunde",
        fr: "Client entreprise",
        nl: "Zakelijke klant",
        es: "Cliente de empresa",
        it: "Cliente aziendale",
        pl: "Klient biznesowy",
        sv: "Företagskund",
    },
};
Object.assign(BY_TEXT, EXTRA);

function localeCode(): string {
    const code = (i18n.language || "en").trim().toLowerCase().split("-")[0];
    return code || "en";
}

/** System title for a stable id, with the stored English sentence as fallback. */
export function shippedLabel(id: string | null | undefined, english: string | null | undefined): string {
    const text = (english ?? "").trim();
    const code = localeCode();
    if (code === "en") return text;
    if (id) {
        const fromFile = showStoredProductText(code, id, text);
        if (fromFile !== text) return fromFile;
    }
    const pack = (id && BY_ID[id]) || BY_TEXT[text];
    return (pack as Record<string, string> | undefined)?.[code] || text;
}
