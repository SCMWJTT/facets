// The words the owner sees (0.9, spec §8.6): one table for module, tab and object names. The test for "no Series or
// Part" reads it, and a translation later starts here. Code and tables keep series / series_parts.
import { INSPECTORS } from './inspectors'

export const WORDS = {
  collection: 'Collection',
  collections: 'Collections',
  story: 'Story',
  stories: 'Stories',
  subStory: 'sub-Story',
  notInStory: 'Not in a Story',
  featureStory: 'Feature Story',
  group: 'Working group',
  set: 'Set',
  shoot: 'Shoot',
  facet: 'Facet',
  keyword: 'Keyword',
  location: 'Location entry'
} as const

/** Module names, as on the module bar and the View menu. */
export const MODULES: Record<string, string> = {
  library: 'Library',
  map: 'Map',
  series: 'Collections',
  hierarchies: 'Hierarchies',
  editorial: 'Editorial',
  publish: 'Publish',
  registry: 'Registry',
  history: 'History'
}

/** Inspector tab names (from the Inspector registry). */
export const TABS: Record<string, string> = Object.fromEntries(INSPECTORS.map((i) => [i.key, i.label]))

/** Every string in the table, for the words test. */
export function allStrings(): string[] {
  return [...Object.values(WORDS), ...Object.values(MODULES), ...Object.values(TABS)]
}
