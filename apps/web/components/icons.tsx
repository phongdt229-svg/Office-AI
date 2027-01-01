// Icon nét 24x24, dùng chung cho menu và thẻ số liệu
const PATHS = {
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.600.300-1 .800-1 1.500v.700M12 17h.01",
  menu: "M4 7h16M4 12h16M4 17h16",
  home: "M3 10.5 12 3l9 7.5M5 9.5V20h5v-6h4v6h5V9.5",
  office: "M4 21V5l8-2v18M12 8l8 2v11M3 21h18M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2",
  review: "M9 12l2 2 4-4M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
  calendar: "M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1ZM4 10h16M8 3v4M16 3v4",
  chart: "M4 20V4M4 20h16M7 15l4-4 3 3 5-6",
  chat: "M4 5h16v11H9l-5 4V5ZM8 9h8M8 12h5",
  users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM3 20c0-3.300 2.700-5.500 6-5.500s6 2.200 6 5.500M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.800c1.800.800 3 2.600 3 5.200",
  brand: "M12 3a9 9 0 1 0 0 18c1.500 0 2-1 1.500-2s0-2.500 1.500-2.500h2.500A3.500 3.500 0 0 0 21 13c0-5.500-4-10-9-10ZM7.500 11h.01M10 7.500h.01M14.500 7.500h.01",
  box: "M12 3l8 4.500v9L12 21l-8-4.500v-9L12 3ZM4 7.500l8 4.500 8-4.500M12 12v9",
  money: "M3 6h18v12H3V6ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 9v.01M18 15v.01",
  bolt: "M13 3 5 13.500h5.500L10 21l9-11h-6l0-7Z",
  log: "M6 3h9l4 4v14H6V3ZM14 3v5h5M9 12h7M9 16h7",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c0-4 3.600-6 8-6s8 2 8 6",
  eye: "M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  heart: "M12 20s-8-4.700-8-10.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8 2.500C20 15.300 12 20 12 20Z",
  spark: "M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2 2-7Z",
  logout: "M14 4H5v16h9M10 12h11M17 8l4 4-4 4",
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
      <path d={PATHS[name]} />
    </svg>
  );
}
