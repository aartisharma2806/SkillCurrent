// Restrained analytical palette: mineral teal focal series + calm slate ramps.
export const CHART_COLORS = ['#0B6B6B', '#3E4C5E', '#6B7787', '#949EAA', '#B86D0B', '#B33242', '#1F7A4C', '#C4CBD4']

export const SERIES_COLORS = ['#0B6B6B', '#3E4C5E', '#6E7A89', '#9AA3AE', '#C4CBD4']

export const axisProps = {
  tick: { fill: '#636C79', fontSize: 11 },
  axisLine: { stroke: '#DFE3E8' },
  tickLine: false,
} as const

export const gridProps = {
  stroke: '#ECEFF2',
  strokeDasharray: '2 3',
} as const

export function tooltipProps() {
  return {
    contentStyle: {
      backgroundColor: '#FFFFFF',
      border: '1px solid #DFE3E8',
      borderRadius: 8,
      color: '#14171D',
      fontSize: 12,
      boxShadow: '0 10px 28px -12px rgb(20 23 29 / 0.16)',
    },
    itemStyle: { color: '#47505C' },
    labelStyle: { color: '#14171D', fontWeight: 600 },
  }
}

export const categoryColor = (index: number) => CHART_COLORS[index % CHART_COLORS.length]

export function shortPeriod(period: string): string {
  const [year, month] = period.split('-')
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const index = Number(month) - 1
  return names[index] ? `${names[index]} ${year.slice(2)}` : period
}
