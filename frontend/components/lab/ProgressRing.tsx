import styles from "../../styles/lab.module.css";

interface ProgressRingProps {
  percent: number;
  size?: number;
  label?: string;
}

export function ProgressRing({ percent, size = 76, label }: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const stroke = 8;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);

  return (
    <div className={styles.ringWrap}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--lab-line)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--lab-accent)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className={styles.ringProgress}
        />
        <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" className={styles.ringText}>
          {clamped}%
        </text>
      </svg>
      {label ? <span className={styles.ringLabel}>{label}</span> : null}
    </div>
  );
}
