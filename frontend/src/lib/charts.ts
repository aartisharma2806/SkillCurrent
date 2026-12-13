export const CHART_COLORS = ['#3B82F6', '#16C7D5', '#60A5FA', '#818CF8', '#FBBF24', '#FB7185', '#94A3B8', '#34D399']

export const axisProps = {
  tick: { fill: '#94A3B8', fontSize: 11 },
  axisLine: { stroke: '#22354D' },
  tickLine: false,
} as const

export const gridProps = {
  stroke: '#1E2F47',
  strokeDasharray: '3 3',
} as const

export function tooltipProps() {
  return {
    contentStyle: {
      backgroundColor: '#111D32',
      border: '1px solid #243650',
      borderRadius: 12,
      color: '#F8FAFC',
      fontSize: 12,
      boxShadow: '0 14px 40px -18px rgb(0 0 0 / 0.7)',
    },
    itemStyle: { color: '#E2E8F0' },
    labelStyle: { color: '#F8FAFC', fontWeight: 600 },
  }
}

export const categoryColor = (index: number) => CHART_COLORS[index % CHART_COLORS.length]

export function shortPeriod(period: string): string {
  const [year, month] = period.split('-')
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const index = Number(month) - 1
  return names[index] ? `${names[index]} ${year.slice(2)}` : period
}
