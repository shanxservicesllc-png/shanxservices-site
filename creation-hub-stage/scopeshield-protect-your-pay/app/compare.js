export const CATEGORIES = ['Appears covered', 'May be additional work', 'Uncertain'];
const CONNECTIVES = new Set(['a','an','the','and','or','to','of','for','in','on','with']);
export function lines(text) { return String(text).split(/\r?\n/).map(line=>line.trim()).filter(Boolean); }
export function normalize(text) { return text.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu,' '); }
function tokens(text) { return new Set((normalize(text).match(/[\p{L}\p{N}]+/gu)||[]).filter(word=>!CONNECTIVES.has(word))); }
export function compare(agreementText, requestsText) {
  const baseline = lines(agreementText), requests = lines(requestsText);
  if (!baseline.length || !requests.length) throw new Error('Enter at least one line in both Original Agreement and New Client Request.');
  const baseTokens = baseline.map(tokens);
  return requests.map((requestText, requestIndex)=>{
    let suggestedCategory, explanation, matchedBaselineIndices=[];
    const exact = baseline.flatMap((item,index)=>normalize(item)===normalize(requestText)?[index]:[]);
    const requestTokens=tokens(requestText);
    if (exact.length) {
      suggestedCategory='Appears covered';matchedBaselineIndices=exact;
      explanation='Exact wording match after case and spacing normalization. Matching text is not proof of a contractual obligation.';
    } else if (requestTokens.size<2) {
      suggestedCategory='Uncertain';
      explanation='Too little specific wording to compare reliably. Clarify this request and review the agreement.';
    } else {
      const candidates=baseTokens.map((set,index)=>{
        const shared=[...requestTokens].filter(token=>set.has(token)).length;
        return {index,score:shared/(set.size+requestTokens.size-shared)};
      }).filter(item=>item.score>0).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,3);
      if(candidates.length) {
        suggestedCategory='Uncertain';matchedBaselineIndices=candidates.map(item=>item.index);
        explanation='Some wording overlaps. Quantities, exclusions and qualifiers may differ; shared words do not establish inclusion.';
      } else {
        suggestedCategory='May be additional work';
        explanation='No informative matching wording found. Synonyms may be missed; review this suggestion before discussing additional work.';
      }
    }
    return {requestIndex,requestText,suggestedCategory,selectedCategory:suggestedCategory,matchedBaselineIndices,explanation,reviewed:false};
  });
}
