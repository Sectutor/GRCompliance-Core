import { z } from "zod";
import { router, adminProcedure } from "../trpc";
import {
  createMsspPartner,
  assignClientToPartner,
  getMsspPortfolioRollup,
  listMsspPartners,
  getPartnerBranding,
  updatePartnerBranding,
  applyPartnerBrandingToClients,
  verifyCustomDomainDns,
} from "../../lib/mssp/msspGovernanceService";

const partnerBrandingUpdateSchema = z.object({
  partnerId: z.number().default(1),
  name: z.string().max(150).optional(),
  appName: z.string().max(150).nullable().optional(),
  portalTitle: z.string().max(255).nullable().optional(),
  whiteLabelDomain: z.string().max(255).nullable().optional(),
  logoUrl: z.string().nullable().optional(),
  logoDarkUrl: z.string().nullable().optional(),
  faviconUrl: z.string().nullable().optional(),
  primaryColor: z.string().max(20).nullable().optional(),
  logoSize: z.number().min(50).max(200).nullable().optional(),
  sidebarBg: z.string().max(20).nullable().optional(),
  headingFont: z.string().max(100).nullable().optional(),
  bodyFont: z.string().max(100).nullable().optional(),
  baseFontSize: z.number().min(12).max(24).nullable().optional(),
  disableExternalFonts: z.boolean().optional(),
  hidePoweredBy: z.boolean().optional(),
  poweredByText: z.string().max(150).nullable().optional(),
  loginWelcomeTitle: z.string().max(255).nullable().optional(),
  loginWelcomeSubtitle: z.string().max(1000).nullable().optional(),
  supportEmail: z.string().max(255).nullable().optional(),
  supportUrl: z.string().max(512).nullable().optional(),
  privacyUrl: z.string().max(512).nullable().optional(),
  termsUrl: z.string().max(512).nullable().optional(),
  emailSenderName: z.string().max(150).nullable().optional(),
  emailSenderAddress: z.string().max(255).nullable().optional(),
  reportFooterText: z.string().max(500).nullable().optional(),
  isInstanceDefault: z.boolean().optional(),
});

export const msspRouter = router({
  /**
   * List all MSSP Partners
   */
  listPartners: adminProcedure.query(async () => {
    return listMsspPartners();
  }),

  /**
   * Create MSSP Partner Account
   */
  createPartner: adminProcedure
    .input(
      z.object({
        name: z.string(),
        whiteLabelDomain: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const partner = await createMsspPartner(input.name, input.whiteLabelDomain);
      return { success: true, partner };
    }),

  /**
   * Get Partner White-Label Branding
   */
  getPartnerBranding: adminProcedure
    .input(z.object({ partnerId: z.number().default(1) }).optional())
    .query(async ({ input }) => {
      return getPartnerBranding(input?.partnerId ?? 1);
    }),

  /**
   * Save Partner White-Label Branding
   */
  updatePartnerBranding: adminProcedure
    .input(partnerBrandingUpdateSchema)
    .mutation(async ({ input }) => {
      const { partnerId, ...updates } = input;
      const branding = await updatePartnerBranding(partnerId, updates);
      return { success: true, branding };
    }),

  /**
   * Cascade Partner Branding to All Managed Clients (or selected clientIds)
   */
  applyBrandingToClients: adminProcedure
    .input(
      z.object({
        partnerId: z.number().default(1),
        clientIds: z.array(z.number()).optional(),
      })
    )
    .mutation(async ({ input }) => {
      const result = await applyPartnerBrandingToClients(input.partnerId, input.clientIds);
      return { success: true, ...result };
    }),

  /**
   * Verify DNS records (A / CNAME) for a custom white-label domain
   */
  verifyCustomDomain: adminProcedure
    .input(z.object({ domain: z.string().min(3).max(255) }))
    .mutation(async ({ input }) => {
      return verifyCustomDomainDns(input.domain);
    }),

  /**
   * Assign Client Organization to Partner
   */
  assignClient: adminProcedure
    .input(
      z.object({
        partnerId: z.number(),
        clientId: z.number(),
      })
    )
    .mutation(async ({ input }) => {
      await assignClientToPartner(input.partnerId, input.clientId);
      return { success: true };
    }),

  /**
   * Fetch Multi-Tenant Portfolio Risk & Compliance Rollup
   */
  getPortfolioRollup: adminProcedure
    .input(z.object({ partnerId: z.number().default(1) }))
    .query(async ({ input }) => {
      const rollup = await getMsspPortfolioRollup(input.partnerId);
      return rollup;
    }),
});
