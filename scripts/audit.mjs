import { readFileSync, writeFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const features = [];
read('compatibility/features.jsonl').split('\n').forEach((line, index) => {
  if (!line.trim()) return;
  try {
    features.push(JSON.parse(line));
  } catch (error) {
    throw new Error('compatibility/features.jsonl line ' + (index + 1) + ' is not valid JSON: ' + error.message);
  }
});
const sources = JSON.parse(read('references/sources.json'));
const sourceIds = new Set(sources.map(({ id }) => id));
const ids = new Set();
const featureCounts = {};
for (const feature of features) {
  const problems = [];
  if (ids.has(feature.id)) problems.push('duplicate id');
  if (!feature.tests) problems.push('missing tests');
  else if (['implemented', 'verified'].includes(feature.status) && !feature.tests.length) problems.push('no test evidence for an ' + feature.status + ' feature');
  if (!feature.dependencies) problems.push('missing dependencies');
  if (!Array.isArray(feature.sources) || !feature.sources.length) problems.push('missing sources');
  else for (const { source_id } of feature.sources) if (!sourceIds.has(source_id)) problems.push('unknown source ' + source_id);
  if (problems.length) throw new Error('Invalid feature record ' + feature.id + ': ' + problems.join('; '));
  ids.add(feature.id);
  featureCounts[feature.status] = (featureCounts[feature.status] ?? 0) + 1;
}
const coverage = {
  complete: false,
  denominator: null,
  reason: 'This ledger covers reviewed topics and mapped slices. Full PDF and eGuide leaf census remains outstanding.',
  featureCounts,
  sources: sources.map(({ id }) => ({
    id,
    mappedTopics: features.filter(({ sources }) => sources.some(({ source_id }) => source_id === id)).map(({ id }) => id),
    exhaustive: false
  }))
};
writeFileSync(new URL('../compatibility/source-coverage.json', import.meta.url), JSON.stringify(coverage, null, 2) + '\n');
console.log(coverage.featureCounts);
