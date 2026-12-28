import { ui } from "@/i18n/ui";
/**
 * License Test Page
 * 
 * Simple page to test the license validation system
 */

import React from 'react';
import { LicenseTest } from '@/components/license/LicenseTest';

const LicenseTestPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight">{ui("licenseValidationTest")}</h1>
          <p className="text-muted-foreground">
            {ui("testPageForTheGrcomplianceLicenseValidationSystem")}
          </p>
        </div>
        
        <LicenseTest />
        
        <div className="mt-8 p-6 border rounded-lg bg-muted/50">
          <h2 className="text-xl font-semibold mb-4">{ui("testingInstructions")}</h2>
          <div className="space-y-3">
            <div>
              <h3 className="font-medium">{ui("communityEditionDefault")}</h3>
              <p className="text-sm text-muted-foreground">
                {ui("set2")} <code className="bg-muted px-1 rounded">{ui("viteEnablePremiumFalse")}</code> {ui("orDonTSetIt")}
              </p>
            </div>
            <div>
              <h3 className="font-medium">{ui("enterpriseEdition")}</h3>
              <p className="text-sm text-muted-foreground">
                {ui("set2")} <code className="bg-muted px-1 rounded">{ui("viteEnablePremiumTrue")}</code> and <code className="bg-muted px-1 rounded">{ui("viteLicenseKeyPlaceholder")}</code>
              </p>
            </div>
            <div>
              <h3 className="font-medium">{ui("trialEdition")}</h3>
              <p className="text-sm text-muted-foreground">
                {ui("set2")} <code className="bg-muted px-1 rounded">{ui("viteEnablePremiumTrue")}</code> {ui("withoutALicenseKey")}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LicenseTestPage;