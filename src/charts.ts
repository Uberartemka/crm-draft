import { BarChart, LineChart, PieChart } from 'echarts/charts'
import { GridComponent, LegendComponent, MarkAreaComponent, TooltipComponent } from 'echarts/components'
import { init, use, type ECharts, type EChartsCoreOption } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'

use([
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkAreaComponent,
  CanvasRenderer,
])

export { init }
export type { ECharts, EChartsCoreOption }

export const chartInk = '#445266'

export function motionOn(): boolean {
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function chartTooltip() {
  return {
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderColor: 'rgba(255,255,255,0.95)',
    borderWidth: 1,
    textStyle: { color: '#1b2836', fontFamily: 'Jost, sans-serif' },
    extraCssText:
      'backdrop-filter: blur(16px); box-shadow: 0 12px 32px rgba(110,140,170,0.16); border-radius: 12px;',
  }
}
