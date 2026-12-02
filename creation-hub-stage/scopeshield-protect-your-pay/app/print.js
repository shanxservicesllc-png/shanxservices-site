import {buildDocument} from './document.js';
import {canExport} from './model.js';
const BLOCK='Change order unavailable — compare requests, review every finding and reconfirm entered terms before printing. DRAFT NOT AVAILABLE.';
function text(tag,value,className) {
  const el=document.createElement(tag);
  el.textContent=String(value);
  if(className)el.className=className;
  return el;
}
function group(parent,title,value) {
  const section=document.createElement('section');
  section.append(text('h2',title),text('div',value,'print-text'));
  parent.append(section);
}
export function renderPrint(project,target) {
  target.replaceChildren();
  if(!canExport(project)) {
    target.append(text('p',BLOCK,'blocked-print'));
    return false;
  }
  const d=buildDocument(project);
  target.append(text('h1',d.heading),text('p',d.notice));
  group(target,'Original Agreement',d.agreementText);
  group(target,'New Client Request',d.requestsText);
  const list=document.createElement('section');
  list.append(text('h2','Reviewed Findings'));
  d.findings.forEach((f,i)=>{
    const card=document.createElement('article');
    card.append(text('h3','Request '+(i+1)),text('div',f.request,'print-text'));
    card.append(text('p','Reviewed classification: '+f.category));
    card.append(text('p','Original suggestion: '+f.suggestion));
    card.append(text('p',f.corrected?'Classification corrected by freelancer; not client approval.':'Classification reviewed by freelancer; not client approval.'));
    card.append(text('p','Matching explanation (text suggestion): '+f.explanation));
    if(f.baseline.length) {
      card.append(text('h4','Original line references'));
      f.baseline.forEach(b=>card.append(text('p','Line '+b.number+': '+b.text,'print-text')));
    } else card.append(text('p','No original line match identified.'));
    if(f.category==='Uncertain')card.append(text('strong','UNRESOLVED — clarification is still needed.'));
    list.append(card);
  });
  target.append(list);
  group(target,'Proposed Additional Charges',d.charges);
  group(target,'Proposed Delivery Changes',d.delivery);
  target.append(text('p','Proposals only. Not client approved. This is a snapshot; it will not update automatically.','print-footer'));
  return true;
}
export function printDraft(project,target,invokePrint=()=>window.print()) {
  if(!renderPrint(project,target))throw Error(BLOCK);
  invokePrint();
}
export function attachPrintGuard(getProject,target) {
  const before=()=>{renderPrint(getProject(),target);};
  window.addEventListener('beforeprint',before);
  return ()=>window.removeEventListener('beforeprint',before);
}
