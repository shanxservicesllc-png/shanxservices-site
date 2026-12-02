import {newProject,comparisonValid,isStale,termsConfirmed,hasTerms} from './model.js';

export const STORAGE_KEY = 'scopeshield:project:v1';
const MAX_BYTES = 350000;
const isObject = v => v!==null && typeof v==='object' && !Array.isArray(v);
const isText = v => typeof v==='string' && v.length<=100000;
function salvage(raw) {
  const p=newProject();
  if(isObject(raw)) {
    if(isText(raw.agreementText))p.agreementText=raw.agreementText;
    if(isText(raw.requestsText))p.requestsText=raw.requestsText;
    if(isObject(raw.terms)) {
      if(isText(raw.terms.chargesText))p.terms.chargesText=raw.terms.chargesText;
      if(isText(raw.terms.deliveryText))p.terms.deliveryText=raw.terms.deliveryText;
    }
  }
  return p;
}
function valid(project) {
  if(!isObject(project)||project.schemaVersion!==1||project.matcherVersion!==1||
     !isText(project.agreementText)||!isText(project.requestsText)||
     !Number.isSafeInteger(project.inputRevision)||project.inputRevision<0||
     !isObject(project.terms)||!isText(project.terms.chargesText)||
     !isText(project.terms.deliveryText))return false;
  if(project.comparison===null) return project.terms.confirmation===null;
  const c=project.comparison;
  if(!isObject(c)||!Array.isArray(c.results)||c.results.length>3000||
    !Number.isSafeInteger(c.inputRevision)||c.inputRevision>project.inputRevision||
    c.inputRevision<0||!comparisonValid(project))return false;
  if(c.inputRevision===project.inputRevision && isStale(project))return false;
  if(isStale(project) && c.results.some(row=>row.reviewed))return false;
  if(project.terms.confirmation!==null) {
    const confirmation=project.terms.confirmation;
    if(!isObject(confirmation)||!hasTerms(project)||isStale(project)||
       !c.results.every(row=>row.reviewed)||!termsConfirmed(project))return false;
  }
  return true;
}
export function restoreProject(storage) {
  let text;
  try {text=storage.getItem(STORAGE_KEY);}
  catch {return {project:newProject(),warning:'Local storage cannot be read. Your work in this tab remains usable, but may not survive closing.',needsRecovery:false};}
  if(text===null)return {project:newProject(),warning:'',needsRecovery:false};
  let raw;
  try { if(text.length>MAX_BYTES)throw new Error('Record too large'); raw=JSON.parse(text); }
  catch {return {project:newProject(),warning:'Saved data is damaged or too large. Started a safe empty workspace; the original saved record has not been overwritten.',needsRecovery:true};}
  if(!isObject(raw)||raw.schemaVersion!==1||raw.matcherVersion!==1)
    return {project:newProject(),warning:'Saved data uses an incompatible format. Started a safe workspace; the original record has not been overwritten.',needsRecovery:true};
  if(!valid(raw))return {project:salvage(raw),warning:'Saved review information was inconsistent. Text was recovered where possible, but all comparisons and approvals must be redone.',needsRecovery:true};
  return {project:raw,warning:'Project restored from this browser. This does not indicate client approval.',needsRecovery:false};
}
export function saveProject(storage,project) {
  try {const text=JSON.stringify(project);if(text.length>MAX_BYTES)throw Error('Project exceeds local save limit');storage.setItem(STORAGE_KEY,text);return {ok:true,message:'Saved locally in this browser.'};}
  catch {return {ok:false,message:'Not saved: browser storage unavailable or full. Your current tab still works. Export a reviewed draft before leaving.'};}
}
export function clearSavedProject(storage) {
  try {storage.removeItem(STORAGE_KEY);return {ok:true,message:'Project cleared from this browser. Previous downloads remain.'};}
  catch {return {ok:false,message:'Could not clear local storage. Your current work was preserved.'};}
}
export function verifyStoredState(project){return valid(project);}
