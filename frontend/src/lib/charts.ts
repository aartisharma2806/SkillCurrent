// Restrained analytical palette: Petrol/mineral teal focal series + calm slate ramps.
export const CHART_COLORS = ['#198591', '#55b4bc', '#3E4C5E', '#6B7787', '#B86D0B', '#B33242', '#1F7A4C', '#949EAA']

export const SERIES_COLORS = ['#198591', '#55b4bc', '#6E7A89', '#9AA3AE', '#C4CBD4']

export const axisProps = {
  tick: { fill: 'var(--ink-muted)', fontSize: 11 },
  axisLine: { stroke: 'var(--line)' },
  tickLine: false,
} as const

export const gridProps = {
  stroke: 'var(--line-subtle)',
  strokeDasharray: '2 3',
} as const

export function tooltipProps() {
  return {
    contentStyle: {
      backgroundColor: 'var(--surface)',
      border: '1px solid var(--line)',
      borderRadius: 10,
      color: 'var(--ink)',
      fontSize: 12,
      boxShadow: '0 14px 34px -14px rgb(0 0 0 / 0.35)',
    },
    itemStyle: { color: 'var(--ink-secondary)' },
    labelStyle: { color: 'var(--ink)', fontWeight: 600 },
  }
}

export const categoryColor = (index: number) => CHART_COLORS[index % CHART_COLORS.length]

export function shortPeriod(period: string): string {
  const [year, month] = period.split('-')
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const index = Number(month) - 1
  return names[index] ? `${names[index]} ${year.slice(2)}` : period
}
