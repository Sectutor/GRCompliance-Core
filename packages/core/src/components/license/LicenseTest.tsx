import { ui } from "@/i18n/ui";
/**
 * Test component to verify license validation system works
 */

import React from 'react';
import { useLicense, FEATURES } from '@/lib/license/index';
import { PremiumSlotEnhanced } from '../PremiumSlotEnhanced';
import { LicenseProtectedButton } from './LicenseProtectedButton';
import { UpgradePrompt } from './UpgradePrompt';

export const LicenseTest: React.FC = () => {
  const { 
    hasFeature, 
    getLicenseType, 
    isCommunityEdition, 
    isEnterpriseEdition, 
    isTrialEdition 
  } = useLicense();
  
  const licenseType = getLicenseType();
  const isCommunity = isCommunityEdition();
  const isEnterprise = isEnterpriseEdition();
  const isTrial = isTrialEdition();
  
  return (
    <div className="p-6 space-y-6 max-w-4xl mx-auto">
      <div className="bg-card border rounded-lg p-6">
        <h2 className="text-2xl font-bold mb-4">{ui("licenseValidationSystemTest")}</h2>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className={`p-4 rounded-lg ${isCommunity ? 'bg-blue-50 border-blue-200' : 'bg-muted'}`}>
            <h3 className="font-semibold mb-2">{ui("communityEdition")}</h3>
            <p className="text-sm">{ui("agplv3FreeOpenSource")}</p>
            <div className="mt-2 text-xs font-medium">
              Status: {isCommunity ? ui("active2") : ui("inactive")}
            </div>
          </div>
          
          <div className={`p-4 rounded-lg ${isEnterprise ? 'bg-green-50 border-green-200' : 'bg-muted'}`}>
            <h3 className="font-semibold mb-2">{ui("enterpriseEdition")}</h3>
            <p className="text-sm">{ui("commercialLicense")}</p>
            <div className="mt-2 text-xs font-medium">
              Status: {isEnterprise ? ui("active2") : ui("inactive")}
            </div>
          </div>
          
          <div className={`p-4 rounded-lg ${isTrial ? 'bg-amber-50 border-amber-200' : 'bg-muted'}`}>
            <h3 className="font-semibold mb-2">{ui("trialEdition")}</h3>
            <p className="text-sm">{ui("limitedTimeTrial")}</p>
            <div className="mt-2 text-xs font-medium">
              Status: {isTrial ? ui("active2") : ui("inactive")}
            </div>
          </div>
        </div>
        
        <div className="space-y-4">
          <div className="p-4 border rounded-lg">
            <h3 className="font-semibold mb-2">{ui("featureChecks")}</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <div className={`p-2 rounded text-sm ${hasFeature(FEATURES.AI_EVIDENCE_ANALYSIS) ? 'bg-green-100' : 'bg-red-100'}`}>
                {ui("aiEvidenceAnalysis2")} {hasFeature(FEATURES.AI_EVIDENCE_ANALYSIS) ? '✓' : '✗'}
              </div>
              <div className={`p-2 rounded text-sm ${hasFeature(FEATURES.AI_RISK_TRIAGE) ? 'bg-green-100' : 'bg-red-100'}`}>
                {ui("aiRiskTriage")} {hasFeature(FEATURES.AI_RISK_TRIAGE) ? '✓' : '✗'}
              </div>
              <div className={`p-2 rounded text-sm ${hasFeature(FEATURES.WHITE_LABEL_BRANDING) ? 'bg-green-100' : 'bg-red-100'}`}>
                White-label: {hasFeature(FEATURES.WHITE_LABEL_BRANDING) ? '✓' : '✗'}
              </div>
              <div className={`p-2 rounded text-sm ${hasFeature(FEATURES.ENTERPRISE_SCALABILITY) ? 'bg-green-100' : 'bg-red-100'}`}>
                {ui("enterpriseScale2")} {hasFeature(FEATURES.ENTERPRISE_SCALABILITY) ? '✓' : '✗'}
              </div>
            </div>
          </div>
          
          <div className="p-4 border rounded-lg">
            <h3 className="font-semibold mb-2">{ui("premiumslotenhancedTest")}</h3>
            <PremiumSlotEnhanced
              featureId="ai.evidence_analysis"
              title={ui("aiEvidenceAnalysis")}
              description={ui("testOfTheEnhancedPremiumSlotComponent")}
              requiredFeatures={FEATURES.AI_EVIDENCE_ANALYSIS}
            >
              <div className="p-4 bg-green-50 border border-green-200 rounded">
                <p className="text-green-800">{ui("thisContentWouldShowIfYouHadThe")}</p>
              </div>
            </PremiumSlotEnhanced>
          </div>
          
          <div className="p-4 border rounded-lg">
            <h3 className="font-semibold mb-2">{ui("licenseprotectedbuttonTest")}</h3>
            <div className="space-x-4">
              <LicenseProtectedButton
                feature={FEATURES.AI_EVIDENCE_ANALYSIS}
                onClick={() => alert('AI Analysis clicked!')}
              >
                {ui("analyzeWithAi")}
              </LicenseProtectedButton>
              
              <LicenseProtectedButton
                feature={FEATURES.WHITE_LABEL_BRANDING}
                variant="outline"
                onClick={() => alert('White-label clicked!')}
              >
                {ui("customizeBranding")}
              </LicenseProtectedButton>
            </div>
          </div>
          
          <div className="p-4 border rounded-lg">
            <h3 className="font-semibold mb-2">{ui("upgradepromptTest")}</h3>
            <UpgradePrompt
              trigger={
                <button className="px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90">
                  {ui("testUpgradePrompt")}
                </button>
              }
              featureId="ai.evidence_analysis"
              featureName={ui("aiEvidenceAnalysis")}
              featureDescription={ui("testDescriptionOfTheAiFeature")}
            />
          </div>
        </div>
        
        <div className="mt-6 p-4 bg-muted rounded-lg">
          <h3 className="font-semibold mb-2">{ui("environmentVariables")}</h3>
          <div className="text-sm font-mono space-y-1">
            <div>VITE_ENABLE_PREMIUM: {import.meta.env.VITE_ENABLE_PREMIUM || 'not set'}</div>
            <div>VITE_LICENSE_KEY: {import.meta.env.VITE_LICENSE_KEY ? ui("set") : ui("notSet")}</div>
            <div>{ui("licenseType")} {licenseType}</div>
          </div>
        </div>
      </div>
    </div>
  );
};