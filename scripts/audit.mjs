import { readFileSync, writeFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const features = read('compatibility/features.jsonl').trim().split('\n').map(JSON.parse);
const sources = JSON.parse(read('references/sources.json'));
const ids = new Set();
const featureCounts = {};
for (const feature of features) {
  if (ids.has(feature.id) || !feature.tests || !feature.dependencies ||
      !feature.sources.length || !feature.sources.every(({ source_id }) => sources.some(({ id }) => id === source_id))) {
    throw new Error('Invalid feature record ' + feature.id);
  }
  if (['implemented', 'verified'].includes(feature.status) && !feature.tests.length) {
    throw new Error('Missing test evidence for ' + feature.id);
  }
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
