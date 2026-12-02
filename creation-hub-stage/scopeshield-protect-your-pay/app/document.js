import {canExport,exportBlocker} from './model.js';
import {lines} from './compare.js';
export function buildDocument(project) {
  if(!canExport(project)) throw new Error(exportBlocker(project));
  const baseline=lines(project.agreementText);
  return {
    heading:'DRAFT | NOT CLIENT APPROVED',
    notice:'For discussion and human review only. This document does not establish client acceptance, payment owed or contractual enforceability.',
    agreementText:project.agreementText,requestsText:project.requestsText,
    findings:project.comparison.results.map(row=>({
      request:row.requestText,category:row.selectedCategory,suggestion:row.suggestedCategory,
      explanation:row.explanation,baseline:row.matchedBaselineIndices.map(i=>({number:i+1,text:baseline[i]})),
      corrected:row.selectedCategory!==row.suggestedCategory
    })),
    charges:project.terms.chargesText.trim()?project.terms.chargesText:'Not specified',
    delivery:project.terms.deliveryText.trim()?project.terms.deliveryText:'Not specified'
  };
}
