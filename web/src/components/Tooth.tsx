export const TOOTH_PATH =
  'M100 30C80 12 40 10 26 40C14 66 24 96 34 118C42 138 42 170 50 200C55 220 70 228 76 206C82 184 82 150 100 150C118 150 118 184 124 206C130 228 145 220 150 200C158 170 158 138 166 118C176 96 186 66 174 40C160 10 120 12 100 30Z';

export function ToothMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 240" aria-hidden="true">
      <path d={TOOTH_PATH} fill="currentColor" />
    </svg>
  );
}
