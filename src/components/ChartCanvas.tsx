import { useEffect, useRef } from 'react';
import Chart, { type ChartConfiguration, type ChartData, type ChartOptions, type ChartType } from 'chart.js/auto';

interface ChartCanvasProps<T extends ChartType> {
  type: T;
  data: ChartData<T>;
  options?: ChartOptions<T>;
  height?: number;
}

export function ChartCanvas<T extends ChartType>({
  type,
  data,
  options,
  height = 240,
}: ChartCanvasProps<T>) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart<T> | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    const config: ChartConfiguration<T> = {
      type,
      data,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        ...options,
      } as ChartOptions<T>,
    };

    chartRef.current = new Chart(canvasRef.current, config);

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [type, data, options]);

  return (
    <div style={{ height: `${height}px` }} className="relative w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}
