import {CATEGORIES,lines} from './compare.js';
import {newProject,changeInput,runComparison,setCategory,setReviewed,changeTerm,confirmTerms,
  canExport,exportBlocker,isStale,hasTerms,termsConfirmed,comparisonValid} from './model.js';
import {example} from './example.js';
import {downloadMarkdown} from './markdown.js';
import {STORAGE_KEY,restoreProject,saveProject,clearSavedProject} from './storage.js';
import {renderPrint,printDraft,attachPrintGuard} from './print.js';

const $=id=>document.getElementById(id);
const storage={
  getItem:key=>window.localStorage.getItem(key),
  setItem:(key,value)=>window.localStorage.setItem(key,value),
  removeItem:key=>window.localStorage.removeItem(key)
};
const restored=restoreProject(storage);
let project=restored.project;
let recoveryHold=restored.needsRecovery;
let saveMessage=restored.warning||'One project, stored only in this browser. Clearing browser data may erase it.';
let saveProblem=recoveryHold||/cannot|damaged|incompatible/i.test(restored.warning);
let sequence=0;
project.externalChange=false;
function element(tag,text,className) {
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  if(className)node.className=className;
  return node;
}
function persist() {
  if(project.externalChange){
    saveMessage='Another tab changed this project. Edits in this tab are not saved to prevent overwriting the newer version. Reload and review.';
    saveProblem=true;
    return;
  }
  const result=saveProject(storage,project);
  saveMessage=result.message;
  saveProblem=!result.ok;
  recoveryHold=false;
}
function runAction(action) {
  try {
    action();
    $('validation').hidden=true;
    $('action-status').textContent='';
    persist();
  } catch(error) {
    $('validation').textContent=error.message;
    $('validation').hidden=false;
  }
  render();
}
function renderRows() {
  const container=$('results');
  container.replaceChildren();
  if(!project.comparison) {
    container.append(element('div','Start with your agreement and a new request, or load the fictional example.','empty-state'));
    return;
  }
  const stale=isStale(project);
  const baseline=lines(project.comparison.agreementSnapshot);
  project.comparison.results.forEach((row,index)=>{
    const article=element('article',undefined,'finding');
    const head=element('div',undefined,'finding-head');
    head.append(element('span','REQUEST '+String(index+1).padStart(2,'0'),'request-number'),element('h3',row.requestText));
    article.append(head,element('p','Text suggestion: '+row.suggestedCategory,'suggestion'),
      element('p',row.explanation,'explanation'));
    const matches=element('div',undefined,'matches');
    matches.append(element('strong','ORIGINAL LINE REFERENCES'));
    if(row.matchedBaselineIndices.length)row.matchedBaselineIndices.forEach(i=>matches.append(element('p',(i+1)+'. '+baseline[i])));
    else matches.append(element('p','No original line match identified.'));
    article.append(matches);
    const controls=element('div',undefined,'finding-controls'),choice=element('div');
    const label=element('label','Your classification');
    label.htmlFor='category-'+index;
    const select=element('select');
    select.id='category-'+index;
    select.disabled=stale||project.externalChange;
    CATEGORIES.forEach(value=>{const option=element('option',value);option.value=value;select.append(option);});
    select.value=row.selectedCategory;
    select.addEventListener('change',()=>{
      runAction(()=>setCategory(project,index,select.value));
      $('category-'+index)?.focus();
    });
    choice.append(label,select);
    const review=element('label',undefined,'review-label'),checkbox=element('input');
    checkbox.type='checkbox';
    checkbox.id='review-'+index;
    checkbox.checked=row.reviewed;
    checkbox.disabled=stale||project.externalChange;
    review.htmlFor=checkbox.id;
    review.append(checkbox,element('span','I reviewed request '+(index+1)));
    checkbox.addEventListener('change',()=>{
      runAction(()=>setReviewed(project,index,checkbox.checked));
      $('review-'+index)?.focus();
    });
    controls.append(choice,review);
    article.append(controls);
    container.append(article);
  });
}
function render() {
  renderRows();
  const c=project.comparison,stale=isStale(project),eligible=canExport(project);
  const reviewed=c?c.results.filter(row=>row.reviewed).length:0;
  $('review-count').textContent=c?reviewed+' / '+c.results.length+' reviewed':'No comparison yet';
  const state=$('comparison-state');
  state.className='state-note'+(stale||project.externalChange?' warning':eligible?' ready':'');
  state.textContent=project.externalChange?'Another tab changed this project. Reload to review current saved work; exports are blocked.':
    stale?'STALE — inputs changed. Compare Requests again, review new findings and reconfirm entered terms.':
    eligible?'Current comparison reviewed. Your draft is ready for discussion, not client approved.':
    c?'Review each suggestion, correct its classification if needed, then mark the request reviewed.':
    'Your results will appear here after you compare both inputs.';
  $('terms-status').textContent=!hasTerms(project)?'No proposed terms entered. Blank terms remain unspecified.':
    termsConfirmed(project)&&!stale?'Current proposed terms confirmed by you, not the client.':
    'NEEDS RECONFIRMATION — review the current findings and confirm these proposed terms.';
  $('confirm-terms').disabled=!hasTerms(project)||stale||project.externalChange||
    !comparisonValid(project)||!c?.results.every(row=>row.reviewed);
  $('download').disabled=!eligible;
  $('print').disabled=!eligible;
  $('export-status').textContent=exportBlocker(project)||'Current findings and entered terms are reviewed. Download or print a draft for discussion.';
  $('save-status').textContent=saveMessage;
  $('save-status').className=saveProblem?'session-note warning':'session-note';
  renderPrint(project,$('print-document'));
}
$('agreement').value=project.agreementText;
$('requests').value=project.requestsText;
$('charges').value=project.terms.chargesText;
$('delivery').value=project.terms.deliveryText;
$('agreement').addEventListener('input',()=>runAction(()=>changeInput(project,'agreementText',$('agreement').value)));
$('requests').addEventListener('input',()=>runAction(()=>changeInput(project,'requestsText',$('requests').value)));
$('charges').addEventListener('input',()=>runAction(()=>changeTerm(project,'chargesText',$('charges').value)));
$('delivery').addEventListener('input',()=>runAction(()=>changeTerm(project,'deliveryText',$('delivery').value)));
$('load-example').addEventListener('click',()=>{
  if((project.agreementText||project.requestsText||hasTerms(project))&&
    !window.confirm('Replace the agreement and requests with fictional example data? Existing proposed terms will remain but need reconfirmation.'))return;
  runAction(()=>{
    changeInput(project,'agreementText',example.agreementText);
    changeInput(project,'requestsText',example.requestsText);
    $('agreement').value=project.agreementText;
    $('requests').value=project.requestsText;
    $('example-note').hidden=false;
  });
});
$('compare').addEventListener('click',()=>{
  runAction(()=>runComparison(project,'comparison-'+Date.now().toString(36)+'-'+(++sequence)));
  if(project.comparison&&!isStale(project))$('results-title').focus();
});
$('confirm-terms').addEventListener('click',()=>runAction(()=>confirmTerms(project)));
$('download').addEventListener('click',()=>{
  try {
    downloadMarkdown(project);
    $('action-status').textContent='Download requested. Check browser downloads for scopeshield-draft.md; this does not prove the file was saved or sent.';
  }catch(error){$('action-status').textContent='Download unavailable: '+error.message+' Your work remains here.';}
});
$('print').addEventListener('click',()=>{
  try {
    printDraft(project,$('print-document'));
    $('action-status').textContent='Print dialog requested. Save/print completion is not verified; nothing was sent to the client.';
  }catch(error){$('action-status').textContent='Print unavailable: '+error.message+' Your work remains here.';}
});
$('clear-project').addEventListener('click',()=>{
  if(!window.confirm('Clear the saved ScopeShield project? This clears only this app\'s current browser record. Prior downloads remain.'))return;
  const result=clearSavedProject(storage);
  if(result.ok){
    project=newProject();
    project.externalChange=false;
    recoveryHold=false;
    $('agreement').value='';$('requests').value='';
    $('charges').value='';$('delivery').value='';
    $('example-note').hidden=true;
    $('validation').hidden=true;
    $('action-status').textContent=result.message;
    saveMessage='Saved project cleared. New work will save automatically.';
    saveProblem=false;
  } else {
    $('action-status').textContent=result.message;
    saveMessage=result.message;
    saveProblem=true;
  }
  render();
});
window.addEventListener('storage',event=>{
  if(event.key===STORAGE_KEY||event.key===null){
    project.externalChange=true;
    saveMessage='Another tab changed storage. Your current tab has not been overwritten. Reload to reconcile before exporting.';
    saveProblem=true;
    render();
  }
});
attachPrintGuard(()=>project,$('print-document'));
render();
