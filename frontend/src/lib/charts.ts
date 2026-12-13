export const CHART_COLORS = ['#273954', '#11907e', '#4a78c2', '#10b981', '#f59e0b', '#7c6bd6', '#e05d7a', '#0ea5b7']

export const axisProps = {
  tick: { fill: '#9fb0d0', fontSize: 11 },
  axisLine: { stroke: '#e6ebf5' },
  tickLine: false,
} as const

export const categoryColor = (index: number) => CHART_COLORS[index % CHART_COLORS.length]

export function shortPeriod(period: string): string {
  const [year, month] = period.split('-')
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const index = Number(month) - 1
  return names[index] ? `${names[index]} ${year.slice(2)}` : period
}
