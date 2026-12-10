import { useEffect, useRef } from "react";
import * as echarts from "echarts";

export function SampleChart({ points }: { points: Array<{ time: number; price: string }> }) {
  const nodeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = nodeRef.current;
    if (!node) return;
    const chart = echarts.init(node);
    const rows = points.slice(-40);
    chart.setOption({
      animation: false,
      title: {
        text: "样本图",
        subtext: "公开订单均价，只用于展示，不是交易所 K 线",
        left: 0,
        textStyle: { fontSize: 14, color: "#1c1914" },
        subtextStyle: { color: "#625c52" },
      },
      grid: { left: 72, right: 16, top: 56, bottom: 28 },
      tooltip: { trigger: "axis" },
      xAxis: {
        type: "category",
        data: rows.map((point) => new Date(point.time).toISOString().slice(11, 19)),
        axisLabel: { hideOverlap: true },
      },
      yAxis: { scale: true },
      series: [
        {
          type: "candlestick",
          data: rows.map((point, index) => {
            const close = Number(point.price);
            const previous = rows[index - 1]?.price;
            const open = previous === undefined ? close : Number(previous);
            return [open, close, Math.min(open, close), Math.max(open, close)];
          }),
        },
      ],
    });
    const onResize = () => chart.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      chart.dispose();
    };
  }, [points]);

  return (
    <div
      ref={nodeRef}
      className="chart"
      role="img"
      aria-label="样本图，公开订单均价，不是交易所 K 线"
    />
  );
}
