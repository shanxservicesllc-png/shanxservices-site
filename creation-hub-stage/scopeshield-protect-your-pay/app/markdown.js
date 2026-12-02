import {buildDocument} from './document.js';
export function literalBlock(text) {
  text=String(text);
  const longest=Math.max(0,...(text.match(/`+/g)||[]).map(run=>run.length));
  const fence='`'.repeat(Math.max(3,longest+1));
  return fence+'\n'+text+'\n'+fence;
}
export function markdownDocument(doc) {
  const sections=['# '+doc.heading,doc.notice,
    '## Original Agreement',literalBlock(doc.agreementText),
    '## New Client Request',literalBlock(doc.requestsText),'## Reviewed Findings'];
  doc.findings.forEach((row,index)=>{
    sections.push('### Request '+(index+1),literalBlock(row.request),
      '**Reviewed classification:** '+row.category,
      '**Original suggestion:** '+row.suggestion,
      row.corrected?'Classification corrected by freelancer; not client approval.':'Classification reviewed by freelancer; not client approval.',
      '**Matching explanation (text suggestion):**',literalBlock(row.explanation));
    if(row.baseline.length) {
      sections.push('**Original line references:**');
      row.baseline.forEach(item=>sections.push('Line '+item.number,literalBlock(item.text)));
    } else sections.push('No original line match identified.');
    if(row.category==='Uncertain')sections.push('**UNRESOLVED — clarification is still needed.**');
  });
  sections.push('## Proposed Additional Charges',literalBlock(doc.charges),
    '## Proposed Delivery Changes',literalBlock(doc.delivery),
    'Proposals only. Not client approved. This file is a snapshot and does not update when the project changes.');
  return sections.join('\n\n')+'\n';
}
export function exportMarkdown(project) {return markdownDocument(buildDocument(project));}
export function downloadMarkdown(project) {
  const text=exportMarkdown(project);
  const url=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='scopeshield-draft.md';document.body.append(link);
  try {link.click();} finally {link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
}
