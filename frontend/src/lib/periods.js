// The periods every overview can switch between, with the wording for comparisons
export const PERIODS = [
  { value: 'today', label: 'Today', long: 'today', vs: 'vs this time yesterday', none: 'None by this time yesterday' },
  { value: '7d', label: '7 days', long: 'in the last 7 days', vs: 'vs the 7 days before', none: 'None in the 7 days before' },
  { value: '30d', label: '30 days', long: 'in the last 30 days', vs: 'vs the 30 days before', none: 'None in the 30 days before' },
  { value: 'all', label: 'All time', long: 'since the start', vs: null },
];
export const periodFrom = (value) => PERIODS.find((p) => p.value === value) || PERIODS[2];
