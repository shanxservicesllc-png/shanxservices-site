import {compare,lines,CATEGORIES} from './compare.js';
export function newProject() {
  return {schemaVersion:1,matcherVersion:1,agreementText:'',requestsText:'',inputRevision:0,comparison:null,
    terms:{chargesText:'',deliveryText:'',confirmation:null}};
}
export function isStale(project) {
  const c=project.comparison;
  return Boolean(c&&(c.inputRevision!==project.inputRevision||c.agreementSnapshot!==project.agreementText||c.requestsSnapshot!==project.requestsText));
}
export function hasTerms(project) {return Boolean(project.terms.chargesText.trim()||project.terms.deliveryText.trim());}
function classifications(project) {return project.comparison.results.map(row=>row.selectedCategory);}
export function termsConfirmed(project) {
  if (!hasTerms(project)) return true;
  const c=project.terms.confirmation;
  return Boolean(c&&project.comparison&&c.comparisonId===project.comparison.id&&
    c.chargesText===project.terms.chargesText&&c.deliveryText===project.terms.deliveryText&&
    JSON.stringify(c.classificationsSnapshot)===JSON.stringify(classifications(project)));
}
export function comparisonValid(project) {
  try {
    const c=project.comparison;
    if (project.schemaVersion!==1||project.matcherVersion!==1||!c||typeof c.id!=='string'||!c.id||
      !Number.isSafeInteger(project.inputRevision)||project.inputRevision<0||
      !Number.isSafeInteger(c.inputRevision)||c.inputRevision<0||
      typeof c.agreementSnapshot!=='string'||typeof c.requestsSnapshot!=='string'||!Array.isArray(c.results)) return false;
    const expected=compare(c.agreementSnapshot,c.requestsSnapshot);
    return c.results.length===expected.length&&c.results.every((row,index)=>{
      const e=expected[index];
      return row&&row.requestIndex===e.requestIndex&&row.requestText===e.requestText&&row.suggestedCategory===e.suggestedCategory&&
        row.explanation===e.explanation&&JSON.stringify(row.matchedBaselineIndices)===JSON.stringify(e.matchedBaselineIndices)&&
        CATEGORIES.includes(row.selectedCategory)&&typeof row.reviewed==='boolean';
    });
  } catch {return false;}
}
export function exportBlocker(project) {
  try {
    if(project.externalChange) return 'Project changed in another tab. Reload and review before exporting.';
    if(!lines(project.agreementText).length||!lines(project.requestsText).length) return 'Enter original agreement and new request line items.';
    if(!project.comparison) return 'Compare requests first.';
    if(isStale(project)) return 'STALE — inputs changed. Compare again, review new findings and reconfirm entered terms.';
    if(!comparisonValid(project)) return 'Comparison is invalid. Compare again and review the new findings.';
    if(!project.comparison.results.every(row=>row.reviewed)) return 'Review every classification before exporting.';
    if(!termsConfirmed(project)) return 'NEEDS RECONFIRMATION — confirm the current proposed charges and delivery changes.';
    return '';
  } catch {return 'Project data is invalid. Compare and review again.';}
}
export function canExport(project) {return exportBlocker(project)==='';}
function invalidate(project) {
  if(project.comparison) project.comparison.results.forEach(row=>row.reviewed=false);
  project.terms.confirmation=null;
}
export function changeInput(project,field,value) {
  if(!['agreementText','requestsText'].includes(field)||typeof value!=='string') throw new Error('Invalid input field.');
  if(project[field]===value) return;
  project[field]=value;project.inputRevision+=1;invalidate(project);
}
export function runComparison(project,id) {
  if(typeof id!=='string'||!id) throw new Error('A comparison identifier is required.');
  const results=compare(project.agreementText,project.requestsText);
  project.comparison={id,inputRevision:project.inputRevision,agreementSnapshot:project.agreementText,requestsSnapshot:project.requestsText,results};
  project.terms.confirmation=null;
}
function currentRow(project,index) {
  if(isStale(project)||!comparisonValid(project)) throw new Error('Compare requests again before reviewing.');
  const row=project.comparison.results[index];if(!row) throw new Error('Unknown request.');return row;
}
export function setCategory(project,index,category) {
  if(!CATEGORIES.includes(category)) throw new Error('Unknown category.');
  const row=currentRow(project,index);
  if(row.selectedCategory!==category){row.selectedCategory=category;row.reviewed=false;project.terms.confirmation=null;}
}
export function setReviewed(project,index,value) {
  if(typeof value!=='boolean') throw new Error('Invalid review state.');
  currentRow(project,index).reviewed=value;
  if(!value) project.terms.confirmation=null;
}
export function changeTerm(project,field,value) {
  if(!['chargesText','deliveryText'].includes(field)||typeof value!=='string') throw new Error('Invalid terms field.');
  if(project.terms[field]!==value){project.terms[field]=value;project.terms.confirmation=null;}
}
export function confirmTerms(project) {
  if(isStale(project)||!comparisonValid(project)||!project.comparison.results.every(row=>row.reviewed)) throw new Error('Compare and review all findings before confirming terms.');
  project.terms.confirmation={comparisonId:project.comparison.id,chargesText:project.terms.chargesText,
    deliveryText:project.terms.deliveryText,classificationsSnapshot:classifications(project)};
}
